/** utils/diagnostics/configs/line_oauth
 * @description
 * 錯誤碼架構規範：六位數分區制 (XX S YYY)
 *
 * 模塊區間 (XX)：用於劃分基礎設施領域或 HTTP 狀態映射 (第 1、2 位)。
 * - 10: LINE 授權服務領域 (LINE_AUTH / LINE_OAUTH)。
 * - 20: 應用程式認證與通用會話管理領域 (APP_AUTH)。
 * - 90: 通用系統級別 (SYSTEM) / 核心基礎設施 (Infrastructure)。
 * - 40: HTTP 狀態碼通用映射 (4xx 錯誤)。
 * - 50: HTTP 狀態碼通用映射 (5xx 錯誤)。
 *
 * 階段/子模塊 (S)：用於區分該領域內的核心業務流程階段 (第 3 位)。
 * - 0: 系統通用錯誤或未細分階段。
 * - 1: 核心登入/註冊流程 (ex: OAuth Code 交換、身份持久化、State 驗證)。
 * - 2: Session Token 相關處理與安全檢查 (ex: Token 解析、JTI 查詢、版本驗證)。
 * - 3: 憑證輪換/API連線失敗/身份會話處理
 *
 * 錯誤類型 (YYY)：用於區分階段內的微觀錯誤類別 (第 4、5、6 位)。
 * - 000 - 099: 通用/未知/程式碼層錯誤 (例如 900000)。
 * - 100 - 199: 外部服務交互 (API, DB, Cache) 失敗 (例如 900100)。
 * - 200 - 299: 狀態/版本/會話錯誤 (例如 103202)。
 * - 其他：通常使用 HTTP Status 碼的後兩位進行映射 (例如 404 -> 400004)。
 */

//* Constant
const { LINE_OAUTH } = require("../codes");

//* Exports
module.exports = {
  // LINE 授權碼交換 API 失敗 (外部 API 回傳非 2xx)
  [LINE_OAUTH.CODE_EXCH_API_FAILED]: {
    errorType: LINE_OAUTH.CODE_EXCH_API_FAILED,
    httpStatus: 502, // Bad Gateway: 外部授權伺服器回傳錯誤
    errno: 101101, // XX=10([LINE_AUTH]LINE授權服務), S=1([INGRESS/LOGIN]入口/登入註冊), YYY=101([EXTERNAL]外部交互 - 憑證交換接口響應異常)
    logLevel: "error", // 登入關鍵路徑失敗，需記錄以便追蹤 LINE 平台穩定性
    isSecurity: false,
    forceLogout: true,
    clientMessage: "無法從 LINE 取得驗證資訊，請重新登入。",
    logMessage: "LINE Token Exchange API 失敗：外部伺服器回傳業務錯誤。",
  },

  // TODO --- 略過下面 ---------------------

  // TODO ------LINE Authz Code 交換憑證階段------------- 以下都簡化為 CODE_EXCH_API_UNKNOWN_ERROR

  // LINE Authz Code 交換憑證階段，API 服務中斷 or 網路連線失敗
  [LINE_OAUTH.CODE_EXCH_API_UNAVAILABLE]: {
    errorType: LINE_OAUTH.CODE_EXCH_API_UNAVAILABLE,
    httpStatus: 503, // Service Unavailable
    errno: 101051, // XX=10(LINE_AUTH), S=1(核心登入流程), YYY=051(通用/系統層錯誤 - 服務連線失敗)
    logLevel: "error",
    isSecurity: false,
    forceLogout: false, // 外部服務暫時性中斷，不影響當前會話
    clientMessage: "LINE 認證服務連線中斷，請稍候再試。",
    logMessage:
      "LINE Authz Code 交換憑證 API 請求失敗，發生連線或超時錯誤(503)。",
  },

  // LINE Authz Code 交換憑證階段，超出請求頻率限制
  [LINE_OAUTH.CODE_EXCH_RATE_LIMIT]: {
    errorType: LINE_OAUTH.CODE_EXCH_RATE_LIMIT,
    httpStatus: 429, // Too Many Requests
    errno: 101042, // XX=10(LINE_AUTH), S=1(核心登入流程), YYY=042(通用/系統層錯誤 - 外部頻率限制)
    logLevel: "error", // 屬於系統運行壓力，應當記錄為 error
    isSecurity: false,
    forceLogout: false, // 頻率限制，非會話失效
    clientMessage: "登入請求量過大，請稍後幾秒後再試。",
    logMessage:
      "LINE Authz Code 交換憑證 API 請求失敗，已觸發 LINE 服務端頻率限制 (429)。",
  },

  // LINE Authz Code 交換憑證階段，發生授權碼無效(無效授權)
  [LINE_OAUTH.CODE_EXCH_INVALID_GRANT]: {
    errorType: LINE_OAUTH.CODE_EXCH_INVALID_GRANT,
    httpStatus: 400, // Bad Request: 請求參數錯誤
    errno: 101100, // XX=10(LINE_AUTH), S=1(核心登入流程), YYY=100(憑證/參數/格式錯誤 - 授權碼無效)
    logLevel: "warn",
    isSecurity: false,
    forceLogout: true, // Token 交換參數錯誤，強制登出
    clientMessage: "授權認證已過期，請重新執行 LINE 登入流程。",
    logMessage:
      "LINE Authz Code 交換憑證 API 請求失敗，可能是授權碼無效、過期(400)。",
  },
};
