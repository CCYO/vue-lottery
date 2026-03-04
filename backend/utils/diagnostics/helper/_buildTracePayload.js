// utils/diagnostics/helper.js

const { SystemError } = require("../classes"); // 假設您將錯誤類型放在某處
// PRIVATE ----

/**
 * 核心日誌建構函數
 * @param {SystemError|object} source - 原始異常源 (A類或B類)
 * @param {object} topMeta - 頂層資訊 {provider, component_name, flow_stage, user_id, message, level}
 * @param {object} sourceMeta - 源補充資訊 (補充至 diagnosis_source) {provider, event_type, ...其他私有屬性}
 */
function buildTracePayload(source, topMeta, sourceMeta = {}) {
  // --- 基礎參數合法性校驗 ---
  if (!source) throw new TypeError("[buildTracePayload] source 為必填項。");
  if (!topMeta) throw new TypeError("[buildTracePayload] topMeta 為必填項。");

  // 強約束檢核：觀測點身分完整性
  if (!topMeta.provider || !topMeta.component_name) {
    throw new TypeError(
      "[buildTracePayload] topMeta 必須包含 provider 與 component_name。"
    );
  }

  const isSystemError = source instanceof SystemError;

  // 預解構頂層配置
  const {
    level: tl_level = null,
    message: tl_message = "",
    user_id = "unauthenticated",
    provider: tl_provider,
    component_name: tl_component,
    flow_stage: tl_flow_stage,
  } = topMeta;

  let diagnosis_source = {};
  let final_level;
  let final_message;

  // --- 核心數據塑形 (根據來源類型進行語義轉換) ---
  if (isSystemError) {
    final_level = tl_level || source.logLevel;
    final_message = tl_message
      ? `${tl_message} 。原因: ${source.message}`
      : source.message;

    diagnosis_source = {
      provider: source.metadata.provider,
      component_name: source.metadata.component_name,
      flow_stage: source.metadata.flow_stage,
      event_type: source.errorType,
      internal_message: source.internalMessage,
      // 遞歸獲取 Error Cause 鏈中的業務細節
      cause_details: source.cause?.getLogDetails?.() || {},
      // 清洗並保留原本 metadata 內的其餘私有資訊
      ..._filterCoreMetadata(source.metadata), // source 原本的私有資訊
      ..._filterCoreMetadata(sourceMeta), // source 原本的私有資訊
    };
  } else {
    // 智慧型物件
    final_level = tl_level || source.logLevel || "warn";
    final_message = tl_message
      ? `${tl_message}。原因: ${source.message}`
      : source.message;

    const {
      provider: supp_provider,
      event_type: supp_event_type,
      ...supp_private_data
    } = sourceMeta;

    diagnosis_source = {
      provider: supp_provider || source.provider || tl_provider,
      component_name: source.component_name || tl_component,
      flow_stage: source.flow_stage || tl_flow_stage || "N/A",
      event_type: supp_event_type || source.event_type || "OBJECT_TRACE",
      message: source.message,
      log_level: final_level,
      ..._filterCoreMetadata(source), // source 原本的私有資訊 (如 original_url)
      ..._filterCoreMetadata(supp_private_data), // 來自 sourceMeta 的補充私有資訊
    };
  }

  // 自動生成分析快照
  const diagnostic_context = {
    // 注入頂層快照
    top_level_provider: tl_provider,
    top_level_component: tl_component,
    top_level_flow_stage: tl_flow_stage,
    // 注入源頭快照 (扁平化所有 diagnosis_source)
    ..._recursivePrefixAndFlatten(diagnosis_source, "source__"),
  };

  // --- 5. 輸出最終 Payload ---
  return {
    level: final_level,
    user_id: user_id,
    provider: tl_provider,
    component_name: tl_component,
    flow_stage: tl_flow_stage,
    message: final_message,
    diagnosis_source,
    diagnostic_context,
  };
}

/**
 * 過濾核心定位屬性的輔助函數
 */
function _filterCoreMetadata(obj) {
  if (!obj || typeof obj !== "object") return {};
  const {
    // 定位資訊
    provider,
    component_name,
    flow_stage,
    // 事件分類
    event_type,
    eventType,
    // 訊息與級別
    message,
    internal_message,
    internalMessage,
    level,
    log_level,
    logLevel,
    ...rest
  } = obj;
  return rest;
}

/**
 * 遞歸扁平化與標量化 (Recursive Flattening & Scalarization)
 * 專為 Kibana 檢索優化，處理 Date ISO 化與 Array 水平展開
 */
function _recursivePrefixAndFlatten(obj, prefix, target = {}) {
  for (const key in obj) {
    const value = obj[key];
    const newKey = `${prefix}${key}`;

    // 判定是否可繼續遞歸 (排除 Null, Array, Date)
    if (
      value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      !(value instanceof Date)
    ) {
      _recursivePrefixAndFlatten(value, `${newKey}__`, target);
    } else {
      // --- 終端節點處理 (Terminal Node Processing) ---

      // 1. Date 處理：轉為 ISO 8601，支援時序檢索
      if (value instanceof Date) {
        target[newKey] = value.toISOString();
      }
      // 2. Array 處理：使用 | 水平展開，轉為字串標籤雲，優化全文檢索
      else if (Array.isArray(value)) {
        target[newKey] = value.length > 0 ? value.join(" | ") : "EMPTY_ARRAY";
      }
      // 3. 其他基本型別：直接賦值 (String, Number, Boolean, Null)
      else {
        target[newKey] = value;
      }
    }
  }
  return target;
}

module.exports = buildTracePayload;
