/** utils/diagnostics/configs/system.js
 *
 */

//* Constant
const { SYSTEM } = require("../codes");

//* Exports
module.exports = {
  // Cache 發生系統性故障或連線異常
  [SYSTEM.CACHE_ERROR]: {
    errorType: SYSTEM.CACHE_ERROR,
    httpStatus: 500, // Internal Server Error: 核心基礎設施故障，無法執行快取指令
    errno: 900001, // XX=90([INFRA/SYS]系統核心基礎設施), S=0([GENERAL]通用階段), YYY=001([RUNTIME]系統異常 - 基礎設施連線或操作失敗)
    logLevel: "error", // 雖有 DB 回退機制，但快取失效會造成資料庫負擔劇增，需觸發告警
    isSecurity: false, // 屬於可用性範疇，非直接資安威脅
    forceLogout: false, // 容許系統回退至持久層處理，而非切斷用戶會話
    clientMessage: "伺服器資源忙碌中，請稍後再試。",
    logMessage:
      "核心基礎設施：快取服務發生非預期錯誤或連線中斷，已嘗試觸發回退機制。",
  },

  [SYSTEM.ROUTE_NOT_FOUND]: {
    errorType: SYSTEM.ROUTE_NOT_FOUND,
    httpStatus: 404,
    errno: 400004, // XX=40(HTTP 4xx), S=0(通用階段), YYY=004(HTTP 404 映射)
    logLevel: "info", // 404 不一定是錯誤，記錄資訊即可
    isSecurity: false,
    forceLogout: false, // 非會話錯誤，不強制登出
    clientMessage: "請求的資源不存在。",
    logMessage: "客戶端請求了無效的路由資源 (404)。",
  },
  // TODO --- 略過下面 ---------------------

  // --- 核心程式碼/未預期錯誤 (90xxxx) ---
  // SYSTEM 代表應用程式基礎設施失敗：這段程式碼捕獲的錯誤，其根源是應用程式本身的 HTTP 客戶端、網路堆疊或程式碼質量出了問題
  [SYSTEM.UNEXPECTED_ERROR]: {
    errorType: SYSTEM.UNEXPECTED_ERROR,
    httpStatus: 500, // 強制 500
    errno: 900000, // XX=90(核心系統), S=0(通用階段), YYY=000(通用未知錯誤)
    logLevel: "fatal", // 系統級別失敗，最高警報
    isSecurity: false, // 除非明確知道，否則不標記為資安
    forceLogout: false, // 非會話錯誤，不強制登出
    clientMessage: "服務器發生未預期的系統錯誤，請稍後再試。",
    logMessage: "非業務層錯誤或全局中間件捕獲的程式碼異常。",
  },

  // 應用程式本身的缺陷或運行環境的極端異常，它們不屬於任何單一業務邏輯，而是核心系統層面的故障。
  // - 1. 程式碼內部異常 (最可能)： 發生在 try 區塊內、但在 httpClient 攔截器之前或之中的嚴重程式碼錯誤，導致原始的 AxiosError 或標準化過程被繞過。
  // - 2. 系統級故障 (較少見)： 運行時環境或 Node.js 核心拋出的極端異常，與 I/O 相關但未被 Axios 捕獲（例如記憶體錯誤、底層 C++ 繫結錯誤）。
  [SYSTEM.UNEXPECTED_API_FAILURE]: {
    errorType: SYSTEM.UNEXPECTED_API_FAILURE,
    httpStatus: 500,
    errno: 900100, // XX=90(核心系統), S=0(通用階段), YYY=100(外部服務交互失敗 - LINE)
    logLevel: "fatal", // 內部系統或網路故障，必須追蹤
    isSecurity: false,
    forceLogout: false, // 非會話錯誤，不強制登出
    clientMessage: "登入服務發生系統內部連線錯誤，請稍後再試。",
    logMessage:
      "外部 API 呼叫期間捕獲到非預期的內部錯誤（非 ExternalAPIError）。",
  },

  [SYSTEM.COMMON_TRACE_LOG]: {
    errorType: SYSTEM.COMMON_TRACE_LOG,
    httpStatus: 202, // 202 請求以接受，但業務仍處理中，通常用於異步處理、排隊序列，這裡拿作為 Trace 的狀態碼
    errno: 900888, // XX=90(核心系統), S=0(通用階段), YYY=888(Trace 專用)
    logLevel: "info", // 默認
    isSecurity: false,
    forceLogout: false,
    clientMessage: "系統執行追蹤紀錄。", // 追蹤事件通常代表系統仍在運行，此 clientMessage 不實際影響響應，僅因為通用配置而存在
    logMessage: "由 Tracer 發射的標準化追蹤事件。",
  },

  [SYSTEM.REQUEST_BODY_PARSE_FAILED]: {
    errorType: SYSTEM.REQUEST_BODY_PARSE_FAILED,
    httpStatus: 400,
    errno: 400001, // XX=40(HTTP 4xx), S=0(通用階段), YYY=001(請求參數格式錯誤)
    logLevel: "warn",
    isSecurity: false,
    forceLogout: false, // 非會話錯誤，不強制登出
    clientMessage: "請求參數格式錯誤，請檢查您的輸入。",
    logMessage: "中間件捕獲到請求體 (JSON/Body) 解析失敗。",
  },
  [SYSTEM.GATEWAY_TIMEOUT]: {
    errorType: SYSTEM.GATEWAY_TIMEOUT,
    httpStatus: 504,
    errno: 500004, // XX=50(HTTP 5xx), S=0(通用階段), YYY=004(HTTP 504 映射)
    logLevel: "error",
    isSecurity: false,
    forceLogout: false, // 非會話錯誤，不強制登出
    clientMessage: "服務器連線超時，請稍後再試。",
    logMessage: "後端服務請求超時 (504)。",
  },

  // ... 其他通用的系統級別錯誤
};
