// utils/diagnostics/classes/error.js

/* Congif ---- */

const { ERR_REGISTRY } = require("../configs");

/* _Modules ---- */

const ERR_CODES = require("../codes");
const { AboutMeta, AboutLog } = require("../helper");

/* NPM ---- */

/* CONSTANT ---- */
const UNEXPECTED_SERVER_ERROR_CONFIG =
  ERR_REGISTRY[ERR_CODES.SYSTEM.UNEXPECTED_ERROR];

/* Private ---- */

// 錯誤基類定義
class _CauseBaseError extends Error {
  /**
   * @param {string} message
   * @param {object} options 包含 name 與原生 cause
   */
  constructor(message, options = {}) {
    const { name = "_CauseBaseError", cause = null } = options;

    let finalCause = cause;

    let evidenceData = null;
    let evidenceTag = null;
    let evidenceDesc = null;

    let hasEvidence = false;

    // 證據保全機制：若 cause 不是 Error，則封裝佔位錯誤並轉存數據
    if (cause && !(cause instanceof Error)) {
      hasEvidence = true;

      evidenceData = cause; // 保留原始數據
      evidenceTag = `${AboutMeta.MTAG.DEBUG}:CONTRACT_VIOLATION`;
      evidenceDesc = `The original cause is a ${typeof cause}, not an Error instance. Original cause moved to raw_evidence.`;

      finalCause = new Error(`[${evidenceTag}] Non-Error cause detected.`);
    }

    // 調用原生構造，自動處理 this.cause (Node 16.9+)
    super(message, { cause: finalCause });

    this.name = name;

    // 辨識基類繼承
    this.formCauseBaseError = true;

    // 提供最底限的屬性保障，避免 getLogDetails 解構失敗
    this.identity = {};
    this.context = {};
    this.directive = {}; // directive 作為受控錯誤的資訊通道

    // 通用指令穿透 (繼承 cause 的指令)
    if (finalCause?.formCauseBaseError) {
      this.applyDirectives(finalCause.directive);
      /**
       * 【安全性收斂原則】
       * 雖然指令會向上穿透，但 isSecurity 具有「高敏感隔離」特性。
       * 基類僅允許『明確為 true』的資安標記繼續向上遞傳；
       * 若下游未標記或標記為 false，則上層實例不應誤染資安身分，以維持診斷邊界清晰。
       */
      if (finalCause.directive?.isSecurity !== true) {
        delete this.directive.isSecurity;
      }
    }

    if (hasEvidence) {
      this.context = {
        ...this.context,
        raw_evidence: evidenceData,
        raw_evidence_tag: evidenceTag,
        raw_evidence_desc: evidenceDesc,
      };
    }

    // 修正堆棧追蹤 (Node.js V8 引擎優化)
    // - 參數 this.constructor： 告訴 V8 引擎，在生成堆棧時，
    // - - 從 this.constructor（即 _CauseBaseError 或其子類如 ExternalAPIError）開始往上算，
    // - - 跳過（排除）呼叫此方法的程式碼本身。讓堆棧追蹤更乾淨、更貼近實際的業務錯誤發生點。
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
  }

  /**
   * 診斷數據提取協議：遞歸封裝
   */
  getLogDetails() {
    const snapshot = {
      name: this.name,
      message: this.message,
      code: this.code || this.eventType || null,
      identity: this.identity ? { ...this.identity } : {},
      context: this.context ? { ...this.context } : {},
      directive: this.directive ? { ...this.directive } : {},
    };

    const EVIDENCE_KEYS = [
      "raw_evidence",
      "raw_evidence_tag",
      "raw_evidence_desc",
    ];
    // 確保 context 存在且為物件
    const ctx = snapshot.context || {};
    const missingKeys = EVIDENCE_KEYS.filter(
      (key) => !Object.prototype.hasOwnProperty.call(ctx, key),
    );
    if (missingKeys.length) {
      const msg = `[${
        AboutMeta.MTAG.DEBUG
      }:CONTRACT_VIOLATION] missing ${missingKeys.join(",")}`;
      ctx.raw_evidence_desc = ctx.raw_evidence_desc
        ? `** ${msg} **, ${ctx.raw_evidence_desc};`
        : msg;
    }

    if (this.cause) {
      if (typeof this.cause.getLogDetails === "function") {
        // [受控錯誤] 遞歸獲取結構化資訊
        snapshot.source = this.cause.getLogDetails();
      } else if (this.cause instanceof Error) {
        // [原生錯誤] 提取基礎除錯資訊
        snapshot.source = {
          name: this.cause.name,
          message: this.cause.message,
          type: typeof this.cause,
          constructor: this.cause.constructor.name || "Unknown",
          // 僅保留靜態特徵，若要查看 stack 則由 log-handler 處理
        };
      }
      // 如果 cause 是純物件，通常已在建構時被併入 context，此處不重複處理
    }
    return snapshot;
  }

  /**
   * 應用受控指令 (Apply Directives)
   * 將 metaDirective 中的有效指令同步至錯誤實例，並觸發對應的 Setter 行為。
   */
  applyDirectives(metaDirective = {}) {
    // 定義允許透過通道傳遞並影響行為的屬性

    AboutMeta.DIRECTIVE_KEYS.forEach((key) => {
      const val = metaDirective[key];
      if (val == null) return; // 僅處理有明確賦值的指令 (排除 undefined/null)

      // 同步至數據通道 (供日誌記錄)
      this.directive[key] = val;

      // 若目標實例存在對應的 Setter 或屬性，則觸發聯動行為
      // 透過 'key in this' 確保只在屬性存在時賦值，避免污染
      if (key in target) {
        this[key] = val;
      }
    });
  }
}

/* Public ---- */

/**
 * 服務層級流程錯誤 (Service Layer Process Error)。
 * 專用於業務邏輯層（Service Layer），封裝業務規則違反、數據不一致或預期內的流程中斷。
 *
 * 1. 提供明確的 code 供上層轉換為對應的 SystemError。
 * 2. 強制綁定 identity，確保在 Trace 日誌中具備精確的事故現場定位。
 * 3. 透過繼承機制，將因果鏈 (Cause Chain) 數據結構化，無需手動處理底層細節。
 */
class ServiceLayerProcessError extends _CauseBaseError {
  /**
   * @param {string} message - 描述業務錯誤的具體文字訊息。
   * @param {string} [code] - 業務錯誤代碼 (ERR_CODES)，用於後續映射系統配置與客戶端響應。
   * @param {object} rawMetadata - 包含定位三要素 (provider, flow_stage, component_name) 與其餘業務補充證據。
   * @param {object} options - { cause, skipFn } <-- 補充說明
   * @param {Error} [cause=null] - 導致此流程失敗的底層原始錯誤 (原生 Error 或受控 Error)。
   */
  constructor(message, code, rawMetadata = {}, options = {}) {
    const { cause = null, skipFn = null } = options;

    // 自動處理原生 cause 與 this.name 設置
    super(message, { name: "ServiceLayerProcessError", cause });

    this.code = code || UNEXPECTED_SERVER_ERROR_CONFIG.errorType;

    const {
      identity,
      context,
      directive: metaDirective,
    } = AboutMeta.filterMeta(rawMetadata);

    // flow_stage 降級處理：若未提供，則標記為內部邏輯，不強制要求開發者思考流程名
    if (!identity.flow_stage) {
      identity.flow_stage = "INTERNAL_LOGIC";
    }

    // 對缺失的 identity  欄位進行填充，以便可在日誌觀察到「負面表述」
    this.identity = AboutMeta.padIdentity(identity);
    this.context = { ...this.context, ...context };

    /**
     * 【指令顯式覆寫】
     * 若調用端透過 rawMetadata 傳入 Directive 指令（如 isSecurity），
     * 此處將蓋過基類從 cause 繼承而來的預設行為，實現對特定業務場景的精確行為控制。
     */
    this.applyDirectives(metaDirective); //! 是否可以作為 _causeBaseError 不寫 if ('_isSecurity' in this) this._isSecurity = false; 的合理原因

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, skipFn || this.constructor);
    }
  }

  /**
   * 診斷協議說明：
   * 本類別直接繼承 _CauseBaseError 的 getLogDetails 方法。
   * 當此錯誤被記錄時，系統會自動遞歸提取：
   * 1. 當前層級：code、identity (定位資訊) 與 context (業務證據)。
   * 2. 底層鏈路：若存在 cause，將以 source 為標籤封裝其結構化快照
   * 實現「證據向下扎根，資訊無損回溯」的全路徑診斷。
   */
}

/**
 * SystemError 作為「規格化容器」，將各類原始異常轉換為系統可控的標準化格式。
 *
 * 1. 根據 cause.code 映射至 ERR_REGISTRY 取得對應行為策略。
 * 2. 繼承 _CauseBaseError 的 getLogDetails 協議，實現無損因果鏈。
 * 3. 封裝客戶端響應所需的 metadata (httpStatus, clientMessage)。
 */
class SystemError extends _CauseBaseError {
  _isSecurity = false;
  _logLevel = "info";
  _httpStatus = 500;
  _forceLogout = false;

  /**
   * SystemError 構造函數：
   * 根據 cause 的類型自動映射錯誤配置 (config)。
   *
   * @param {Error|any} cause - 原始錯誤物件。
   * @param {object} rawMetadata - 包含 Identity 身分資訊 (provider, flow_stage, component_name) 與 context 證據資訊。
   * @param {object} options - 選項物件
   * @param {Function} [options.skipFn] - 堆疊截斷起點
   * @param {object} [options.manualConfig] - 強制指定配置
   */
  constructor(cause, rawMetadata = {}, options = {}) {
    const { skipFn = null, manualConfig = null } = options;

    // CONFIG 權重: MANUAL > CODE > DEF
    const isCauseBase = cause?.formCauseBaseError;

    const config =
      manualConfig ||
      (isCauseBase ? ERR_REGISTRY[cause.code] : UNEXPECTED_SERVER_ERROR_CONFIG);

    if (!cause) {
      cause = new ServiceLayerProcessError(
        "SystemError initialized without cause",
        config.code,
      );
    }
    // 建構 this
    super(config.logMessage, { name: "SystemError", cause });

    // 保留初始定義
    Object.defineProperty(this, "_config", {
      value: config,
      enumerable: false, // 不可枚舉
      writable: false, // 防止後續被修改
      configurable: true,
    });

    //* 行為控制指令
    // 順序: isSecurity > logLevel
    this.isSecurity = config.isSecurity ?? this._isSecurity; // 觸發 Setter 聯動
    this.logLevel = config.logLevel || this._logLevel;
    // 順序: httpStatus > forceLogout
    this.httpStatus = config.httpStatus || this._httpStatus;
    this.forceLogout = config.forceLogout || this._forceLogout;

    //* 核心診斷標籤
    this.errno = config.errno; // 系統內部代碼[數字]
    this.errorType = config.errorType; // 系統內部代碼[常數]
    // 客戶端交互: 在全局錯誤處理中間件會被取作 ErrModel 的屬性
    this.clientMessage = config.clientMessage;

    // 分類定位資訊(identity)與業務證據(context)
    const {
      identity,
      context,
      directive: metaDirective,
    } = AboutMeta.filterMeta(rawMetadata);

    // 對缺失的 identity  欄位進行填充，以便可在日誌觀察到「負面表述」
    this.identity = AboutMeta.padIdentity(identity);
    this.context = context;

    /**
     * 【聯動校準】套用顯式指令
     * 透過 applyDirectives 蓋過預設配置。若 metaDirective 包含 isSecurity，
     * 將自動觸發 Setter 並重新校準 logLevel 與其他行為指標。
     */
    this.applyDirectives(metaDirective);

    // 轉換軌跡描述: 生成 this.internalDesc
    this._initInternalDesc(cause);

    // 修正堆棧追蹤
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, skipFn || this.constructor);
    }
  }

  set isSecurity(val) {
    if (val == null) return;

    const nextVal = !!val;
    if (this._isSecurity === nextVal) return;

    this._isSecurity = nextVal;
    // 重新校準 logLevel 以符合保底機制
    this.logLevel = this._logLevel;
  }

  get isSecurity() {
    return this._isSecurity;
  }

  set logLevel(val) {
    this._logLevel = AboutLog.resolveFinalLogLevel([val], this._isSecurity);
  }

  get logLevel() {
    return this._logLevel;
  }

  set forceLogout(val) {
    this._forceLogout = !!val;
    if (this._forceLogout && this._httpStatus !== 401) {
      this._httpStatus = 401;
    }
  }

  get forceLogout() {
    return this._forceLogout;
  }

  get httpStatus() {
    return this._httpStatus;
  }

  set httpStatus(val) {
    this._httpStatus = val;
    if (val === 401 && !this.forceLogout) {
      this._forceLogout = true;
    }
  }

  _initInternalDesc(cause) {
    // 轉換軌跡記錄：描述此 SystemError 是從哪個組件的哪個錯誤轉換而來
    // 簡要描述
    const causeCodeStr = cause.code ? `:${cause.code}` : "";
    const causeDisplay = `[${cause.name}${causeCodeStr}] ${cause.message}`;

    // [編碼] 描述 @ 階段 (組件) | Origin: [原始名稱:原始代碼] 原始描述
    // [Errno:20401] 庫存數量不足 @ VALIDATE_STOCK (Order.Service) | Origin: [ServiceLayerProcessError:ERR_STOCK_LOW] SKU:A102 庫存僅剩 2 件
    this.internalDesc = `[Errno:${this.errno}] ${this.message} @ ${this.identity.flow_stage} (${this.identity.component_name}) | Origin: ${causeDisplay}`;
  }
  /**
   * 內部的等級決定邏輯：確保資安標記不會導致更嚴重的等級被降級
   */

  getLogDetails() {
    const snapshot = super.getLogDetails();
    // snapshot.code = this.eventType // _CauseBaseError 已定義
    // snapshot.directive = this.directive; // _CauseBaseError 已定義
    snapshot.errno = this.errno;
    snapshot.internal_desc = this.internalDesc;
    snapshot.log_level = this.logLevel;
    snapshot.http_status = this.httpStatus;
    // 保留原配置紀錄，已便對比資訊(只取可能被覆蓋的資訊)
    const { httpStatus, logLevel, isSecurity, forceLogout } = this._config;
    snapshot._config = { httpStatus, logLevel, isSecurity, forceLogout };
    return snapshot;
  }

  /**
   * 診斷協議說明：
   * 本類別完全依賴 _CauseBaseError.getLogDetails()。
   * 輸出的 snapshot 會包含：
   * - name: "SystemError"
   * - message: 來自 config.logMessage (super 設置)
   * - code: 映射自 config.errorType (透過基類 getter 邏輯)
   * - identity: 從 rawMetadata 分類出的定位資訊
   * - context: 包含 internal_message (轉換軌跡) 與其他業務證據
   * - source: 遞歸提取底層原因 (ServiceLayerProcessError 或原生 Error)
   */
}

class ExternalAPIError extends _CauseBaseError {
  /**
   * @param {string} message - 語義化錯誤描述
   * @param {Error} cause - 原始 AxiosError
   * @param {object} ioDetails - { status, internalCode }
   */

  constructor(message, cause, { status, internalCode }) {
    // 判斷 cause 的健康度
    const isErrorIns = cause instanceof Error;
    const isAxiosError = !!(isErrorIns && cause.isAxiosError); // cause.isAxiosError 是正式 axiosError 的實例屬性
    const hasCause = !!cause;

    let finalCause = cause;

    // cause 遺失，以佔位錯誤取代，保全 trace 鏈路
    if (!hasCause) {
      finalCause = new Error(
        `[${AboutMeta.MTAG.DEBUG}:CONTRACT_VIOLATION] Missing cause instance in ExternalAPIError constructor.`,
      );
    }

    super(message, { name: "ExternalAPIError", cause: finalCause });

    // ExternalAPIError.identity 使用固定的預設配置
    this.identity = {
      provider: "EXTERNAL_SERVICE", // 標記來自外部服務
      flow_stage: "API_COMMUNICATION", // 標記發生在通訊階段
      component_name: "HttpClient", // 標記組件為 HTTP 客戶端
    };

    this.http_status = status;
    this.internalCode = internalCode;

    // 遺失 cause
    if (!hasCause) {
      this.context.raw_evidence = "N/A: MISSING_CAUSE_INSTANCE";
      this.context.raw_evidence_tag = `${AboutMeta.MTAG.DEBUG}:CONTRACT_VIOLATION`;
      this.context.raw_evidence_desc =
        "Contract Mismatch: Expected AxiosError but without cause; injected placeholder to preserve trace.";
    }
    // cause 不是 AxiosError
    else if (!isAxiosError) {
      this.context.raw_evidence_tag = `${AboutMeta.MTAG.DEBUG}:CONTRACT_VIOLATION`;

      // cause 是基於 _CauseBaseError
      if (cause instanceof _CauseBaseError) {
        this.context.raw_evidence = cause.getLogDetails(); // 直接使用 getLogDetail 作為勘誤資訊
        this.context.raw_evidence_desc = `Contract Mismatch: Expected AxiosError but received ${cause.constructor.name}. used its getLogDetails for raw_evidence.`;
      }
      // cause 是 ErrorIns
      else if (isErrorIns) {
        this.context.raw_evidence = {
          name: cause.name,
          message: cause.message,
          code: cause.code || "N/A", // 擷取 Node.js 原生錯誤代碼 (如 ETIMEDOUT)
          type: typeof cause,
          constructor: cause.constructor.name || "Unknown",
        };
        this.context.raw_evidence_desc = `Contract Mismatch: Expected AxiosError but received native ${cause.constructor.name}. Captured static properties.`;
      }
      // cause 非錯誤實例
      else {
        this.context.raw_evidence = cause;
        this.context.raw_evidence_desc = `Contract Mismatch: Expected AxiosError but received non-Error type: ${typeof cause}. Raw data moved to raw_evidence.`;
      }
    }
    // 標準 AxiosError
    else {
      this.context.raw_evidence_tag = "EXTERNAL_BOUNDARY_ANOMALY";

      // 擷取請求配置
      const requestInfo = cause.config
        ? {
            method: cause.config.method?.toUpperCase(),
            url: cause.config.url,
            params: cause.config.params, // 擷取 Query String
            data: cause.config.data, // 擷取 Request Body
          }
        : "[Config Unavailable]";

      // 請求發出 ok，響應取得 ok: 代表 API 端認為業務失敗，故留存「描述業務失敗的響應數據」
      if (cause?.response) {
        this.context.raw_evidence = {
          request_config: requestInfo,
          response_data: cause.response.data, // 響應端提供有關「業務失敗」的數據資訊
        };
        this.context.raw_evidence_desc =
          "Request payload and API business failure response.";
      }
      // 請求發出 ok，響應取得 nok: 代表請求沒有接觸到 API 端，故留存「請求配置」
      else if (cause.config) {
        this.context.raw_evidence = {
          request_config: requestInfo,
        };
        this.context.raw_evidence_desc =
          "No response received; captured outbound request config.";
      }
      // 請求 nok：請求根本沒發出去，可能是斷網等極端狀況
      else {
        this.context.raw_evidence = cause.message;
        this.context.raw_evidence_desc =
          "AxiosError occurred without response/config (e.g. Network Error).";
      }
    }

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
  }

  getLogDetails() {
    const snapshot = super.getLogDetails();
    snapshot.api_http_status = this.http_status;
    snapshot.api_internal_code = this.internalCode;
    return snapshot;
  }

  /**
   * 檢查錯誤狀態碼是否屬於指定的 HTTP 狀態碼範圍。
   * @param {number|number[]} statusCodes - 要檢查的 HTTP 狀態碼或代碼陣列。
   * @returns {boolean}
   */
  isStatus(statusCodes) {
    const codes = Array.isArray(statusCodes) ? statusCodes : [statusCodes];
    return codes.includes(this.http_status);
  }
}

/**
 * 這是用於 Repository 層的基礎設施錯誤。
 * 專門用於捕捉對分散式緩存系統（如 Redis）進行原子化操作（如 Pipeline 或 Transaction）時發生的持久化失敗。
 * 此錯誤攜帶失敗的命令列表，以便於診斷底層緩存連線或命令錯誤。
 */
class CachePersistenceError extends _CauseBaseError {
  /**
   * @param {string} message - 錯誤訊息，通常說明失敗的 Key 和數量。
   * @param {Array<object>} originalError - 包含 Redis pipeline 失敗命令細節的陣列。
   * @param {number} originalError.index - 失敗命令在 Pipeline 中的順序。
   * @param {string} originalError.command - 失敗的 Redis 命令名稱 (e.g., 'HSET', 'EXPIRE')。
   * @param {string} originalError.message - 原始錯誤的訊息。
   */
  constructor(message, originalError) {
    super(message, "CachePersistenceError");

    // 儲存原始 cache 錯誤細節
    this.originalError = originalError;
  }

  /**
   * 實作契約：返回 cache 失敗的診斷細節。
   * @returns {object} 包含額外診斷資訊的物件。
   */
  getLogDetails() {
    return {
      // 輸出 Pipeline 失敗的命令列表，供日誌追蹤
      redis_failures: this.originalError,
    };
  }
}

/* Exports ---- */

module.exports = {
  SystemError,
  ExternalAPIError,
  CachePersistenceError,
  ServiceLayerProcessError,
};
