/** middleware.auth.line.js
 *
 */

//* _Modules
const { Diagnostics } = require("../../utils");

//* Controller
const { ServiceLayerProcessError, ERR_CODES } = Diagnostics;

const provider = "Line";

//* Public

/**
 * 驗證 LINE OAuth 回調協議參數
 */
async function validateCallback(ctx, next) {
  const component_name = "middleware.auth.line.validateCallback";

  // 協議合法性檢查
  let flow_stage = "OAUTH_LINE_PROTOCOL_VALIDATION";

  const { state, error, error_description, code } = ctx.query;

  //* 缺失 CSRF 防禦機制的 state
  if (!state) {
    throw new ServiceLayerProcessError(
      `LINE OAUTH 授權回調階段，發現缺失用來防範 CRSF 的 STATE 參數`,
      ERR_CODES.LINE_AUTH.STATE_MISSING,
      { flow_stage, provider, component_name },
    );
  }

  //* LINE 服務端拒絕授權
  if (error) {
    throw new ServiceLayerProcessError(
      `LINE OAUTH 授權回調階段，顯示拒絕授權： ${error_description}`,
      ERR_CODES.LINE_AUTH.AUTH_CALLBACK_REJECTED,
      { flow_stage, provider, component_name, error, error_description },
    );
  }

  if (!code) {
    throw new ServiceLayerProcessError(
      "LINE 授權回調協議錯誤：缺少 code 參數",
      ERR_CODES.LINE_AUTH.CODE_MISSING,
      { flow_stage, provider, component_name },
    );
  }

  await next();
}

//* Exports
module.exports = {
  validateCallback,

  // TODO ---------- 忽略下方
};
