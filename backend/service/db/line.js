/** service/db/line.js
 *
 */

//* _Modules
const _CONFIG = require("../../_config");
const { cryptoUtils, Diagnostics } = require("../../utils");
const R = require("../../repository");

//* Constant
const { SECRET_KEY } = _CONFIG;
const { Line: R_DB_Line } = R.DB;
const { ERR_CODES, ServiceLayerProcessError, tracer } = Diagnostics;

const provider = "DB";

//* Public

/**
 * 將使用者從 LINE 授權取得的個人資料與憑證資訊執行 Upsert 操作。
 * 包含 Refresh Token 加密與併發衝突後的補償更新策略。
 *
 * @param {object} params - 參數物件。
 * @param {object} params.profile - 包含用戶 LINE 資訊 (sub, email, name, picture)。
 * @param {object} params.tokens - 包含 LINE 令牌 (access_token, refresh_token)。
 * @param {object} params.timeline - 由 authTimeline 產生的時間基準物件。
 * @param {string} [params.id] - 若已知內部資料庫　line.id 則傳入，否則以 sub 為準。
 * @returns {Promise<object>} - 返回包含實例 JSON 與 isCreate 標記。
 */
async function upsertProfile({ id, profile, tokens, timeline }) {
  const component_name = "service.db.line.upsertProfile";

  let flow_stage = "UNIQUE_KEY_VALIDATION"; // 階段：唯一識別碼合法性檢查

  const { sub } = profile;
  const { access_token, refresh_token } = tokens;

  // 唯一性檢查：確保 Upsert 有條件基準
  if (!id && !sub) {
    throw new ServiceLayerProcessError(
      "LINE 持久化失敗：缺少唯一識別碼 (id/sub)",
      ERR_CODES.LINE_AUTH.MISSING_LINE_UPSERT_UNIQUE_KEY,
      {
        provider,
        component_name,
        flow_stage,
      },
    );
  }

  // 對齊基本欄位
  let values = {};
  const baseFields = ["email", "name", "picture"];
  baseFields.forEach((f) => {
    if (profile[f]) values[f] = profile[f];
  });
  let where = id ? { id } : { sub };
  let isCreate = !id;

  // Line RT 相關
  if (refresh_token) {
    values.rt_ext_at = timeline.line_rt_exp_at;

    // 加密 Line RT
    values.encrypted_rt = cryptoUtils.encryptToken(
      refresh_token,
      SECRET_KEY.LINE.API_TOKEN.RT_KEY,
    );
  }

  // Line AT 相關
  if (access_token) {
    values.at_ext_at = timeline.line_at_exp_at;

    // 加密 Line AT
    values.encrypted_at = cryptoUtils.encryptToken(
      access_token,
      SECRET_KEY.LINE.API_TOKEN.AT_KEY,
    );
  }

  let instance;

  try {
    flow_stage = "UPSERT_QUERY_LOCK"; // 階段：執行帶鎖查詢 (X-Lock)
    instance = await R_DB_Line.findOne({ where, lock: true });

    isCreate = !instance;
    if (!instance) {
      flow_stage = "CREATE_NEW_LINE_RECORD"; // 階段：建立全新 LINE 憑證紀錄
      instance = await R_DB_Line.create(values);
      isCreate = true;
    }
  } catch (err) {
    /**
     * 【併發衝突處理機制與成因說明】
     * 為什麼會有相同請求 (同 sub) 同時抵達？
     * 1. 網路重試 (Network Retries): 當用戶端或代理伺服器 (如 Nginx) 在極短時間內未獲響應，
     * 可能觸發底層機制的自動重傳，導致兩筆完全相同的資料封包前後抵達。
     * 2. 使用者連點 (Double-Tap): 前端若無防連點機制，使用者快速點擊兩次登入，
     * 兩筆請求可能在數毫秒內分別由不同執行緒 (Threads) 處理。
     * 3. 負載平衡分流 (LB Race): LB 同時將兩個併發請求分發至不同的處理節點，
     * 導致兩邊的事務 (Transaction) 同時進入「檢查數據是否存在」的階段。
     *
     * 技術衝突過程：
     * - 請求 A 與 請求 B 同時執行 findOne({ lock: true })，此時因數據不存在，雙方皆取得 Gap Lock。
     * - 請求 A 領先完成插入，但此時請求 B 的 INSERT 會因 UNIQUE KEY (sub) 限制而拋出此錯誤。
     *
     * 處理策略 (由增轉更):
     * - 捕捉到唯一性衝突後，代表該用戶紀錄已由「競速勝出者」建立完成。
     * - 透過重新 findOne({ lock: true }) 確保讀取到最新建立的資料，並轉為執行 update，
     * 確保業務流程不因併發而中斷，且資料維持最終一致性。
     */

    // 擴展判定：唯一鍵衝突 或 死鎖
    const isConcurrencyError =
      err.name === "SequelizeUniqueConstraintError" ||
      err.name === "SequelizeDeadlockError";
    if (isConcurrencyError) {
      const errorLabel =
        err.name === "SequelizeDeadlockError" ? "死鎖" : "唯一性衝突";
      const flow_stage = "CONCURRENCY_COMPENSATION";
      tracer.emitTrace(
        err,
        `[Concurrency] LINE 憑證持久化受${errorLabel}干擾，執行補償更新策略。`,
        {
          provider,
          component_name: "repository.db.line.create",
          flow_stage: "UNIQUE_CONSTRAINT_RACE", // 階段：併發競速判定
          _desc: "Line Table 創建紀錄時發生併發衝突，準備轉入讀取並更新流程。",
          ...where,
          ...values,
        },
        { provider, component_name, flow_stage },
      );
      // 補償：重新讀取已由競爭對手建立的紀錄
      instance = await R_DB_Line.findOne({ where, lock: true });
      isCreate = false; // 修正為更新模式

      // 防禦：萬一競爭對手剛好刪除（雖然極罕見），確保 instance 存在
      if (!instance) {
        // 🚀 調整：使用專屬錯誤碼，代表「極端併發導致補償機制失效」
        throw new ServiceLayerProcessError(
          `併發修復關鍵錯誤：無法載入競爭對手已建立的紀錄 (sub: ${sub})`,
          ERR_CODES.LINE_AUTH.UPSERT_COMPENSATION_FAILED,
          {
            flow_stage: "CRITICAL_RECOVERY_FAILURE",
            provider,
            component_name,
            where,
          },
        );
      }
    } else {
      const message = `LINE 憑證持久化發生非預期錯誤。發生於階段: ${flow_stage}`;
      throw new ServiceLayerProcessError(
        message,
        ERR_CODES.LINE_AUTH.LINE_PROFILE_SYNC_FAILED,
        { provider, component_name, flow_stage, ...where, ...values },
        { cause: err },
      );
    }
  }

  // *更新會話數據
  if (!isCreate) {
    flow_stage = "UPDATE_EXISTING_LINE_RECORD"; // 階段：更新現有的 LINE 憑證欄位
    instance = await instance.update(values);
  }

  return {
    json: instance.toJSON(),
    isCreate,
  };
}

//* Private

module.exports = {
  upsertProfile,

  // TODO ---------- 忽略下方

  getDataByLineId,
  clearRT,
};

async function clearRT(line_id) {
  const fieldsToClear = ["rt", "rt_expt_at"];
  const datas = Object.fromEntries(fieldsToClear.map((field) => [field, null]));
  const options = { where: { id: line_id } };
  const affectedRows = await R_DB_Line.update(datas, options);
  if (affectedRows !== 1) {
    throw new ServiceLayerProcessError(/* clear 操作失敗，請協助提供 code 與 config */);
  }
  return true;
}

async function getDataByLineId(line_id) {
  const instance = await R_DB_Line.findByPk(line_id);
  if (!instance) {
    return null;
  }
  const json = result.toJSON();
  if (json.rt) {
    json.rt = cryptoUtils.decryptToken(
      json.rt,
      SECRET_KEY.LINE.API_TOKEN.RT_KEY,
    );
  }
  return json;
}
