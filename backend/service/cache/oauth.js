// service/cache/oauth/line.js

const R = require("../../repository");
const { Diagnostics } = require("../../utils");

const { ERR_CODES, tracer, ServiceLayerProcessError } = Diagnostics;

// --- CONSTANT ---
const provider = "Cache";
// PKCE(Proof Key for Code Exchange，授權碼交換的證明密鑰)
const PREFIX_OAUTH = "oauth:";

const { Cache: R_Cache } = R;

// --- EXPORT ---
module.exports = {
  setAuthState,
  consumeAuthState,
};

// --- PUBLIC ---

/**
 * 檢查 LINE 授權回傳的 state 是否有效，並原子性地取出目標頁面值後將其刪除。
 * 此操作確保每個 state 只能被使用一次 (防止重放攻擊)，且驗證 state 是由本應用程式發出的。
 *
 * @param {string} key - cache 的 key，由 指定 Oauth prefix + state 組成。
 * @returns {Promise<string | null>}
 * - 如果 state 有效，返回之前儲存的目標頁面路徑 (target_page)。
 * - 如果 key 不存在或已過期，返回 null。
 */
async function consumeAuthState(state, oauth) {
  const key = `${PREFIX_OAUTH}:${oauth}:${state}`;
  let target = await R_Cache.getdel(key);
  if (!target) {
    // 防範 CRSF 的 STATE 參數查詢，卻找不到匹配數據

    const cause = new ServiceLayerProcessError(
      `Cache 搜尋 ${key} 數據失敗。`, //! 建議
      ERR_CODES.CACHE.OAUTH_STATE_MISSING,
      {
        provider: oauth,
        component_name: "service.cache.oauth.line.consumeAuthState",
        flow_stage: "CACHE_CONSUME_VALIDATION",
      },
    );
    const desc = `Cache 找不到匹配 Oauth:${oauth} 的 state (${key}) 數據。`;
    tracer.emitTrace(cause, desc);
  }
  return target;
}

/**
 * 設定 LINE 授權流程中的狀態 (state) 值，並將其與目標頁面綁定。
 * 這個狀態值用於防止跨站請求偽造 (CSRF) 攻擊，確保 LINE 回傳的請求是合法的。
 *
 * @param {string} state - 由應用程式生成，用於驗證 LINE 回傳請求的唯一字串。
 * @param {string} target_page - 使用者完成 LINE 授權後，前端應導向的目標頁面 URL 或路徑。
 * @returns {Promise<boolean>} 成功設置返回 true。
 */
async function setAuthState({ state, target_page, oauth, ttl }) {
  const component_name = "service.cache.oauth.setAuthState";
  let result = true;

  try {
    const key = `${PREFIX_OAUTH}:${oauth}:${state}`;
    await R_Cache.setex(key, target_page, ttl);
  } catch (error) {
    // 系統級別錯誤
    tracer.emitTrace(
      error,
      `Cache 寫入 OAuth:${oauth} 的 State 失敗( key: ${key})`,
      {
        provider: oauth,
        component_name,
        flow_stage: "CACHE_WRITE_ISOLATED_FAILURE",
      },
    );

    result = false;
  }

  return result;
}

// TODO -------------------------------------------------
