/** service/db/session.js
 *
 */

//* _Modules
const { Diagnostics, logger } = require("../../utils");
const R = require("../../repository");

//* Constant
const { ServiceLayerProcessError, ERR_CODES, tracer } = Diagnostics;
const { Session: R_DB_Session } = R.DB;
const provider = "DB";

//* NPM
const { v4: uuidv4 } = require("uuid");
const { Op } = require("sequelize");

//* Public

/**
 * 依據使用者 ID、版本號與當前時間，於資料庫查找有效的會話紀錄。
 * 這是會話校驗的最終防線 (Final Truth)，用於確認憑證未被吊銷且仍在效期內。
 *
 * @param {object} params - 查詢參數物件。
 * @param {string} params.user_id - 使用者唯一識別碼 (UUID)。
 * @param {string} params.version - 欲校驗的會話版本號 (來自 JWT Claims)。
 * @param {Date} params.now - 當前時間，用於確保 TTL 計算基準的一致性。
 * @returns {Promise<object>} - 返回資料庫紀錄的 JSON 格式物件。
 * @throws {ServiceLayerProcessError} - 當找不到匹配紀錄或版本已失效時拋出，對應資安異常。
 */
async function findValidSession({ user_id, version, now }) {
  const component_name = "service.db.session.findValidSession";

  let flow_stage = "DB_VERSION_VERIFICATION"; // 階段：執行數據庫層級的會話版本與效期驗證

  const instance = await R_DB_Session.findOne({
    where: { user_id, version, exp_at: { [Op.gt]: now } },
  });

  if (instance) {
    return instance.toJSON();
  }

  // 找不到匹配數據，視為嚴重的資安異常或過期失效
  throw new ServiceLayerProcessError(
    `DB:Session 找不到匹配的會話版本。(user_id: ${user_id}, version: ${version})`,
    ERR_CODES.APP_AUTH.SESSION_VERSION_MISMATCH_SECURITY,
    { provider, component_name, flow_stage, user_id, version },
  );
}

/**
 * 持久化(發行或更新)核心使用者的應用端 Session。
 * 採「單設備登入」策略：每個 user_id 於 Session 表僅能擁有一筆活動紀錄。
 * 若紀錄已存在，則更新其 version 與 exp_at 以使舊憑證失效。
 *
 * @param {object} params - 參數物件。
 * @param {string} params.user_id - 核心使用者 (User) 的主鍵 ID (UUID)。
 * @param {Date} params.exp_at - Session 失效時間。
 * @returns {Promise<object>} - 返回持久化後的 Session 實例 JSON 數據。
 * @throws {ServiceLayerProcessError} - 當資料庫連線中斷或發生不可排除之約束錯誤時拋出。
 */
async function issueSession({ user_id, exp_at }) {
  const component_name = "service.db.session.issueSession";

  let flow_stage = "FETCH_EXISTING_SESSION"; // 階段：檢索現有的 Session 紀錄

  const where = { user_id };

  const values = {
    exp_at,
    version: uuidv4(), // session 驗證版本號
  };
  let instance;
  let isCreate = false;

  try {
    instance = await R_DB_Session.findOne({ where, lock: true });

    if (!instance) {
      flow_stage = "CREATE_NEW_SESSION"; // 階段：建立全新 Session 紀錄
      instance = await R_DB_Session.create({ user_id, ...values });
      isCreate = true;
    }
  } catch (cause) {
    /**
     * 【併發衝突處理】
     * 情況：當同一使用者於極短時間內（毫秒級）發起重複請求。
     * 成因：請求 A 與 B 同時通過 findOne 為空的檢查，A 搶先 INSERT。
     * 方案：B 觸發 UniqueConstraintError 後，轉向讀取 A 建立的紀錄並更新。
     */
    // 唯一鍵衝突 或 死鎖
    const isConcurrencyError =
      cause.name === "SequelizeUniqueConstraintError" ||
      cause.name === "SequelizeDeadlockError";

    if (isConcurrencyError) {
      const flow_stage = "CONCURRENCY_COMPENSATION";

      // 這裡的 log 可以根據 cause.name 調整描述
      const errorLabel =
        cause.name === "SequelizeDeadlockError" ? "死鎖" : "唯一性衝突";

      tracer.emitTrace(
        cause,
        `[Concurrency] Session 持久化受${errorLabel}干擾，執行補償更新策略。(User: ${user_id})`,
        {
          provider,
          component_name: "repository.db.session.create",
          flow_stage: "UNIQUE_CONSTRAINT_RACE",
          _desc:
            "Session Table 創建紀錄時發生併發衝突，準備轉入讀取並更新流程。",
          user_id,
          version,
          exp_at: exp_at.toISOString(),
        },
        { provider, component_name, flow_stage },
      );

      instance = await R_DB_Session.findOne({ where, lock: true });
      // 防禦：萬一競爭對手剛好刪除（雖然極罕見），確保 instance 存在
      if (!instance) {
        throw new ServiceLayerProcessError(
          `併發修復關鍵錯誤：無法載入已存在的 SESSION 紀錄 (user_id: ${user_id})`,
          ERR_CODES.APP_AUTH.UPSERT_COMPENSATION_FAILED,
          {
            flow_stage: "CRITICAL_RECOVERY_FAILURE",
            provider,
            component_name,
            where,
          },
          { cause },
        );
      }
    } else {
      // 將底層技術錯誤（例如 Sequelize UniqueConstraintError）轉換為 Service 層錯誤
      throw new ServiceLayerProcessError(
        `Session 持久化事務失敗。發生於階段: ${flow_stage}，參數: { user_id: ${user_id} }`,
        ERR_CODES.APP_AUTH.SESSION_PERSIST_UNKNOWN_ERROR,
        { provider, component_name, flow_stage, user_id, ...values },
        { cause },
      );
    }
  }

  // 如果不是剛創建的（代表是原本就在或補償拿到的），就必須更新 version
  if (!isCreate) {
    flow_stage = "UPDATE_EXISTING_SESSION";
    instance = await instance.update(values);
  }
  return instance.toJSON();
}

async function destorySession(user_id, version) {
  const component_name = "db.session.destorySession";
  // 執行快取會話實體之非同步刪除/連結斷開
  const flow_stage = "CACHE_SESSION_UNLINK";
  const count = await R_DB_Session.destory({ where: { user_id, version } });
  if (count !== 1) {
    logger.info(
      `[Logout] Session version[${version}] already removed from DB.`,
    );
  }
  return true;
}

//* Exports
module.exports = {
  findValidSession,
  issueSession,
  destorySession,
  // TODO ------------------------ 忽略下方
};
