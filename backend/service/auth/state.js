/** service/auth/state.js
 *
 */

//* _Modules
const { Redis, MySQL } = require("../../db");
const { Diagnostics, cryptoUtils } = require("../../utils");
const R = require("../../repository");

//* NPM
const { Op } = require("sequelize");

//* Constant
const { cache } = Redis;
const { seq } = MySQL;
const {
  DB: { OAuthState: R_DB_OAuthState },
  Cache: R_Cache,
} = R;
const { ServiceLayerProcessError, ERR_CODES, tracer } = Diagnostics;

const PREFIX_OAUTH = "oauth:";
const PKCE_EXP_SEC = 1 * 60 * 5; // sec，5分鐘

//* Public

/**
 * 執行 OAuth State 的安全持久化與同步。
 * 職責：
 * 1. 生成高強度隨機 state 以防範 CSRF 攻擊。
 * 2. 寫入權威資料庫 (MySQL) 確保狀態具備審計性與最終一致性。
 * 3. 同步至快取 (Redis) 以支援 Callback 階段的高性能消耗。
 *
 * @param {object} params - 持久化參數。
 * @param {string} params.target_page - 使用者完成 OAuth 授權後預期跳轉的應用程式頁面。
 * @param {string} params.oauth - OAuth 供應商標識（如 'LINE'）。
 * @returns {Promise<string>} - 返回生成且已持久化的防禦性 state 字串。
 * @throws {ServiceLayerProcessError} - 當權威資料庫寫入失敗時拋出。
 */
async function persistState({ target_page, oauth }) {
  const component_name = "service.auth.state.persistState";

  //* 生成預防 CSRF 的 state
  let flow_stage = "GENERATE_SECURITY_STATE"; // 階段：生成安全性狀態碼

  const state = cryptoUtils.genState();
  const ttl = PKCE_EXP_SEC;
  const exp_at = new Date(Date.now() + ttl * 1000);

  //* DB 持久化: 寫入state
  try {
    flow_stage = "DB_PERSIST_OAUTH_STATE"; // 階段：資料庫持久化儲存 OAuth 狀態
    await R_DB_OAuthState.create({
      state,
      target_page,
      exp_at,
    });
  } catch (cause) {
    throw new ServiceLayerProcessError(
      `DB:OAuthState 寫入 OAuth:${oauth} 的 state 數據失敗`,
      ERR_CODES.APP_AUTH.OAUTH_STATE_CREATE_FAILED,
      {
        provider: "DB",
        component_name,
        flow_stage,
        oauth,
        target_page,
        exp_at: exp_at.toISOString(),
      },
      { cause },
    );
  }

  //* Cache 同步: 寫入 state
  if (cache.checkRedis()) {
    flow_stage = "CACHE_SYNC_OAUTH_STATE"; // 階段：快取同步儲存 OAuth 狀態
    const key = `${PREFIX_OAUTH}:${oauth}:${state}`;
    try {
      await R_Cache.setex(key, target_page, ttl);
    } catch (error) {
      tracer.emitTrace(
        error,
        `Cache 寫入 OAuth:${oauth} 需要的 State 失敗 ( key: ${key} )`,
        {
          provider: "Cache",
          component_name,
          flow_stage,
          oauth,
          target_page,
          ttl,
        },
      );
    }
  }

  return state;
}

/**
 * 消耗與驗證 OAuth 授權狀態 (State)。
 * 採「Cache 優先，DB 備援」策略。無論驗證成功與否，State 均會被毀滅 (Single-use)。
 * @param {object} params - 參數物件。
 * @param {string} params.state - 待驗證的隨機狀態碼。
 * @param {string} params.oauth - 授權提供者名稱 (如: Line)。
 * @returns {Promise<string>} - 回傳預期跳轉的目標頁面 (target_page)。
 */
async function consumeAuthState({ state, oauth }) {
  const component_name = "service.auth.state.consumeAuthState";
  let target_page;

  //* 從 Cache 查找 state，失敗時不拋錯、以 trace 日誌記錄
  // 嘗試從快取消耗 State 憑證
  let flow_stage = "CACHE_CONSUME_STATE";
  if (cache.checkRedis()) {
    const key = `${PREFIX_OAUTH}:${oauth}:${state}`;
    try {
      target_page = await R_Cache.getdel(key);

      if (!target_page) {
        // 防範 CRSF 的 STATE 參數查詢，卻找不到匹配數據

        const slpe = new ServiceLayerProcessError(
          `Cache miss for key: ${key}`,
          ERR_CODES.CACHE.OAUTH_STATE_MISSING,
          {
            provider: "Cache",
            component_name,
            flow_stage,
          },
        );
        tracer.emitTrace(
          slpe,
          `Cache 查找不到 OAuth:${oauth} 的 State (key: ${key})`,
        );
      }
    } catch (cause) {
      tracer.emitTrace(cause, "Redis 執行 getdel 發生異常", {
        provider: "Cache",
        component_name,
        flow_stage,
      });
    }
  }

  //* 從 DB 查找 state
  if (!target_page) {
    await seq.transaction(async (t) => {
      // 從 DB 讀取 State
      flow_stage = "DB_FETCH_STATE";
      const instance = await R_DB_OAuthState.findOne({
        where: { state },
        lock: true,
      });

      if (!instance) {
        throw new ServiceLayerProcessError(
          `DB:OAuthState 查找不到 OAuth:${oauth} 的 State 紀錄`,
          // ERR_CODES.DB.OAUTH_STATE_MISSING,
          ERR_CODES.LINE_AUTH.OAUTH_STATE_MISSING,
          { provider: "DB", component_name, flow_stage },
        );
      }

      //* 檢查 state 效期
      // State 紀錄是否超過 TTL
      flow_stage = "STATE_EXPIRATION_CHECK";
      const isExpired = instance.exp_at < new Date();
      target_page = instance.target_page;

      //* 刪除 state: 無論過期與否都刪除
      // 銷毀已使用的 State 紀錄
      flow_stage = "STATE_DESTRUCTION";
      await instance.destroy();

      if (isExpired) {
        throw new ServiceLayerProcessError(
          `DB:OAuthState 查詢 OAuth:${oauth} 的 State 紀錄已過期`,
          // ERR_CODES.DB.OAUTH_STATE_EXPIRED,
          ERR_CODES.LINE_AUTH.OAUTH_STATE_EXPIRED,
          { provider: "DB", component_name, flow_stage },
        );
      }
    });
  }

  return target_page;
}

/**
 * [Task] OAuth State 過期數據清理器
 */
async function cleanExpired() {
  const component_name = "service.auth.state.cleanExpired";
  const flow_stage = "DB_CLEANUP_EXPIRED_STATES";
  // 刪除 DB:OAuthState rocode.exp_at 早於當前的數據
  try {
    return await R_DB_OAuthState.destroy({
      where: {
        exp_at: { [Op.lt]: new Date() },
      },
    });
  } catch (error) {
    throw new ServiceLayerProcessError(
      error,
      "DB:OauthState 刪除過期數據失敗",
      { provider: "DB", flow_stage, component_name },
    );
  }
}

//* Exports
module.exports = {
  persistState,
  consumeAuthState,
  cleanExpired,

  // TODO ---------- 忽略下方
};
