/** controller/auth.js
 *
 */

//* _Modules
const { authHelper, logger, Diagnostics } = require("../utils");
const S = require("../service");

//* Constant
const { getAppTokenString, clearAppSession } = authHelper;
const { SuccModel } = Diagnostics;
const { AppFacade: S_Auth_AppFacade } = S.Auth;

const provider = "APP_AUTH";

// *Public

async function logout(ctx) {
  const component_name = "controller.auth.logout";

  // 啟動應用端會話撤銷流程
  let flow_stage = "APP_REVOCATION_INIT";

  const tokenString = getAppTokenString(ctx);

  if (tokenString) {
    await S_Auth_AppFacade.clearSession(tokenString);
  } else {
    logger.info(
      `[Logout] No session cookie detected. Client already in unauthenticated state.`,
      {
        requestId: ctx.state._?.requestId,
        component_name,
      },
    );
  }

  // 執行客戶端憑證抹除
  flow_stage = "CLIENT_COOKIE_CLEARANCE";

  // 確保客戶端 Cookie 徹底抹除
  clearAppSession(ctx);

  ctx.body = new SuccModel();
  return;
}

module.exports = {
  logout,
};
