// config/COOKIE_POLICY.js

/**
 * Cookie 政策配置 (COOKIE_POLICY)
 * 此文件定義了作為客戶端身份憑證使用的 HTTP Cookie 的相關設定。
 */

//* Private
const _BASE_OPTIONS = {
  path: "/",
  secure: true, // 確保只能通過 HTTPS 傳輸
  sameSite: "Lax", // 增強 CSRF 保護
  httpOnly: true, // 不允許 JS 操作
};

//* Public
const APP = {
  SESSION: {
    JWT_EXP_MS: 1000 * 60 * 60 * 24, // msec，1 day
    COOKIE_NAME: "APP_SESSION_TOKEN",
    COOKIE_OPTIONS: {
      ..._BASE_OPTIONS,
      // Cookie maxAge 有效期，同時也代表著 AT-C JWT 的新鮮期
      // - 原生 NodeJS 設置 maxAge 的單位是 sec
      // - 但 Koa 為了配合 Date 等JS物件，則是採用 msec，並於最後自動 ÷ 1000
      maxAgeMS: 1000 * 60 * 60 * 24 * 7, // msec，7 day
    },
  },
};

//* Export
module.exports = {
  // TODO ---- 忽略下方
  APP,
};
