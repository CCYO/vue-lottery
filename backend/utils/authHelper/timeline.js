/** utils/authHelper/Timeline.js
 *
 */

//* _Modules
const { COOKIE_POLICY } = require("../../config");

const LINE_RT_EXP_MS = 90 * 24 * 60 * 60 * 1000; // 固定 90 天
const LINE_AT_EXP_SEC = 30 * 24 * 60 * 60 * 1; // 固定 30 天，單位使用秒，是為了配合 LINE 回傳的授權數據 expires_in (AT exp)單位是 Sec
const SESSION_COOKIE_MAXAGE = COOKIE_POLICY.APP.SESSION.COOKIE_OPTIONS.maxAgeMS;
const SESSION_JWT_EXP_MS = COOKIE_POLICY.APP.SESSION.JWT_EXP_MS;

/**
 * @param {number} expires_in - LINE 回傳的有效秒數
 * @param {Date} [now=new Date()] - 選填，若無則自動生成，確保邏輯不崩潰
 */
function createAuthTimeline(expires_in, now = new Date()) {
  const safeNow = now instanceof Date ? now : new Date();
  const nowMs = Math.floor(safeNow.getTime() / 1000) * 1000;

  const safeExpiresIn = Number(expires_in) || LINE_AT_EXP_SEC;

  // LINE Access Token 絕對過期時間
  const line_at_exp_at = new Date(nowMs + safeExpiresIn * 1000);

  // LINE Refresh Token 絕對過期時間
  const line_rt_exp_at = new Date(nowMs + LINE_RT_EXP_MS);

  // APP Session 絕對過期時間 (從配置讀取，確保與 Cookie 同步)
  const app_session_exp_at = new Date(nowMs + SESSION_COOKIE_MAXAGE);

  // APP Cache Session TTL = APP Session 絕對到期時間 - 基準時間
  const app_session_ttl = SESSION_COOKIE_MAXAGE / 1000;

  const app_cookie_exp_ts_sec = app_session_ttl;

  return {
    base_at: safeNow,
    line_at_exp_at,
    line_rt_exp_at,
    app_session_exp_at,
    app_session_ttl,
    app_cookie_exp_ts_sec,
    cookie_max_age: SESSION_COOKIE_MAXAGE,
  };
}

function sessionBoundaryCheck(cookie_exp_ts_ms, now = new Date()) {
  const safeNow = now instanceof Date ? now : new Date();
  // JWT 過期：確認是否仍處於可重簽的緩衝範圍
  if (isExpired) {
    // JWT重簽後的有效時間戳: 當前時間 + JWT 有效期 + 緩衝時間 60 sec
    let new_jwt_expired = safeNow.getTime() + SESSION_JWT_EXP_MS + 60000;

    return new_jwt_expired >= cookie_exp_ts_ms;
  }
}

module.exports = {
  sessionBoundaryCheck,
  createAuthTimeline,
};
