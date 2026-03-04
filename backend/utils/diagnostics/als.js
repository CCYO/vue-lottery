// utils/diagnostics/als.js

const { AsyncLocalStorage } = require("async_hooks");
const { SystemError, ServiceLayerProcessError } = require("./classes");
const { ERR_REGISTRY } = require("./configs");

const { SYSTEM } = require("./codes");
const { AboutMeta } = require("./helper");

const als = new AsyncLocalStorage();

class Tracer {
  constructor() {
    // this.ctx = null; // 初始化時尚未掛載 koa app
    this.app = null;
  }

  // 在 app.js 中初始化，把 ctx 實例傳進來
  // init(ctx) {
  init(app) {
    // this.ctx = ctx;
    this.app = app;
  }

  /**
   * 發送診斷追蹤 (Emit Trace)
   * @param {Error|object} causeSource - 異常源 (ARGS1)
   * @param {string} desc - 對軟故障的文字說明(ARGS2)
   * @param {object|null} rawMetaSrcOrOb - 動態補丁或觀測層資訊 (ARGS3)
   * @param {object|null} rawMetaOb - 顯式觀測層資訊 (ARGS4)
   */
  emitTrace(causeSource, desc, rawMetaSrcOrOb = null, rawMetaOb = null) {
    const component_name = "utils.diagnostics.als.emitTrace";
    const store = als.getStore();
    // const currentCtx = store?.ctx || this.ctx;
    const currentCtx = store?.ctx || null;

    // 如果沒請求上下文，就用初始化時拿到的 app，否則用請求中的 app
    const eventEmitter = currentCtx?.app || this.app;

    // 極端防禦：若系統尚未初始化完成或正處於關閉狀態，連發送事件的 emitter 都沒有，則降級至 logger 並終止
    if (!eventEmitter) {
      logger.fatal(
        {
          component_name,
          event: "CRASH",
          desc,
          cause: causeSource?.message || causeSource,
        },
        `[Tracer_Critical] EventEmitter missing, bypassing event bus.`,
      );
      return;
    }

    // 防禦編程：校驗 ARGS1 格式，若觸發違規，_handlerX 會負責 Emit 並回傳 true 終止後續
    if (this._handlerX(causeSource, desc, rawMetaSrcOrOb, rawMetaOb)) return;

    let source = causeSource;
    if (AboutMeta.isPureObj(causeSource)) {
      source = AboutMeta.padIdentity(causeSource);
    }

    let obMeta = null;
    let srcMeta = null;
    let isCrossLayer = false;

    // *場景判定: 單層/跨層

    if (rawMetaOb !== null) {
      // 完整跨層 (ARGS4 存在)
      isCrossLayer = true;
      srcMeta = rawMetaSrcOrOb;
      obMeta = rawMetaOb;
    } else if (rawMetaSrcOrOb !== null) {
      // ARGS4 為空，依據 ARGS1 類型決定 ARGS3 角色
      const isSrcStandard =
        source.formCauseBaseError || AboutMeta.hasFullIdentity(source);

      if (isSrcStandard) {
        // 規範跨層 (Source 具備完整 Identity，ARGS3 作為觀測層)
        isCrossLayer = true;
        obMeta = rawMetaSrcOrOb;
      } else {
        // 場景 B: 補強單層 (Source 為非可控 Error，ARGS3 作為身分補丁)
        isCrossLayer = false;
        srcMeta = rawMetaSrcOrOb;
      }
    }

    // *異常源標準化 (SRC 層: ServiceLayerProcessError | SystemError)
    const src = this._normalizeSource(causeSource, srcMeta);

    // *生成觀測容器 (OB 層: SystemError)
    let ob;

    // 跨層
    if (isCrossLayer) {
      ob = new SystemError(src, obMeta, {
        skipFn: this.emitTrace,
        manualConfig: ERR_REGISTRY[SYSTEM.COMMON_TRACE_LOG],
      });
    }
    // 單層
    else {
      ob = new SystemError(
        src,
        // 繼承 SRC 的 identity
        src.identity,
        {
          skipFn: this.emitTrace,
          manualConfig: ERR_REGISTRY[SYSTEM.COMMON_TRACE_LOG],
        },
      );
    }

    let user_id = !currentCtx
      ? "SYSTEM" // 非請求觸發 (例如定時任務 Task)
      : ob.context.user_id ||
        src.context.user_id ||
        currentCtx.state?._?.user?.id ||
        "N/A";

    // 單/跨層標記
    const diag_mode = isCrossLayer ? "CROSS" : "MONO";

    // 整理日誌描述
    const srcCodeStr = src.code ? `:${src.code}` : "";
    let srcDisplay = `[${src.name}${srcCodeStr}] ${src.message}`;
    let trace_desc = `[Errno:${ob.errno}] ${desc} @ ${ob.identity.flow_stage}(${ob.identity.component_name}) | Src: ${srcDisplay}`;

    const payload = { ob, trace_desc, diag_mode, user_id };

    // 發射事件給 app.on('trace', logTraceHandler)
    eventEmitter.emit("trace", payload, currentCtx);
  }

  // 標準化異常源
  _normalizeSource(source, extraMeta) {
    let {
      identity: metaIdentity,
      context: metaContext,
      directive: metaDirective,
    } = AboutMeta.filterMeta(extraMeta);
    let src;

    // *規範錯誤類，直接合併 metadata
    if (source.formCauseBaseError) {
      source.identity = { ...source.identity, ...metaIdentity };
      source.context = { ...source.context, ...metaContext };
      source.applyDirectives(metaDirective);
      src = source;
    }

    // *原生 Error 或 純物件，轉化為 ServiceLayerProcessError
    else {
      let cause = null;
      let combinedMeta;
      let _type;
      // 純物件，要合併 cleanMeta
      if (AboutMeta.isPureObj(source)) {
        _type = "PureObj";
        combinedMeta = { ...source, ...extraMeta };
      }
      // 非可控錯誤
      else {
        _type = "NativeError";
        cause = source;
        let padIdentity = AboutMeta.padIdentity(metaIdentity);
        combinedMeta = { ...extraMeta, ...padIdentity };
      }

      // CONTRACT: 需要有描述
      let _message = `[Snapshot] ${
        combinedMeta._desc || "No description provided"
      }`;
      if (!combinedMeta._desc) {
        _message += ` ([${AboutMeta.MTAG.DEBUG}:CONTRACT_VIOLATION] Received ${_type} without desc)`;
      }

      // 建立可控錯誤
      src = new ServiceLayerProcessError(
        _message,
        SYSTEM.COMMON_TRACE_LOG,
        combinedMeta,
        {
          cause,
          skipFn: this.emitTrace,
        },
      );
    }

    return src;
  }

  _handlerX(causeSource, desc, rawMetaSrcOrOb, rawMetaOb) {
    const component_name = "utils.diagnostics.als._handlerX";
    const store = als.getStore();
    const currentCtx = store?.ctx || null;

    // 如果沒請求上下文，就用初始化時拿到的 app，否則用請求中的 app
    const eventEmitter = currentCtx?.app || this.app;

    // --- 內部契約校驗 ---
    let isViolation =
      !causeSource ||
      (!AboutMeta.isPureObj(causeSource) && !(causeSource instanceof Error));
    if (!isViolation) return false;

    const obErrMsg = !causeSource
      ? `[${AboutMeta.MTAG.DEBUG}:CONTRACT_VIOLATION] emitTrace called without ARGS1`
      : `[${
          AboutMeta.MTAG.DEBUG
        }:CONTRACT_VIOLATION] Invalid ARGS1 type: ${typeof causeSource}`;

    let placeholderError = new Error(
      "[Placeholder] emitTrace 預期 ARGS1 是 Error 或是 pureObject",
    );

    let obMeta = {
      provider: "Tracer",
      flow_stage: "EMIT_VALIDATION",
      component_name,
      raw_evidence: {
        args1: causeSource,
        args2: desc,
        args3: rawMetaSrcOrOb,
        args4: rawMetaOb,
      },
      raw_evidence_tag: `[${AboutMeta.MTAG.DEBUG}is_security:CONTRACT_VIOLATION]`,
      raw_evidence_desc: "調用 emitTrace 時，第一個參數違反規範",
    };
    let obConfig = {
      errorType: "SYSTEM:COMMON_TRACE_LOG",
      httpStatus: 200, // 追蹤事件通常代表系統仍在運行，不影響 HTTP 狀態，僅因為通用配置而存在
      errno: 900888, // XX=90(核心系統), S=0(通用階段), YYY=888(Trace 專用)
      logLevel: "error", // 默認
      isSecurity: false,
      forceLogout: false,
      clientMessage: "系統執行追蹤紀錄。", // 追蹤事件通常代表系統仍在運行，此 clientMessage 不實際影響響應，僅因為通用配置而存在
      logMessage: obErrMsg,
    };

    // 建立內部的 SystemError
    let ob = new SystemError(
      placeholderError,
      obMeta,
      // ob 層 config
      {
        manualConfig: obConfig,
        skipFn: this.emitTrace,
      },
    );

    const user_id =
      rawMetaOb?.user_id ||
      rawMetaSrcOrOb?.user_id ||
      currentCtx.state?._?.user?.id ||
      "N/A";

    let trace_desc = `[Errno:${ob.errno}] ${obErrMsg} @ ${ob.identity.flow_stage}(${ob.identity.component_name}) | Origin: ${ob.cause.message}`;

    const payload = {
      ob,
      trace_desc,
      diag_mode: "MONO", // 單/跨層標記
      user_id,
    };

    // 發射事件給 app.on('trace', logTraceHandler)
    eventEmitter.emit("trace", payload, currentCtx);
    return true;
  }
}

module.exports = {
  als,
  tracer: new Tracer(),
};
