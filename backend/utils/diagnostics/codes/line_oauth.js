/** utils/diagnostics/codes/line_oauth.js
 *
 */

//* Exports
module.exports = {
  // LINE 授權碼交換 API 失敗 (外部 API 回傳非 2xx)
  CODE_EXCH_API_FAILED: "LINE_OAUTH:CODE_EXCH_API_FAILED",

  // TODO --- 略過下面 ---------------------

  // LINE Authz Code 交換憑證階段，發生未知的 API 錯誤
  CODE_EXCH_API_UNKNOWN_ERROR: "LINE_OAUTH:CODE_EXCH_API_FAILED",

  // ---- LINE AT 交換使用者資料 階段

  // * CONFIG 未設定 | LINE AT 交換使用者資料階段，API 服務中斷 or 網路連線失敗
  AT_EXCH_API_UNAVAILABLE: "LINE_OAUTH:AT_EXCH_API_UNAVAILABLE",

  // * CONFIG 未設定 | LINE AT 交換使用者資料階段，發生授權碼無效(無效授權)
  AT_EXCH_INVALID_GRANT: "LINE_OAUTH:AT_EXCH_INVALID_GRANT",

  // * CONFIG 未設定 | LINE AT 交換使用者資料階段，請求頻率過高
  AT_EXCH_RATE_LIMIT: "LINE_OAUTH:AT_EXCH_RATE_LIMIT",

  // * CONFIG 未設定 | LINE AT 交換使用者資料階段，發生未知的 API 錯誤
  AT_EXCH_API_UNKNOWN_ERROR: "LINE_OAUTH:AT_EXCH_API_UNKNOWN_ERROR",

  // TODO ------LINE Authz Code 交換憑證階段------------- 以下都簡化為 CODE_EXCH_API_UNKNOWN_ERROR

  // LINE Authz Code 交換憑證階段，API 服務中斷 or 網路連線失敗
  CODE_EXCH_API_UNAVAILABLE: "LINE_OAUTH:CODE_EXCH_API_UNAVAILABLE",

  // LINE Authz Code 交換憑證階段，請求頻率過高
  CODE_EXCH_RATE_LIMIT: "LINE_OAUTH:CODE_EXCH_RATE_LIMIT",

  // LINE Authz Code 交換憑證階段，發生授權碼無效(無效授權)
  CODE_EXCH_INVALID_GRANT: "LINE_OAUTH:CODE_EXCH_INVALID_GRANT",
};
