/** middleware/app.js
 *
 */

//* _Modules
const { Diagnostics, urlUtils, authHelper } = require("../utils");
const S = require("../service");

//* Constant
const { setAppSession, getAppTokenString, clearAppSession } = authHelper;
const { tracer } = Diagnostics;
const { AppFacade: S_Auth_AppFacade } = S.Auth;

const provider = "App";

// *Public

/**
 * APP 訪客攔截中間件
 * 1. 執行 URL 消毒審計，防止 Open Redirect 攻擊。
 * 2. 執行「軟性身份識別」，嘗試從 Cookie 恢復會話。
 * 3. 根據驗證結果決定：(A) 直接跳轉目標頁面 (B) 允許進入下游
 */
async function guest(ctx, next) {
  let component_name = "middleware.app.guest";

  let flow_stage = "PRE_AUTH_FLOW_START"; // 階段：授權前置流程啟動

  // 檢查 target url 正當性
  const { path: safeRedirectPath, logPayload } = urlUtils.sanitizeAndDecodeUrl(
    ctx.query.target_page,
    ctx.host,
  );

  // 透過 ctx.state 傳遞
  ctx.state.safeRedirectPath = safeRedirectPath;

  let user_id;

  // *校驗既存 Session Token
  const tokenString = getAppTokenString(ctx);

  if (tokenString) {
    try {
      flow_stage = "PRE_AUTH_SESSION_VALIDATION"; // 階段：授權前置會話校驗

      // 呼叫 Facade 進行 JWT 與 Redis Version 雙重校驗
      const authRes = await S_Auth_AppFacade.verifySession(tokenString);
      user_id = authRes.user_id;
    } catch (error) {
      // 校驗失敗： trace 紀錄 + 清除 cookie + 導向重新登入

      tracer.emitTrace(
        error,
        // 授權前置檢查失敗，清洗污染的 Cookie 並導向重新授權流程
        "Pre-auth session check failed, cleaning cookies and proceeding to re-auth",
        {
          flow_stage,
          provider,
          component_name,
          isSecurity: error.isSecurity,
        },
      );

      clearAppSession(ctx);
    }
  }

  // 安全審計：針對不安全跳轉路徑進行記錄
  if (logPayload) {
    // 登入流程中偵測到潛在的不安全重定向目標
    const desc =
      "Potentially unsafe redirect target detected during login process";

    const src_meta = {
      ...logPayload,
      flow_stage: "URL_DECODE_AND_SANITIZATION", // 階段：URL 解碼與安全性消毒
      provider: "UrlUtils",
      component_name: "utils.urlUtils.sanitizeAndDecodeUrl",
    };

    const ob_meta = {
      flow_stage: "AUTHZ_REDIRECT_AUDIT", // 階段：授權跳轉安全性審計
      provider,
      component_name,
      user_id,
      isSecurity: true, // 涉及跳轉安全，標記為資安相關
    };

    // Trace 日誌記錄
    tracer.emitTrace(src_meta, desc, ob_meta);
  }

  // 登入狀態，導向目標路由
  if (user_id) {
    ctx.redirect(safeRedirectPath);
  }
  // 未登入狀態，進行下個中間件
  else {
    await next();
  }
}

/**
 * API 授權與會話維護中間件 (API Authentication Middleware)。
 * 1. 攔截未帶 Token 的非法 API 請求。
 * 2. 調用 Facade 層執行會話驗證與版本校驗。
 * 3. 處理「無感刷新」：若 Token 處於緩衝期，自動更新瀏覽器 Cookie。
 * 4. 注入使用者 Profile 至 ctx.state，供後續業務邏輯使用。
 *
 * @param {object} ctx - Koa Context 物件。
 * @param {function} next - 下一個中間件函數。
 * @throws {SystemError} - 當驗證失敗或 Token 遺失時，交由全局中間件處理 401/清除 Cookie。
 */
async function apiAuth(ctx, next) {
  const component_name = "middleware.app.apiAuth";

  let flow_stage = "SESSION_TOKEN_EXTRACTION"; // 階段：從 Cookie 容器中提取會話令牌
  const tokenString = getAppTokenString(ctx);

  // session token 驗證＆刷新
  const { newTokenString, profile } =
    await S_Auth_AppFacade.verifyAndRefreshSession(tokenString);

  // 新設制 cookie
  if (newTokenString) {
    flow_stage = "SILENT_REFRESH_COOKIE_SYNC"; // 階段：執行無感刷新，將新簽發的會話令牌寫回瀏覽器 Cookie

    setAppSession(newTokenString);
  }

  ctx.state._profile = profile;

  await next();
}

//* Export
module.exports = {
  guest,
  apiAuth,

  // TODO ---------- 忽略下方

  sessionAuth,
};

/**
 * 處理應用程式會話驗證與靜默刷新的 Koa 中間件。
 * 1. 檢查 Cookie 是否存在 Session Token。
 * 2. 調用 Facade 進行驗證、版本檢查、Profile 獲取及 Token 刷新。
 * 3. 成功時將 Profile 寫入 ctx.state，並設置新的 Token (如果刷新)。
 * 4. 失敗時清除 Cookie 並返回 HTTP 401 錯誤。
 * @param {object} ctx - Koa 上下文物件。
 * @param {function} next - Koa 下一個中間件函數。
 * @returns {void}
 */
async function sessionAuth(ctx, next) {
  const tokenString = getAppTokenString(ctx);

  const { profile, newTokenString } =
    await S_Auth_AppFacade.verifyAndRefreshSession(tokenString);

  ctx.state._profile = profile;

  await next();

  if (newTokenResult) {
    setAppSession(ctx, newTokenString);
  }
}
