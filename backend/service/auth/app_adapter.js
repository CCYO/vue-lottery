/** server/auth/app_adapter.js
 *
 */

//* _MODULES
const _CONFIG = require("../../_config");
const { COOKIE_POLICY } = require("../../config");
const { Redis } = require("../../db");
const { Diagnostics, jwt, authHelper } = require("../../utils");
const S_DB = require("../db");
const S_Cache = require("../cache");

//* Constant
const { JWT_EXP_MS } = COOKIE_POLICY.APP.SESSION;
const { SECRET_KEY } = _CONFIG;
const { cache } = Redis;
const { ServiceLayerProcessError, ERR_CODES, tracer } = Diagnostics;
const { sessionBoundaryCheck } = authHelper;
const { APP: S_Cache_Auth_APP } = S_Cache.Auth;
const { User: S_DB_User, Session: S_DB_Session } = S_DB;

const provider = "APP_AUTH";

//* Public

/**
 * 驗證 Session Token 的簽名、時效及版本，並決定後續流程狀態。
 * 執行 JWT 靜態校驗與後端分散式狀態同步（Cache/DB）。
 *
 * @param {string} tokenString - session token string。
 * @returns {Promise<object>} - { status: 'VALID' | 'REFRESH' , claim: object }
 * @throws {ServiceLayerProcessError} - 如果 Token 遺失、簽名無效、版本不匹配或超出最大生命週期。
 */
async function checkSessionToken(tokenString) {
  const component_name = "auth.app_adapter.checkSessionToken";

  //* tokenString 存在與否
  let flow_stage = "INPUT_VALIDATION"; // 階段：輸入參數合法性校驗
  if (!tokenString) {
    throw new ServiceLayerProcessError(
      "Session Token 不存在或為空值，無法進行後續驗證。",
      ERR_CODES.APP_AUTH.SESSION_TOKEN_MISSING,
      { provider, flow_stage, component_name },
    );
  }

  //* session JWT 驗簽
  let verifyRes;
  try {
    flow_stage = "JWT_SIGNATURE_VERIFICATION"; // 階段：執行 JWT 簽名驗證與解碼
    verifyRes = await _verifySessionToken(tokenString);
  } catch (cause) {
    throw new ServiceLayerProcessError(
      `Session Token 驗簽失敗。`,
      ERR_CODES.APP_AUTH.SESSION_TOKEN_INVALID_SIGNATURE,
      { provider, flow_stage, component_name },
      { cause },
    );
  }

  const { isExpired, claim } = verifyRes;
  const { user_id, version, cookie_exp_ts_ms } = claim;
  const now = new Date(); // 唯一事實原則

  //* JWT 已過期：檢查是否處於「可刷新」的最大生命週期窗口
  if (isExpired) {
    flow_stage = "SESSION_LIFESPAN_BOUNDARY_CHECK"; // 階段：會話最大生命週期邊界檢查
    if (!sessionBoundaryCheck(cookie_exp_ts_ms, now)) {
      throw new ServiceLayerProcessError(
        `Session Token 最大生命週期已過期，超出可重新簽發的緩衝期。`,
        ERR_CODES.APP_AUTH.SESSION_MAX_LIFETIME_EXCEEDED,
        { provider, component_name, flow_stage, user_id },
      );
    }
  }

  //* 核心安全性檢查：會話版本一致性校驗 (防禦吊銷/多端登出)
  flow_stage = "SESSION_VERSION_INTEGRITY_SYNC"; // 階段：會話版本完整性與後端同步檢查
  let verValid = false;

  // 向 Cache 查詢
  let cacheWork = cache.checkRedis();
  if (cacheWork) {
    try {
      verValid = await S_Cache_Auth_APP.checkVersion({ user_id, version });
    } catch (cause) {
      tracer.emitTrace(cause, "Cache 版本校驗失敗，啟動 DB 回退機制", {
        flow_stage,
        provider,
        component_name,
        user_id,
        version,
      });
    }
  }

  let sessionJson;
  // 向 DB 查詢
  if (!verValid) {
    sessionJson = await S_DB_Session.findValidSession({
      user_id,
      version,
      now,
    });
  }

  // Cache 回填 version
  if (cacheWork && sessionJson) {
    const ttl = Math.floor(
      (new Date(sessionJson.exp_at).getTime() - now.getTime()) / 1000,
    );
    await S_Cache_Auth_APP.backfillVersion({
      user_id,
      version,
      ttl,
    });
  }

  if (isExpired) {
    // JWT 已過期，但版本匹配 -> 需要刷新
    return { status: "REFRESH", claim };
  } else {
    // JWT 未過期，版本匹配 -> 有效
    return { status: "VALID", claim };
  }
}

/**
 * 驗證 Session Token 的簽名，並在過期時執行解碼操作。
 *
 * @param {string} tokenString - 從客戶端 Cookie 取得的 JWT 字串。
 * @returns {Promise<{claim: object | null, isExpired: boolean}>} - 包含 JWT 聲明 (claim) 和是否過期的狀態。
 * @throws {ServiceLayerProcessError} - 如果發生非超時的驗證錯誤（如簽名不匹配、格式錯誤）。
 */
async function _verifySessionToken(tokenString) {
  // 取得密鑰
  let claim = null;
  let isExpired = false;

  try {
    claim = await jwt.asyncVerify(
      tokenString,
      SECRET_KEY.APP.COOKIE_TOKEN.SESSION_KEY,
    );
  } catch (error) {
    // 超時
    if (error instanceof jwt.TokenExpiredError) {
      // 標示超時
      isExpired = true;
      // 解碼取得 claim
      claim = jwt.decode(tokenString);
    } else {
      // 不匹配、偽造等嚴重錯誤直接拋出
      throw error;
    }
  }
  return { claim, isExpired };
}

/**
 * 執行應用程式會話令牌 (Session Token) 的 JWT 簽名與 Cookie 配置組裝。
 * 作為 Adapter 層，負責將業務 Claim 轉換為加密憑證實體。
 *
 * @param {object} params - 簽發參數。
 * @param {string} params.user_id - 使用者唯一識別碼。
 * @param {string} params.version - 會話版本號。
 * @param {number} params.cookie_exp_ts_ms - 預計的 Cookie 過期時間戳。
 * @returns {Promise<object>} - 返回包含 Cookie 名稱、數值與配置的物件。
 * @throws {ServiceLayerProcessError} - 當 JWT 簽名執行失敗或金鑰配置錯誤時拋出。
 */
async function issueSessionToken({ user_id, version, cookie_exp_ts_ms }) {
  const component_name = "service.auth.app_adapter.issueSessionToken";

  let flow_stage = "JWT_CLAIM_PREPARATION"; // 階段：準備 JWT 載荷聲明集

  const claim = { user_id, version, cookie_exp_ts_ms };

  flow_stage = "JWT_SIGN_EXECUTION"; // 階段：執行 JWT 異步簽名
  const tokenString = await jwt.asyncSign(
    claim,
    SECRET_KEY.APP.COOKIE_TOKEN.SESSION_KEY,
    {
      expiresIn: JWT_EXP_MS / 1000,
    },
  );

  return tokenString;
}

/**
 * 獲取使用者設定檔 (Profile)
 * 實作 Cache-Aside (旁路快取) 模式
 * 1. 優先從 Redis 讀取快取數據。
 * 2. 若快取未命中 (Miss)，則穿透至 MySQL 讀取。
 * 3. 讀取成功後，以非阻塞方式將數據同步回快取。
 *
 * @param {string} user_id - 使用者唯一識別碼。
 * @returns {Promise<object>} - 使用者設定檔物件。
 * @throws {ServiceLayerProcessError} - 當資料庫讀取異常時拋出 (由 DB Service 定義)。
 */
async function getProfile(user_id) {
  const component_name = "auth.app_adapter.getProfile";

  let flow_stage = "PROFILE_CACHE_LOOKUP"; // 查詢快取設定檔

  let profile;
  let cacheWork = cache.checkRedis();

  // 查找 Cache
  if (cacheWork) {
    profile = await S_Cache_Auth_APP.getProfile(user_id);
  }

  // 查找 DB
  if (!profile) {
    flow_stage = "PROFILE_DB_FALLBACK"; // 快取未命中，回退至資料庫查詢
    profile = await S_DB_User.getProfile(user_id);

    // Cache 回填
    if (cacheWork) {
      flow_stage = "NON_BLOCKING_CACHE_SYNC"; // 非阻塞快取同步
      try {
        // 此處不加 await，避免快取寫入延遲影響 API 響應時間
        await S_Cache_Auth_APP.setProfile(profile);
      } catch (cause) {
        tracer.emitTrace(
          cause,
          `Profile 快取回填失敗 (user_id: ${user_id})，但不影響業務響應。`,
          { flow_stage, provider, component_name },
        );
      }
    }
  }

  return profile;
}

async function clearSession(tokenString) {
  const component_name = "auth.app_adapter.clearSession";
  // 憑證有效性與載荷解析階段
  let flow_stage = "CREDENTIAL_VERIFICATION";
  let verifyRes;
  try {
    verifyRes = await _verifySessionToken(tokenString);
  } catch (cause) {
    throw new ServiceLayerProcessError(
      "登出憑證解析嚴重異常",
      ERR_CODES.APP_AUTH.SESSION_TOKEN_INVALID_SIGNATURE,
      { flow_stage, component_name, provider },
      { cause },
    );
  }
  const { user_id, version } = verifyRes.claim;

  let cacheWork = cache.checkRedis();

  // 清除 Cache
  flow_stage = "請建議，並提供中文註釋";
  if (cacheWork) {
    await S_Cache_Auth_APP.destoryProfile(user_id);
    await S_Cache_Auth_APP.destorySession(user_id);
  }

  // 清除 DB
  flow_stage = "PERSISTENCE_REVOCATION"; // 執行資料庫持久層會話銷毀
  await S_DB_Session.destorySession(user_id, version);

  return true;
}

//* Export
module.exports = {
  checkSessionToken,
  issueSessionToken,
  getProfile,
  clearSession,

  // TODO ------------------------ 忽略下方
};
