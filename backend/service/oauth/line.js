/** service/oauth/line.js
 *
 */

//* _Modules
const _CONFIG = require("../../_config");
const { Diagnostics, httpClient, jwt } = require("../../utils");

//* Constant
const { LOGIN: LINE_API_LOGIN } = _CONFIG.LINE_API;
const { ExternalAPIError, ServiceLayerProcessError, ERR_CODES } = Diagnostics;
const provider = "Line";

//* Public

/**
 * 組裝 LINE 授權碼請求 (Authorization Code Request) 的 URL。
 * [LINE authorization API](https://developers.line.biz/en/docs/line-login/integrate-line-login/#making-an-authorization-request)
 * @param {string} state - 用於 CSRF 防禦的隨機字串。
 * @returns {string} - 完整的 LINE 授權 URL。
 */
function buildAuthUrl(state) {
  const compoment_name = "oauth.line.buildAuthUrl";
  const flow_stage = "LINE_PROTOCOL_QUERY_ENHANCEMENT"; // 階段：執行 LINE 授權協議 URL 參數封裝

  // URL QUERY
  const query = new URLSearchParams({
    response_type: "code",
    client_id: LINE_API_LOGIN.client_id,
    redirect_uri: LINE_API_LOGIN.redirect_uri,
    scope: LINE_API_LOGIN.scope,
    // 在登入時請求加好友
    friendship_status_changed: true,
    state,
  }).toString();

  return `${LINE_API_LOGIN.authorizationAPI}?${query}`;
}

/**
 * 使用授權碼 (Authorization Code) 向 LINE 換取存取憑證與使用者身份資訊。
 *
 * @param {string} code - 從 LINE Login 回調中取得的 Authorization Code。
 * @returns {Promise<object>} Promise 包含所有必要憑證與用戶身份聲明(Claims)。
 * @throws {ServiceLayerProcessError} 當 API 呼叫失敗或數據解析異常時拋出。
 */
async function retrieveUserCredentials(code) {
  const compoment_name = "oauth.line.retrieveUserCredentials";
  let flow_stage = "LINE_OAUTH_TOKEN_EXCHANGE"; // 階段：LINE 授權碼交換憑證 API 調用

  // 提供給 Line Login API 取得 token 的參數
  const payload = {
    grant_type: "authorization_code",
    code,
    client_id: LINE_API_LOGIN.client_id,
    client_secret: LINE_API_LOGIN.client_secret,
    redirect_uri: LINE_API_LOGIN.redirect_uri,
  };

  const headers = {
    "Content-Type": "application/x-www-form-urlencoded",
  };

  let tokenResponse;
  try {
    // [取得 access token](https://developers.line.biz/en/reference/line-login/#issue-access-token)
    tokenResponse = await httpClient.post(
      "https://api.line.me/oauth2/v2.1/token",
      payload,
      { headers },
    );
  } catch (cause) {
    let message;
    let code;

    if (cause instanceof ExternalAPIError) {
      message = "LINE Authz Code 交換憑證 API 失敗";
      code = ERR_CODES.LINE_OAUTH.CODE_EXCH_API_FAILED;
    } else {
      // 可能是 httpClient 內部崩潰、攔截器報錯、或代碼邏輯錯誤 (非 Axios 錯誤)
      // 給予「預期外的 API 調用失敗」之語意
      message = "LINE 授權碼交換流程內部異常";
      code = ERR_CODES.SYSTEM.UNEXPECTED_API_FAILURE;
    }

    throw new ServiceLayerProcessError(
      message,
      code,
      { flow_stage, compoment_name, provider },
      { cause },
    );
  }

  flow_stage = "ID_TOKEN_DECODING"; // 階段：對 LINE 返回的 ID Token 執行數據解碼

  const {
    access_token, // AT
    expires_in, // AT 效期(sec)
    refresh_token, // RT
    id_token, // JWT 格式，包含 LINE 會員資訊
  } = tokenResponse.data;

  // 由於 ID Token 是直接從 LINE Token 端點透過安全的 POST 請求取得，
  // 可視為已信任，故直接進行解碼（decode）而不進行網路驗證。
  // [驗證 id_token](https://developers.line.biz/en/reference/line-login/#verify-access-token)

  // 從 ID Token claims 中解構用戶身份資訊
  // [id_token claim](https://developers.line.biz/en/docs/line-login/verify-id-token/#payload)
  const { sub, email, name, picture } = jwt.decode(id_token);

  return {
    access_token,
    expires_in,
    refresh_token,
    sub,
    email,
    name,
    picture,
  };
}

//* Export
module.exports = {
  buildAuthUrl,
  retrieveUserCredentials,
};
