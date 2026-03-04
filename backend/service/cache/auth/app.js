/** service/cache/auth/app.js
 *
 */

//* _MODULES
const { Diagnostics } = require("../../../utils");
const R = require("../../../repository");

//* NPM

//* CONSTANT
const { Cache: R_Cache } = R;
const { ERR_CODES, ServiceLayerProcessError, tracer } = Diagnostics;

// 應用端 Cache Profile 的 TTL (秒級，1周)
const APP_PROFILE_TTL = 1 * 60 * 60 * 24 * 7;

const provider = "Cache";
const PREFIX_APP_SESSION = "app:sess:";
const PREFIX_APP_PROFILE = "app:prof:";

//* PUBLIC

/**
 * 校驗會話版本一致性
 *
 * 【不支持軟處理】因為此為安全性檢查的核心攔截點：
 * 若讀取異常卻靜默回傳 false，會導致用戶被錯誤踢出； * 若回傳 true，則產生資安漏洞。
 * 拋出異常能觸發上層啟動「DB 最終真相校驗」機制。
 *
 * @param {object} params
 * @param {string} params.user_id - 應用程式使用者唯一識別碼 (UUID)。
 * @param {string} params.version - 待校驗的會話版本號 (來自 JWT Claims)。
 * @returns {Promise<boolean>} - 返回 true 代表版本匹配且有效；false 代表版本不符或快取不存在。
 * @throws {ServiceLayerProcessError} - 當快取伺服器連線異常或讀取失敗時拋出。
 */
async function checkVersion({ user_id, version }) {
  const component_name = "service.cache.auth.app.checkVersion";

  let flow_stage = "CACHE_VERSION_RETRIEVAL"; // 階段：快取層會話版本數據檢索

  const key = `${PREFIX_APP_SESSION}${user_id}`;

  try {
    const cache_version = await R_Cache.hget(key, "version");
    return !!cache_version && cache_version === version;
  } catch (cause) {
    throw new ServiceLayerProcessError(
      "Cache 讀取會話版本失敗",
      ERR_CODES.SYSTEM.CACHE_ERROR,
      { component_name, flow_stage, provider, key, user_id },
      { cause },
    );
  }
}

/**
 * 執行會話版本號的快取回填 (Cache Backfill)。
 * 當快取失效但資料庫驗證成功時，將有效版本號同步至 Redis 並還原其剩餘生存時間 (TTL)。
 *
 * 【支持軟處理】此動作屬於「效能補償性副作用」:
 * 作為 DB 驗證完成後的補償，回填失敗僅影響下次請求的效能，不應中斷本次成功的用戶流程。
 *
 * @param {object} params - 回填參數物件。
 * @param {string} params.user_id - 使用者唯一識別碼 (UUID)。
 * @param {string} params.version - 從資料庫同步過來的有效會話版本號。
 * @param {number} params.ttl - 該會話在 Redis 中應維持的剩餘有效秒數。
 * @returns {Promise<boolean>} - 返回回填執行結果（成功或失敗）。
 */
async function backfillVersion({ user_id, version, ttl }) {
  const component_name = "service.cache.auth.app.backfillVersion";

  let flow_stage = "SESSION_VERSION_BACKFILL"; // 階段：執行會話版本號的快取緩存補償

  const key = `${PREFIX_APP_SESSION}${user_id}`;

  try {
    // 僅同步 version，並設定與 DB 一致的剩餘過期時間
    await R_Cache.hsetex(key, { version }, ttl);
    return true;
  } catch (error) {
    let meta = { flow_stage, provider, component_name, key, version, ssttl };

    // backfillVersion 是緩存回填業務，若失敗僅以 trace 記錄，不需拋出異常中斷業務
    tracer.emitTrace(error, "Cache 回填會話版本數據失敗", meta);
    return false;
  }
}

/**
 * 初始化用戶的認證會話緩存數據。
 * 執行 UUID 生成、Token 加密等業務安全邏輯，並調用 Repository 儲存。
 *
 * 【不支持軟處理】此為「狀態變更」操作：
 * 承諾將數據同步至快取，若失敗卻不回報，將導致後續請求立即產生 Cache Miss 或數據不一致。
 * 必須讓上層知曉並決定是否繼續流程。
 *
 * @param {object} params - 包含 oauth, user_id, version, ttl 等。
 * @returns {Promise<boolean>} - 是否成功寫入。
 */
async function initSession({
  oauth,
  user_id,
  version,
  ttl,
  encrypted_at,
  at_exp_at,
  rt_exp_at,
}) {
  const component_name = "service.cache.auth.app.initSession";
  const key = `${PREFIX_APP_SESSION}${user_id}`;

  let flow_stage = "CACHE_SESSION_INIT"; // 階段：初始化 Session 緩存數據

  // 轉換為秒級時間戳
  const at_exp_ts_sec = Math.floor(at_exp_at.getTime() / 1000);
  const rt_exp_ts_sec = Math.floor(rt_exp_at.getTime() / 1000);

  const fields = {
    [`${oauth}_encrypted_at`]: encrypted_at,
    [`${oauth}_at_exp_ts_sec`]: at_exp_ts_sec,
    [`${oauth}_rt_exp_ts_sec`]: rt_exp_ts_sec,
    version,
  };

  try {
    // 存入 Cache
    await R_Cache.hsetex(key, fields, ttl);
    return true;
  } catch (cause) {
    // Session 業務領域中，發生了 Cache 基礎故障
    throw new ServiceLayerProcessError(
      `Cache Sessoin 建立 OAuth:${oauth} 數據失敗。`,
      ERR_CODES.APP_AUTH.SESSION_CACHE_FAILURE,
      {
        component_name,
        flow_stage,
        provider,
        ...fields,
        oauth,
        key,
        ttl,
      },
      { cause },
    );
  }
}

/**
 * 設置或更新應用程式的用戶 Profile 緩存數據。
 * 將用戶的基本資訊（如 email、暱稱、頭像等）以 HASH 結構存入緩存，
 * 並設定固定的存活時間 (TTL)，以供後續快速存取，減少資料庫負載。
 *
 * 【不支持軟處理】寫入操作具有「同步責任」：
 * 若內部吞掉錯誤，系統會誤判資料已同步，導致前端讀取到舊資料。
 * 保持拋錯可讓業務層根據場景（如：登入流）選擇性進行容錯處理。
 *
 * @param {object} profiles - 包含 id, email, nickname, avatar 等 Profile 數據。
 * @returns {Promise<void>}
 * @throws {ServiceLayerProcessError} 如果緩存持久化操作失敗，拋出業務處理錯誤。
 */
async function setProfile(profiles) {
  const component_name = "service.cache.auth.app.setProfile";

  let flow_stage = "CACHE_PROFILE_SET"; // 階段：同步用戶個人資料至快取
  const key = `${PREFIX_APP_PROFILE}${profiles.id}`;
  const cacheData = {
    id: profiles.id,
    email: profiles.email,
    nickname: profiles.nickname,
    avatar: profiles.avatar,
    // 有其他 profile 欄位可在此擴展
  };

  try {
    // 設置 APP Cache Profile
    return await R_Cache.hsetex(key, cacheData, APP_PROFILE_TTL);
  } catch (cause) {
    throw new ServiceLayerProcessError(
      "建立 APP 會話資料(Profile)時，緩存持久化失敗。",
      ERR_CODES.APP_AUTH.PROFILE_CACHE_FAILURE,
      {
        component_name,
        flow_stage,
        provider,
        key,
        ...profiles,
        ttl: APP_PROFILE_TTL,
      },
      { cause },
    );
  }
}

/**
 * 從快取獲取使用者設定檔 (HGETALL)。
 * 採用「軟失敗」設計：
 *
 * 【支持軟處理】讀取操作本質具備「天然退路」:
 * 若 Redis 報錯，紀錄追蹤資訊並返回空值，確保業務能回退至資料庫。
 *
 * @param {string} user_id - 使用者唯一識別碼。
 * @returns {Promise<object|null>} - 返回設定檔物件，若快取未命中或連線異常則返回 null。
 */
async function getProfile(user_id) {
  const component_name = "cache.auth.app.getProfile";

  const flow_stage = "REDIS_HGETALL_EXECUTION"; // Redis 哈希讀取階段
  const key = `${PREFIX_APP_PROFILE}${user_id}`;
  try {
    const data = await R_Cache.hgetall(key);

    // ioredis 的 hgetall 在 Key 不存在時返回空物件 {}
    if (!data || Object.keys(data).length === 0) {
      return null;
    }

    return data;
  } catch (cause) {
    // 緩存層異常不應拋出，紀錄 Trace 後「靜默回退」
    tracer.emitTrace(
      cause,
      `Cache 讀取 Profile 異常，系統將自動回退至 DB 查詢。(Key: ${key})`,
      {
        flow_stage,
        provider,
        component_name,
        user_id,
        key,
      },
    );

    return null;
  }
}

async function destoryProfile(user_id) {
  const component_name = "cache.auth.app.destoryProfile";

  // 執行緩存實體清除
  const flow_stage = "CACHE_ENTITY_PURGE";
  const key = `${PREFIX_APP_PROFILE}${user_id}`;
  try {
    return await R_Cache.del(key);
  } catch (cause) {
    // 緩存層異常不應拋出，紀錄 Trace 後「靜默回退」
    tracer.emitTrace(cause, `Cache 刪除 Profile 發生異常。(Key: ${key})`, {
      flow_stage,
      provider,
      component_name,
      user_id,
      key,
    });

    return 0;
  }
}

async function destorySession(user_id) {
  const component_name = "cache.auth.app.destorySession";

  // 執行快取會話實體之非同步刪除/連結斷開
  const flow_stage = "CACHE_SESSION_UNLINK";
  const key = `${PREFIX_APP_SESSION}${user_id}`;
  try {
    return await R_Cache.del(key);
  } catch (cause) {
    // 緩存層異常不應拋出，紀錄 Trace 後「靜默回退」
    tracer.emitTrace(cause, `Cache 刪除 Session 發生異常。(Key: ${key})`, {
      flow_stage,
      provider,
      component_name,
      key,
    });

    return 0;
  }
}

//* EXPORT
module.exports = {
  backfillVersion,
  checkVersion,
  initSession,
  setProfile,
  getProfile,
  destoryProfile,
  destorySession,
  // TODO ------------------------ 忽略下方

  getSession,
};

/**
 * 核心安全檢查：驗證 Token payload 攜帶的版本號與後端 Session 狀態是否一致。
 * 此函數為 Token 驗證的第二道防線，專門處理資安相關的狀態不匹配錯誤。
 *
 * @private
 * @async
 * @param {object} payload - 從 AT 或 RT 解碼/驗證後得到的 payload ({ user_id, version })。
 * @param { string } tokenType - 指示當前驗證的是 Access Token (AT) 還是 Refresh Token (RT)。
 * @returns {Promise<object>} - 如果通過驗證，返回 Session 物件。
 * @throws {ServiceLayerProcessError} - ServiceLayerProcessError
 */
async function getSession({ user_id, version }) {
  const key = `${PREFIX_APP_SESSION}${user_id}`;
  const session = await R_Cache.hgetall(key);
  // Session 不存在 (最高風險)
  // AT/RT 有效，但後端 Session 丟失均被視為安全異常。
  if (!session) {
    const code = ERR_CODES.APP_AUTH.SESSION_MISSING_SECURITY;
    const message = `APP Session Token JWT 驗證通過，卻查找不到相應的 SESSION。`;
    throw new ServiceLayerProcessError(message, code, { user_id });
  }
  // 版本不匹配 (高風險)
  // Token 版本與 Session 內儲存的版本不一致，表示 Token 已廢棄（舊設備/挾持風險）。
  if (session.version !== version) {
    const code = ERR_CODES.APP_AUTH.VERSION_MISMATCH_SECURITY;
    const message = `APP Session Token JWT 驗證通過，但 version 不匹配。`;
    throw new ServiceLayerProcessError(message, code, {
      user_id,
      version,
    });
  }
  // 返回 Session 供後續流程使用 (例如：無感刷新)
  return session;
}
