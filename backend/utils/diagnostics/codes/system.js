/** utils/diagnostics/codes/system.js
 *
 */

const SYSTEM = {
  // Cache 發生系統性故障或連線異常
  CACHE_ERROR: "SYSTEM:CACHE_ERROR",

  // TODO --- 略過下面 ---------------------

  // 系統中的未預期錯誤
  UNEXPECTED_ERROR: "SYSTEM:UNEXPECTED_ERROR",

  // 處理對外API時所發生的未預期內部錯誤
  UNEXPECTED_API_FAILURE: "SYSTEM:UNEXPECTED_API_FAILURE",

  // TRACE 事件日誌處理的通用配置
  COMMON_TRACE_LOG: "SYSTEM:COMMON_TRACE_LOG",

  ROUTE_NOT_FOUND: "SYSTEM:ROUTE_NOT_FOUND",
  REQUEST_BODY_PARSE_FAILED: "SYSTEM:REQUEST_BODY_PARSE_FAILED",
  GATEWAY_TIMEOUT: "SYSTEM:GATEWAY_TIMEOUT",
};

// ---- Export

module.exports = SYSTEM;
