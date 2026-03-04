// ! [擴充用] ------ 以下是 Line RT / AT 刷新機制 -----------
// service/oauth/_line.js

/* --- CONFIG --- */
const _CONFIG = require("../../_config");

// ---- _Modules
const { Diagnostics, httpClient, cryptoUtils, jwt } = require("../../utils");
const R = require("../../repository");

// ---- CONSTANT
const {
  SystemError,
  ExternalAPIError,
  ServiceLayerProcessError,

  ERR_CODES,
  ERR_REGISTRY,
} = Diagnostics;

const {
  LINE_API: { LOGIN: LINE_API_LOGIN },
} = _CONFIG;

async function rotateLineCredential(rt) {
  let response;
  try {
    // 使用 Line RT 進行 Line Login API 請求
    // [ 以 refresh token 請求 access token ](https://developers.line.biz/en/reference/line-login/#refresh-access-token)

    // 提供給 Line Login API 取得 token 的 queryString 參數
    const payload = {
      grant_type: "refresh_token",
      refresh_token: rt,
      client_id: LINE_API_LOGIN.client_id,
      client_secret: LINE_API_LOGIN.client_secret,
    };

    const headers = {
      "Content-Type": "application/x-www-form-urlencoded",
    };

    // [取得 access token](https://developers.line.biz/en/reference/line-login/#issue-access-token)
    response = await httpClient.post(
      "https://api.line.me/oauth2/v2.1/token",
      payload,
      { headers }
    );
  } catch (apiErr) {
    // 主要錯誤情境
    const CONDITION = `LINE RT 交換憑證的 API 失敗，`;

    // 此類錯誤 (非 ExternalAPIError) 代表應用程式的基礎失敗。
    // 錯誤根源在於應用程式本身 (如 HTTP 客戶端、網路堆疊、程式碼邏輯)
    // 而非 LINE 服務器返回的標準錯誤響應。
    if (!(apiErr instanceof ExternalAPIError)) {
      throw new ServiceLayerProcessError(
        `${CONDITION}發生非預期的內部錯誤。`,
        ERR_CODES.SYSTEM.UNEXPECTED_API_FAILURE,
        apiErr
      );
    }

    /**
     * ExternalAPIError 處理 (基於 LINE 官方文檔 Status Codes)
     *
     * 處理策略：將 LINE API 返回的錯誤分組，以實現精確的監控和用戶訊息引導。
     *
     * 503 (Service Unavailable): 由 httpClient 攔截器代理的網路連線或超時錯誤。
     * 429 (Too Many Requests): 請求頻率超出限制，屬於系統壓力錯誤。
     * 400, 401: 授權碼無效或憑證錯誤。
     * - 400 (Bad Request): 參數錯誤
     * - 401 (Unauthorized): 授權 Header 錯誤
     * 403, 413, 500: 其他未明確處理的錯誤，統一歸類為 UNKNOWN_ERROR。
     * - 403 (Forbidden): 客戶端無權使用此 API (檢查 Client Secret/ID 配置)。
     * - 413 (Payload Too Large): 請求負載過大 (此流程極罕見)。
     * - 500 (Internal Server Error): LINE 服務器暫時性錯誤。
     */

    let errorCode, errorMessage;

    // API 服務中斷 or 網路連線失敗/超時
    if (apiErr.isStatus(503)) {
      errorCode = ERR_CODES.LINE_OAUTH.CODE_EXCH_API_UNAVAILABLE;
      errorMessage = `${CONDITION}服務中斷或連線失敗。`;
    }

    // 頻率限制
    // - 註：後端應用對 LINE API 的請求頻率超限。
    else if (apiErr.isStatus(429)) {
      errorCode = ERR_CODES.LINE_OAUTH.CODE_EXCH_RATE_LIMIT;
      errorMessage = `${CONDITION}已超出請求頻率限制。`;
    }

    // 授權碼無效或過期
    // - 註：雖然這個 API 請求是伺服器對伺服器發出的，
    // - 但導致 400/401 錯誤的根本原因在於，
    // - 請求中使用的 code（授權碼）已經失效
    // -（使用者操作超時、Code 被重複使用、或前端篡改）。
    // - 因此，這個伺服器錯誤的根源可以追溯到前端用戶的授權時效性。
    else if (apiErr.isStatus([400, 401])) {
      errorCode = ERR_CODES.LINE_OAUTH.CODE_EXCH_INVALID_GRANT;
      errorMessage = `${CONDITION}LINE 授權碼無效或已過期。`;
    }

    // 所有其他的外部 API 錯誤 (例如 LINE 服務端返回的未知 5xx, 403, 413)
    else {
      errorCode = ERR_CODES.LINE_OAUTH.CODE_EXCH_API_UNKNOWN_ERROR;
      errorMessage = `${CONDITION}返回未知狀態碼: ${apiErr.status}`;
    }
    throw new ServiceLayerProcessError(errorMessage, errorCode, apiErr);
  }

  const { access_token, refresh_token, expires_in } = response.data;

  return {
    access_token,
    refresh_token,
    expires_in,
  };
}

/**
 * 向 LINE Login API 發起請求，以 Access Token 獲取用戶的 Profile 資訊。
 *
 * @param {string} access_token - LINE API 返回的 Access Token。
 * @returns {Promise<object>} - 包含 { user_id, name, picture, email } 的用戶資料物件。
 * @throws {SystemError.ExternalAPIError} - 如果 LINE API 返回非 2xx 狀態或網路錯誤。
 */
async function fetchLineUserProfile(access_token) {
  // ----------
  // 使用 access_token 申請 使用者資訊
  // ----------

  let response_info;
  try {
    // [以 access token 請求使用者資訊](https://developers.line.biz/en/reference/line-login/#userinfo)
    response_info = await httpClient.get(
      "https://api.line.me/oauth2/v2.1/userinfo",
      {
        headers: {
          Authorization: `Bearer ${access_token}`,
        },
      }
    );
  } catch (apiErr) {
    // 非預期的內部系統錯誤
    if (!(apiErr instanceof ExternalAPIError)) {
      // SYSTEM 代表應用程式基礎設施失敗：這段程式碼捕獲的錯誤，其根源是應用程式本身的 HTTP 客戶端、網路堆疊或程式碼質量出了問題，而不是 LINE 服務器告訴你 "Code 無效"。
      throw new ServiceLayerProcessError(
        "LINE AT 交換 User Profile 的 API 失敗，發生非預期的內部錯誤。",
        ERR_CODES.SYSTEM.UNEXPECTED_API_FAILURE,
        apiErr // 將原始非 ExternalAPIError 作為 cause
      );
    }

    /**
     * ExternalAPIError 處理 (基於 LINE 官方文檔 Status Codes)
     *
     * 處理策略：將 LINE API 返回的錯誤分組，以實現精確的監控和用戶訊息引導。
     *
     * 503 (Service Unavailable): 由 httpClient 攔截器代理的網路連線或超時錯誤。
     * 429 (Too Many Requests): 請求頻率超出限制，屬於系統壓力錯誤。
     * 400, 401: 授權碼無效或憑證錯誤。
     * - 400 (Bad Request): 參數錯誤
     * - 401 (Unauthorized): 授權 Header 錯誤
     * 403, 413, 500: 其他未明確處理的錯誤，統一歸類為 UNKNOWN_ERROR。
     * - 403 (Forbidden): 客戶端無權使用此 API (檢查 Client Secret/ID 配置)。
     * - 413 (Payload Too Large): 請求負載過大 (此流程極罕見)。
     * - 500 (Internal Server Error): LINE 服務器暫時性錯誤。
     */

    let errorCode, errorMessage;

    // API 服務中斷 or 網路連線失敗/超時
    if (apiErr.isStatus(503)) {
      // 未定義
      errorCode = ERR_CODES.LINE_OAUTH.AT_EXCH_API_UNAVAILABLE;
      errorMessage = "LINE AT 交換使用者數據 API 失敗，服務中斷或連線失敗。";
    }

    // 頻率限制
    // - 註：後端應用對 LINE API 的請求頻率超限。
    else if (apiErr.isStatus(429)) {
      errorCode = ERR_CODES.LINE_OAUTH.AT_EXCH_RATE_LIMIT;
      errorMessage = "LINE AT 交換使用者數據失敗，已超出請求頻率限制。";
    }

    // 授權碼無效或過期
    // - 註：雖然這個 API 請求是伺服器對伺服器發出的，
    // - 但導致 400/401 錯誤的根本原因在於，
    // - 請求中使用的 AT 已經失效
    // -（使用者操作超時、Code 被重複使用、或前端篡改）。
    // - 因此，這個伺服器錯誤的根源可以追溯到前端用戶的授權時效性。
    else if (apiErr.isStatus([400, 401])) {
      errorCode = ERR_CODES.LINE_OAUTH.AT_EXCH_INVALID_GRANT;
      errorMessage = "LINE AT 交換使用者數據 API 失敗，LINE AT 無效或已過期。";
    }

    // 所有其他的外部 API 錯誤 (例如 LINE 服務端返回的未知 5xx, 403, 413)
    else {
      errorCode = ERR_CODES.LINE_OAUTH.AT_EXCH_API_UNKNOWN_ERROR;
      errorMessage = `LINE AT 交換使用者數據 API 失敗，返回未知狀態碼: ${apiErr.status}`;
    }

    throw new ServiceLayerProcessError(errorMessage, errorCode, apiErr);
  }

  const { sub, name, picture, email } = response_info;
  return { sub, name, picture, email };
}

/**
 * 執行 Refresh Token 輪替流程 (RT Rotation)。
 * 1. 從 DB 取得舊的 Refresh Token。
 * 2. 向 LINE API 申請新的 Access Token 和 Refresh Token。
 *
 * @param {string} user_id - LINE 用戶唯一識別碼。
 * @returns {Promise<{ access_token: string, access_token_exp: number, refresh_token: string }>}
 * - 返回 LINE API 響應中的新憑證物件。
 * @throws {SystemError} - 拋出所有標準化錯誤。
 */

async function rotateLineCredential(user_id) {
  // 向 DB 取得 LINE RT
  const profile = await R.line.findUserData(user_id);
  if (!profile) {
    throw new SystemError(
      ERR_REGISTRY[ERR_CODES.LINE_AUTH.PROFILE_NOT_FOUND],
      new Error(`User profile not found in DB (ID: ${user_id})`)
    );
  }
  if (!profile.refresh_token) {
    throw new SystemError(
      ERR_REGISTRY[ERR_CODES.LINE_AUTH.PROFILE_RT_MISSING],
      new Error(`Refresh Token field is empty for user ID: ${user_id}`)
    );
  }

  // ----------
  // 向 LINE 申請新的憑證
  // ----------
  const body = {
    grant_type: "refresh_token",
    refresh_token: profile.refresh_token,
    client_id: LINE_API_LOGIN.client_id,
    client_secret: LINE_API_LOGIN.client_secret,
  };

  try {
    const response_token = await httpClient.post(
      "https://api.line.me/oauth2/v2.1/token",
      body,
      {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
      }
    );
    const {
      access_token,
      refresh_token,
      expires_in: access_token_exp,
    } = response_token.data;
    return { access_token, access_token_exp, refresh_token };
  } catch (apiErr) {
    // 非預期的內部錯誤 (例如：TypeError、程式碼邏輯錯誤)
    if (!(apiErr instanceof ExternalAPIError)) {
      // SYSTEM 代表應用程式基礎設施失敗：這段程式碼捕獲的錯誤，其根源是應用程式本身的 HTTP 客戶端、網路堆疊或程式碼質量出了問題，而不是 LINE 服務器告訴你 "Code 無效"。
      throw new ServiceLayerProcessError(
        "LINE RT 交換憑證 API 失敗，發生非預期的內部錯誤。",
        ERR_CODES.SYSTEM.UNEXPECTED_API_FAILURE,
        apiErr // 將原始非 ExternalAPIError 作為 cause
      );
    }
    let errorCode, errorMessage;

    // API 服務中斷 or 網路連線失敗
    if (apiErr.isStatus(503)) {
      errorCode = ERR_CODES.LINE_AUTH.RT_API_UNAVAILABLE;
      errorMessage = "LINE RT 交換憑證 API 失敗，服務中斷或連線失敗。";
    }

    // 外部 API 錯誤 (由 httpClient 攔截器拋出)
    // RT 失效/被撤銷 (400/401)
    // 通常是客戶端傳遞的參數無效引起，是使用者層面的錯誤
    else if (apiErr.isStatus([400, 401])) {
      // 💡 使用 RT_CREDENTIAL_INVALID (104001)
      errorCode = ERR_CODES.LINE_AUTH.RT_CREDENTIAL_INVALID;
      errorMessage = "LINE RT 交換憑證 API 失敗，LINE RT 授權碼無效或已過期。";
    }

    // 所有其他的外部 API 錯誤 (例如 LINE 服務端返回的未知 5xx)
    else {
      errorCode = ERR_CODES.LINE_AUTH.RT_API_UNKNOWN_ERROR;
      errorMessage = `LINE RT 交換憑證 API 失敗，返回未知狀態碼: ${apiErr.status}`;
    }
    throw new ServiceLayerProcessError(errorMessage, errorCode, apiErr);
  }
}

// JWT Claim 皆不變，僅 expiresIn 延長
async function reIssueAT({
  user_id,
  name,
  email,
  picture,
  version,
  cookie_exp_ts_sec,
}) {
  const secretKey = BACKEND.AT_KEY;
  const expiresIn = LINE_TOKEN.AT.JWT.EXP;

  // JWT 簽名 (調用底層工具)
  const token = await jwt.asyncSign(
    { user_id, name, email, picture, version, cookie_exp_ts_sec },
    secretKey,
    { expiresIn }
  );

  // 計算重簽 AT-C 的 maxAge
  const maxAge = cookie_exp_ts_sec * 1000 - new Date().getTime();
  const options = { ...LINE_TOKEN.AT.COOKIE.OPTIONS, maxAge };

  return {
    jwt: token,
    name: LINE_TOKEN.AT.COOKIE.NAME,
    options,
  };
}

/**
 * 刪除用戶的認證會話緩存數據。
 * @param {string} user_id - 用戶的唯一識別碼 (User ID)。
 * @returns {Promise<boolean>} - 刪除操作執行成功時返回 true。
 */
async function removeSession(user_id) {
  return await R.cache.deleteLineSession(user_id);
}

/**
 * @typedef {('MISSING'|'EXPIRED'|'SUCCESS')} ValidationStatus
 * 驗證結果的狀態。
 * MISSING: 請求中缺少 State 參數 (高機率 CSRF 或錯誤導向)。
 * EXPIRED: State 在 Redis 中不存在 (過期或已被重複使用/重放攻擊)。
 * SUCCESS: 驗證成功，狀態碼有效。
 */

/**
 * @typedef {object} LineCredentials
 * @property {string} access_token - LINE 存取令牌 (Access Token)，用於呼叫資源 API。
 * @property {number} access_token_exp - 存取令牌的 UNIX 時間戳過期時間 (seconds)。
 * @property {string} refresh_token - LINE 刷新令牌 (Refresh Token)，用於延長存取令牌效期。
 * @property {string} user_id - LINE 用戶的唯一識別碼 (來自 ID Token 的 sub 字段)。
 * @property {string} [email] - 用戶的 Email 地址 (如果 scope 包含 email)。
 * @property {string} [name] - 用戶的顯示名稱 (來自 ID Token)。
 * @property {string} [picture] - 用戶的頭像 URL (來自 ID Token)。
 */

// 以 line AT 向 LINE API 取得使用者資訊
async function retrieveLineUserProfile(session) {
  const encodedToken = session.encodedToken;
  const access_token = cryptoUtils.decryptToken(encodedToken, LOGIN_API.AT_KEY);
  const headers = {
    Authorization: `Bearer ${access_token}`,
  };
  let response;
  try {
    // LINE LOGIN API [https://developers.line.biz/en/reference/line-login/#userinfo]
    response = await httpClient.get(
      "https://api.line.me/oauth2/v2.1/userinfo",
      {
        headers,
      }
    );
  } catch (apiErr) {
    // 非預期的內部系統錯誤
    if (!(apiErr instanceof ExternalAPIError)) {
      // SYSTEM 代表應用程式基礎設施失敗：這段程式碼捕獲的錯誤，其根源是應用程式本身的 HTTP 客戶端、網路堆疊或程式碼質量出了問題，而不是 LINE 服務器告訴你 "Code 無效"。
      throw new ServiceLayerProcessError(
        "LINE Authz Code 交換憑證 API 失敗，發生非預期的內部錯誤。",
        ERR_CODES.SYSTEM.UNEXPECTED_API_FAILURE,
        apiErr // 將原始非 ExternalAPIError 作為 cause
      );
    }

    let errorCode, errorMessage;
    // 網路/服務不可用
    if (apiErr.isStatus(503)) {
      // 未定義
      errorCode = ERR_CODES.LINE_AUTH.AT_API_UNAVAILABLE;
      errorMessage = "LINE AT 交換憑證 API 失敗，服務中斷或連線失敗。";
    }

    // 授權碼無效 (400/401)，
    // 通常是客戶端傳遞的參數無效引起，是使用者層面的錯誤
    else if (apiErr.isStatus([400, 401])) {
      // 未定義
      errorCode = ERR_CODES.LINE_AUTH.AT_CREDENTIAL_INVALID;
      errorMessage = "LINE AT 交換憑證 API 失敗，LINE RT 授權碼無效或已過期。";
    }

    // 所有其他的外部 API 錯誤 (例如 LINE 服務端返回的未知 5xx)
    else {
      // 未定義
      errorCode = ERR_CODES.LINE_AUTH.AT_API_UNKNOWN_ERROR;
      errorMessage = `LINE AT 交換憑證 API 失敗，返回未知狀態碼: ${apiErr.status}`;
    }
    throw new ServiceLayerProcessError(errorMessage, errorCode, apiErr);
  }

  const { sub: user_id, name, picture, email } = response.data;
  return {
    user_id,
    name,
    picture,
    email,
  };
}
