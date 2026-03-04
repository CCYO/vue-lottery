/** utils/diagnostics/codes/line_auth.js
 *
 */

//* Exports
module.exports = {
  // LINE 授權服務器在回調 URL 中，返回失敗訊息（例如：用戶拒絕授權）。
  // 屬於應用程式對「初始授權結果」的業務判斷，故歸類為 LINE_AUTH。
  AUTH_CALLBACK_REJECTED: "LINE_AUTH:AUTH_CALLBACK_REJECTED",

  // LINE 授權回調 URL 中，缺失用來防範 CRSF 的 STATE 參數。
  // 這是應用程式「內建安全機制」的檢查失敗，與外部 API 通訊無關，故歸類為 LINE_AUTH。
  STATE_MISSING: "LINE_AUTH:STATE_MISSING",

  // LINE OAuth 授權回調協議錯誤，缺失關鍵授權碼 CODE
  CODE_MISSING: "LINE_AUTH:CODE_MISSING",

  // Cache 讀取不到 State (屬於內部診斷，隨後會降級查詢 DB)
  CACHE_OAUTH_STATE_MISSING: "LINE_AUTH.CACHE_OAUTH_STATE_MISSING",

  // LINE OAuth 授權回調時，DB 中找不到對應的 State 紀錄 (疑似偽造或過期被清理)
  DB_OAUTH_STATE_MISSING: "LINE_AUTH:DB_OAUTH_STATE_MISSING",

  // LINE OAuth 授權回調時，資料庫中查到 State 紀錄但已過期 (TTL 超時)
  DB_OAUTH_STATE_EXPIRED: "LINE_AUTH.DB_OAUTH_STATE_EXPIRED",

  // LINE 持久化操作缺失唯一識別碼 (id 與 sub 皆為空)
  MISSING_LINE_UPSERT_UNIQUE_KEY: "LINE_AUTH:MISSING_LINE_UPSERT_UNIQUE_KEY",

  // 併發衝突補償機制失效 (在 UniqueConstraint 衝突後重新 FindOne 仍拿不到數據)
  UPSERT_COMPENSATION_FAILED: "LINE_AUTH:UPSERT_COMPENSATION_FAILED",

  // LINE 帳號實體同步至資料庫失敗
  LINE_PROFILE_SYNC_FAILED: "LINE_AUTH:LINE_PROFILE_SYNC_FAILED",

  // LINE 憑證已存在於系統，但查無與 User 表的關聯紀錄
  IDENTITY_LINK_MISSING: "LINE_AUTH:IDENTITY_LINK_MISSING",

  // LINE 憑證持久化事務中發生非預期的系統級異常
  AUTH_PERSIST_TXN_UNKNOWN_ERROR: "LINE_AUTH:AUTH_PERSIST_TXN_UNKNOWN_ERROR",

  // TODO --- 略過下面 ---------------------

  // ! [擴充用] ------ 以下是 Line RT / AT 刷新機制 -----------
  // ---- 階段：驗證 AT 時的錯誤

  // * 因應已調整為 APP Session Token 機制
  // Access Token 格式/簽名錯誤
  // AT_INVALID_SIGNATURE: "LINE_AUTH:AT_INVALID_SIGNATURE",

  // Access Token 有效，但 Session 丟失(最高安全風險)
  // AT_SESSION_MISSING_SECURITY: "LINE_AUTH:AT_SESSION_MISSING_SECURITY",

  // Access Token 有效，且版本不匹配 (高風險)
  // AT_VERSION_MISMATCH_SECURITY: "LINE_AUTH:AT_VERSION_MISMATCH_SECURITY",

  // ---- 階段：驗證 RT 時的錯誤

  // Refresh Token 格式/簽名錯誤(包含過期)
  // RT_INVALID_SIGNATURE: "LINE_AUTH:RT_INVALID_SIGNATURE",

  // // Refresh Token 有效，但 Session 丟失 (意味著後端主動清除了 Session，RT失效)
  // RT_SESSION_MISSING_SECURITY: "LINE_AUTH:RT_SESSION_MISSING",

  // // Refresh Token 有效，但版本不匹配
  // RT_VERSION_MISMATCH_SECURITY: "LINE_AUTH:RT_VERSION_MISMATCH",

  // // 超過官方最大有效期
  // RT_EXPIRED_REAUTH: "RT_EXPIRED_REAUTH",

  // 針對 Session/緩存刪除失敗的業務錯誤 ID
  // SESSION_CACHE_DELETE_FAILURE: "LINE_AUTH:SESSION_CACHE_DELETE_FAILURE",

  // 這類錯誤是應用程式本身的缺陷或運行環境的極端異常，它們不屬於任何單一業務邏輯（$\text{AuthZ}$ 或 $\text{RT}$），而是核心系統層面的故障。
  UNEXPECTED_FAILURE: "LINE_AUTH:UNEXPECTED_FAILURE",

  // 未攜帶/存在 AT 與 RT
  NO_TOKEN: "LINE_AUTH:NO_TOKEN",

  //
  PROFILE_NOT_FOUND: "LINE_AUTH:PROFILE_NOT_FOUND",
  PROFILE_RT_MISSING: "LINE_AUTH:PROFILE_RT_MISSING",

  // 以下是相對 API_UNAVAILABLE
  RT_API_UNAVAILABLE: "LINE_AUTH:RT_API_UNAVAILABLE",
  RT_CREDENTIAL_INVALID: "LINE_AUTH:RT_CREDENTIAL_INVALID",
  RT_API_UNKNOWN_ERROR: "LINE_AUTH:RT_API_UNKNOWN_ERROR",
  //
};
