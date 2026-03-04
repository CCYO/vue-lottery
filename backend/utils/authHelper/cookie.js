const { COOKIE_POLICY } = require("../../config");
const { COOKIE_NAME, COOKIE_OPTIONS } = COOKIE_POLICY.APP.SESSION;

function getAppTokenString(ctx) {
  return ctx.cookies.get(COOKIE_NAME);
}

function setAppSession(ctx, value) {
  ctx.cookies.set(COOKIE_NAME, value, COOKIE_OPTIONS);
}

function clearAppSession(ctx) {
  // 封裝統一的過期配置
  const clearOptions = {
    ...COOKIE_OPTIONS,
    maxAge: 0, // 立即過期
    expires: new Date(0), // 雙重確保：相容部分舊型瀏覽器
  };

  ctx.cookies.set(COOKIE_NAME, null, clearOptions);
}

module.exports = { getAppTokenString, setAppSession, clearAppSession };
