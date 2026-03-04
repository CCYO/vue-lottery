/** controller/line.js
 *
 */

//* _Modules
const S = require("../service");
const { authHelper } = require("../utils");

//* Constant
const { setAppSession } = authHelper;
const { LineFacade: S_Auth_LineFacade, AppFacade: S_Auth_AppFacade } = S.Auth;

const provider = "Line";

/**
 * 處理 LINE 授權請求的引導流程。
 * 1. 清理與驗證用戶提供的目標重定向 URL (target_page)。
 * 2. 記錄 URL 清理過程中的安全性警告。
 * 3. 調用 Service 層啟動授權流程。
 * 4. 將用戶重定向 (HTTP 302) 到 LINE 官方的授權頁面。
 *
 * @param {object} ctx - Koa 上下文物件。
 * @returns {void} - 執行 HTTP 重定向，無返回值。
 * @throws {SystemError} - 當授權網址構建失敗時拋出。
 */
async function redirectToOAuth(ctx) {
  const component_name = "controller.line.redirectToOAuth";

  let flow_stage = "GENERATE_AUTH_URL"; // 階段：生成 LINE OAuth 2.0 授權請求網址

  // 取得由 guest 中間件預先清洗後的安全目標頁面路徑
  const safeRedirectPath = ctx.state.safeRedirectPath;

  const authUrl = await S_Auth_LineFacade.buildAuthCodeReqUrl(safeRedirectPath);

  ctx.redirect(authUrl);
  return;
}

/**
 * 處理 LINE 授權回調 (Authorization Code Callback)
 * 核心流程：交換授權碼 (Code)、身份持久化 (Persistence)、簽發 App Session。
 * @param {object} ctx - Koa 上下文物件。
 * @returns {void}
 */
async function exchangeCodeForLogin(ctx) {
  const component_name = "controller.line.exchangeCodeForLogin";

  //* 執行 Service 層複合業務邏輯
  let flow_stage = "SERVICE_FACADE_EXECUTION";

  const { code, state } = ctx.query;

  // 交換 Token、註冊/登入、同步快取
  const { target_page, user_id, version, timeline } =
    await S_Auth_LineFacade.processAuth({ state, code });

  //* 應用端 Session Token 簽發
  flow_stage = "ISSUE_APP_SESSION_TOKEN";
  const tokenString = await S_Auth_AppFacade.issueSessionToken({
    version,
    user_id,
    cookie_exp_ts_ms: timeline.app_session_exp_at.getTime(),
  });

  //* 客戶端憑證封裝與重定向
  flow_stage = "RESPONSE_SET_COOKIE_AND_REDIRECT";
  setAppSession(ctx, tokenString);

  ctx.redirect(`https://${ctx.host}${target_page}`);

  return;
}

//* Export
module.exports = {
  redirectToOAuth,
  exchangeCodeForLogin,

  // TODO ---------- 忽略下方
};
