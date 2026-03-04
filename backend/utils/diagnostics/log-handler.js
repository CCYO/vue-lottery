/**  utils/diagnostics/log-handler.js
 *
 */

const { getStandardError } = require("./error-transformer");
const logger = require("../logger");
const { AboutMeta, AboutLog } = require("./helper");
const { SystemError } = require("./classes");

// PUBLIC

/**
 * 異常終斷流的日誌記錄
 * 結構化日誌記錄監聽器 (Koa App 'error' 事件處理)
 * 專門用於捕獲 Koa 發出的 'error' 事件，進行結構化日誌輸出。
 *
 * @param {SystemError} err - 傳入的錯誤實例，可能是 SystemError 或原生 Error。
 * @param {object} ctx - Koa Context 物件。
 */
function logErrorHandler(err, ctx) {
  let dynamicIdentity = {};
  const isSystemError = err instanceof SystemError;

  // 當錯誤是異常逃逸來到此處
  if (!isSystemError) {
    dynamicIdentity = AboutMeta.padIdentityForStandardErr(err);
  }

  const { finalError, diag_mode } = getStandardError(err, dynamicIdentity, {
    forceOverride: !isSystemError,
  });

  const log_level = finalError.logLevel;
  // ctx.state._.requestId 源自 middleware/responseErrorHandler
  const request_id = ctx.state._.requestId || "N/A";
  const shortId = request_id.substring(0, 8); // 取前 8 碼，既簡略且達辨識度
  // 示警標籤
  const event_category = finalError.isSecurity ? "SECURITY_ERROR" : "APP_ERROR";
  // [等級:分類:妥善掌握錯誤/逃逸攔截][REQ-ID] --> [WARN:APP:HANDLED][REQ-7D2A91B3]
  const headerTag = `[${log_level.toUpperCase()}:${event_category}:${diag_mode}][REQ-${shortId}]`;
  // [等級:分類:妥善掌握錯誤/逃逸攔截][REQ-ID] internalDesc ↓↓
  // [WARN:APP:ESCAPED][REQ-7D2A91B3] [Errno:20401] 庫存數量不足 @ VALIDATE_STOCK (Order.Service) | Origin: [ServiceLayerProcessError:ERR_STOCK_LOW] SKU:A102 庫存僅剩 2 件
  const full_message = `${headerTag} ${finalError.internalDesc}`;

  // 原始的證據物件
  const observer = finalError.getLogDetails();
  // 優化後的證據物件(修剪、脫敏與安全化處理)
  const prunedObserver = AboutLog.pruneForLog(observer);

  // 面向分析系統(機器)的結構化數據
  const logData = {
    // [Http] 請求現場快照
    http_ip: ctx.ip,
    http_url: ctx.url,
    http_path: ctx.path,
    http_method: ctx.method,

    //*[導航區] 機器檢索的核心
    timestamp: new Date().toISOString(),
    // 第一維度：String | 區分日誌性質
    diag_type: "ERROR",
    // 資安指標: Boolean | 資安示警
    is_security: finalError.isSecurity,
    // 示警標籤: String | "SECURITY_ERROR" / "APP_ERROR"
    event_category,
    // 處理模式: String | 路徑標記 (妥善掌握 HANDLED / 全局攔截 ESCAPED)
    diag_mode,
    // 狀態指標: Number | 對齊 HTTP 語義 (例如 500, 403)
    // 可能因為 getStandardError 導致與 ARGS1:err 原值不同，
    // 原始 httpStatus 可在 logData.observer.directive.httpStatus 看到
    http_status: finalError.httpStatus,
    // 警示等級: String | 決定日誌權重
    // 可能因為 getStandardError 導致與 ARGS1:err 原值不同，
    // 原始 logLevel 可在 logData.observer.directive.logLevel 看到
    log_level,
    // 鏈路追蹤: String | 串聯同一次請求
    request_id,
    // 用戶定位: String | 受影響者身分
    user_id: ctx.state?._?.user?.id || finalError.context?.user_id || "N/A", // 用戶資訊

    //*[證據區] 開發者排錯的核心
    // 保底資訊: String | 面向開發者、可讀性高的易讀資訊
    full_message,
    // stack 觸發點: String | 面向日誌分析機器，發送日誌的那一行堆棧(通常為 getStandardError 調用點)
    diag_site: finalError?.stack?.split("\n")[1]?.trim() || null,
    // stack 因果鏈(格式化)： String | 經過截斷與格式化的 Stack 鏈路
    diag_full_stack_snippet: AboutLog.snippetStackChain(finalError),
    // 證據快照(格式化): String | 修整過的證據物件(JSON)
    raw_observer: JSON.stringify(prunedObserver),
    // 證據快照(扁平化): String | 面向日誌機器，作為索引標籤
    // 扁平化會移除 _desc 後綴欄位、並額外標示 code_health 說明「代碼健康度」
    ...AboutLog.flattenToIndexedLabels(prunedObserver),

    //*[根因區]快速掃視異常源，面向日誌系統與開發者觀察的優化
    // diag_root_name: String | 異常源名稱,
    // diag_root_message: String | 錯誤描述
    // diag_root_stack_snippet: String | 堆棧片段
    // ...AboutLog.getRootCouseSnapshot(finalError),
  };

  //*dev 提供完整資訊
  if (process.env.NODE_ENV === "dev") {
    // 證據快照: Object | 原始的證據物件
    // logData.observer = observer;
    console.log(
      "-xxxxxxxxxxxxxxxxxxxxxxxxxxxxx----------------------",
      log_level,
    );
    console.log(`\n observer: ------------------------\n`, observer, "\n");
    // 證據快照: Object | 修剪、脫敏與安全化處理過的證據物件
    // logData.pruned_observer = prunedObserver;
    console.log(
      `\n pruned_observer: ------------------------\n`,
      prunedObserver,
      "\n",
    );
    // stack 因果鏈： String | Stack 完整鏈路(snippetStackChain內部自行判斷 env 不作截斷)
    // logData.diag_full_stack = AboutLog.snippetStackChain(ob);
    console.log(
      `\n diag_full_stack: ------------------------\n`,
      AboutLog.snippetStackChain(finalError),
      "\n",
    );
  }

  // 根據級別動態決定日誌方法 (logger.info, logger.warn)
  const logMethod =
    logger[log_level] && typeof logger[log_level] === "function"
      ? log_level
      : "error";

  // 打印結構化日誌
  logger[logMethod](logData, full_message);
}

/**
 * 診斷追蹤流的日誌記錄
 * 系統日誌處理器：Trace 事件出口
 * 負責將 Tracer 產出的原始 Payload 轉換為對稱式 JSON 並輸出至持久化日誌 (winston/pino)
 *
 * @param {object} payload - 由 Tracer 產生的標準化物件。
 * @param {object} ctx - Koa 上下文物件，用於獲取 requestId 與 HTTP 資訊。
 */
function logTraceHandler(payload, ctx) {
  const {
    ob,
    // `[Errno:${ob.errno}] ${desc} @ ${ob.identity.flow_stage}(${ob.identity.component_name}) | Src: ${srcDisplay}`;
    // ex: [Errno:123456]由 Tracer 發射的標準化追蹤事件。 @ ${flow_stage}(component_name) | Src: [ServiceLayerProcessError: ${eventType}] [Placeholder]Trace Source Snapshot > XXXXXX
    trace_desc,
    diag_mode, // 單/跨層標記
    user_id,
  } = payload;

  // ctx.state._.requestId 源自 middleware/responseErrorHandler
  const request_id = ctx?.state._.requestId || "N/A";
  const shortId = request_id.substring(0, 8); // 取前 8 碼，既簡略且達辨識度

  // 示警標籤
  const event_category = ob.isSecurity ? "SECURITY_TRACE" : "APP_TRACE";
  const log_level = ob.logLevel;
  // [等級:分類:單/跨層][REQ-ID]
  // ex: [WARN:APP_TRACE:MONO][REQ-7D2A91B3]
  const headerTag = `[${log_level.toUpperCase()}:${event_category}:${diag_mode}][REQ-${shortId}]`;
  // [等級:分類:單/跨層][REQ-ID] trace_desc ↓↓
  // [WARN:APP_TRACE:MONO][REQ-7D2A91B3] [Errno:123456]由 Tracer 發射的標準化追蹤事件。 @ ${flow_stage}(component_name) | Src: [ServiceLayerProcessError: ${eventType}] [Placeholder]Trace Source Snapshot > XXXXXX
  const full_message = `${headerTag} ${trace_desc}`;

  // 原始的證據物件
  const observer = ob.getLogDetails();
  // 優化後的證據物件(修剪、脫敏與安全化處理)
  const prunedObserver = AboutLog.pruneForLog(observer);

  // 面向分析系統(機器)的結構化數據
  const logData = {
    // 第一維度：String | 區分日誌性質
    diag_type: "TRACE",

    // [Http] 請求現場快照
    http_ip: ctx?.ip || "INTERNAL",
    http_url: ctx?.url || "SYSTEM_TASK",
    http_path: ctx?.path || "SYSTEM_TASK",
    http_method: ctx?.method || "N/A",

    //*[導航區] 機器檢索的核心
    timestamp: new Date().toISOString(),

    // 資安指標: Boolean | 資安示警
    is_security: ob.isSecurity,
    // 示警標籤: String | 審計 "SECURITY_TRACE" / 記錄 "APP_TRACE"
    event_category,
    // 處理模式: String | 路徑標記(單層 MONO / 跨層CROSS)
    diag_mode,
    // 狀態指標: Number | 對齊 HTTP 語意
    http_status: ob.httpStatus || 202, // 202 請求已接受，但業務仍處理中，通常用於異步處理、排隊序列，這裡拿作為 Trace 的狀態碼
    // 警示等級: String | 決定日誌權重
    log_level,
    // 鏈路追蹤: String | 串聯同一次請求
    request_id,
    // 用戶定位: String | 受影響者身分
    user_id,

    //*[證據區] 開發者排錯的核心
    // 保底資訊: String | 面向開發者、可讀性高的易讀資訊
    full_message,
    // stack 觸發點: String | 面向日誌分析機器，發送日誌的那一行堆棧 (Stack Frame)
    diag_site: ob?.stack?.split("\n")[1]?.trim() || null,
    // stack 因果鏈(格式化)： String | 經過截斷與格式化的 Stack 鏈路
    diag_full_stack_snippet: AboutLog.snippetStackChain(ob),
    // 證據快照(格式化): String | 修整過的證據物件(JSON)
    raw_observer: JSON.stringify(prunedObserver),
    // 證據快照(扁平化): String | 面向日誌機器，作為索引標籤
    // 扁平化會移除 _desc 後綴欄位、並額外標示 code_health 說明「代碼健康度」
    ...AboutLog.flattenToIndexedLabels(prunedObserver),

    //*[根因區]快速掃視異常源，面向日誌系統與開發者觀察的優化
    // diag_root_name: String | 異常源名稱,
    // diag_root_message: String | 錯誤描述
    // diag_root_stack_snippet: String | 堆棧片段
    // ...AboutLog.getRootCouseSnapshot(ob),
  };

  //*dev 提供完整資訊
  if (process.env.NODE_ENV === "dev") {
    console.log(
      "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
    );
    // 證據快照: Object | 原始的證據物件
    // logData.observer = observer;
    console.log(`\n observer: ------------------------\n`, observer, "\n");
    // 證據快照: Object | 修剪、脫敏與安全化處理過的證據物件
    // logData.pruned_observer = prunedObserver;
    console.log(
      `\n pruned_observer: ------------------------\n`,
      prunedObserver,
      "\n",
    );
    // stack 因果鏈： String | Stack 完整鏈路(snippetStackChain內部自行判斷 env 不作截斷)
    // logData.diag_full_stack = AboutLog.snippetStackChain(ob);
    console.log(
      `\n diag_full_stack: ------------------------\n`,
      AboutLog.snippetStackChain(ob),
      "\n",
    );
    console.log(
      "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
    );
  }

  // 根據級別動態決定日誌方法 (logger.info, logger.warn)
  const logMethod =
    logger[log_level] && typeof logger[log_level] === "function"
      ? log_level
      : "info";
  // 打印結構化日誌
  logger[logMethod](logData, full_message);
}

// EXPORT
module.exports = { logErrorHandler, logTraceHandler };
