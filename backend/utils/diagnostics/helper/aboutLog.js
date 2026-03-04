// utils/diagnostics/helper/aboutLog.js

const AboutMeta = require("./aboutMeta");

// Constant ----
const LINE_COUNT = { TOP: 5, MID: 2, BOT: 3 };

const LOG_WEIGHT = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
  fatal: 4,
};

/**
 * 計算最終日誌權重 (權重下限機制)
 * 確保開發者指定的等級與資安要求等級進行聯動，取其嚴重性較高者。
 * @param {Array<string|null>} priorityLevels - 優先權順序列表 (例如: [手動指令, 配置預設])
 * @param {boolean} isSecurity - 是否為資安事件 (如果是，保底為 warn)
 * @returns {string} 最終確定的 logLevel
 */
function resolveFinalLogLevel(priorityLevels, isSecurity) {
  // 依序過濾出第一個有效的等級定義
  const logLevel =
    priorityLevels.find((lv) => lv && LOG_WEIGHT[lv] !== undefined) || "info";

  const securityLevel = isSecurity ? "warn" : logLevel;

  // 取權重最大者 (AboutLog.LOG_WEIGHT)
  return LOG_WEIGHT[logLevel] > LOG_WEIGHT[securityLevel]
    ? logLevel
    : securityLevel;
}

/**
 * 核心中繼器：對原始物件進行修剪、脫敏與安全化處理
 * 產出的結果是「乾淨的純物件」，可直接用於序列化或扁平化
 */
function pruneForLog(
  obj,
  options = { maxDepth: 5, maxArrayLen: 10, strLimit: 2000 },
) {
  const cache = new WeakSet();
  const MASK_KEYS = /password|token|secret|authorization|auth|cookie|pwd/i;

  function _process(val, depth) {
    // 1. 基本型別處理
    if (typeof val !== "object" || val === null) {
      if (typeof val === "bigint") return val.toString() + "n";
      // 字串長度截斷
      if (typeof val === "string" && val.length > options.strLimit) {
        return val.substring(0, options.strLimit) + "... [Truncated]";
      }
      return val;
    }

    // 2. 深度與循環引用
    if (depth > options.maxDepth) return "[Object Too Deep]";
    if (cache.has(val)) return "[Circular Reference]";
    cache.add(val);

    // 3. 特殊型別轉換 (Set, Map, RegExp, Date, Buffer, Error, Stream)

    // Set
    if (val instanceof Set) {
      const result = [];
      let i = 0;
      for (const item of val) {
        if (i >= options.maxArrayLen) {
          result.push(
            `... and ${val.size - options.maxArrayLen} more [Truncated]`,
          );
          break;
        }
        result.push(_process(item, depth + 1));
        i++;
      }
      return { "@type": "Set", data: result };
    }

    // Map
    if (val instanceof Map) {
      const result = [];
      let i = 0;
      for (const [k, v] of val) {
        if (i >= options.maxArrayLen) {
          result.push(
            `... and ${val.size - options.maxArrayLen} more [Truncated]`,
          );
          break;
        }
        result.push([_process(k, depth + 1), _process(v, depth + 1)]);
        i++;
      }
      return { "@type": "Map", data: result };
    }

    // RegExp
    if (val instanceof RegExp)
      return { "@type": "RegExp", data: val.toString() };

    // Data
    if (val instanceof Date)
      return { "@type": "Date", data: val.toISOString() };

    // Error
    if (val instanceof Error)
      return {
        name: val.name,
        message: val.message,
        code: val.code,
        stack: formatStack(val, LINE_COUNT.TOP),
      };

    // Buffer
    if (val.type === "Buffer" || Buffer.isBuffer(val))
      return `[Buffer Data: ${val.length || "unknown"} bytes]`;

    // Stream
    if (typeof val.pipe === "function") return "[Stream Data Detected]";

    // Array
    if (Array.isArray(val)) {
      const result = val
        .slice(0, options.maxArrayLen)
        .map((item) => _process(item, depth + 1));
      if (val.length > options.maxArrayLen)
        result.push(
          `... and ${val.length - options.maxArrayLen} more [Truncated]`,
        );
      return result;
    }

    // 處理非純物件 (Class Instance)
    if (!AboutMeta.isPureObj(val)) {
      return `[Instance of ${
        val.constructor ? val.constructor.name : "Unknown"
      }]`;
    }

    // 處理純物件 (執行脫敏)
    const clonedObj = {};
    for (const key in val) {
      if (Object.prototype.hasOwnProperty.call(val, key)) {
        if (MASK_KEYS.test(key)) {
          clonedObj[key] = "****** [Masked]";
        } else {
          clonedObj[key] = _process(val[key], depth + 1);
        }
      }
    }
    return clonedObj;
  }

  return _process(obj, 0);
}

/**
 * 語義扁平化：現在接受「已修剪」的資料，不再處理複雜邏輯
 */
function flattenToIndexedLabels(
  prunedData,
  prefix = "ob",
  isSourceLayer = false,
) {
  let labels = {};
  if (!isSourceLayer) labels.code_health = "NORMAL";

  // 如果傳入的是字串（例如已經被 prune 截斷的資訊），直接返回
  if (typeof prunedData !== "object" || prunedData === null) return labels;

  for (const key in prunedData) {
    if (!Object.prototype.hasOwnProperty.call(prunedData, key)) continue;

    const value = prunedData[key];

    // 警報冒泡 (DEBUG 標籤偵測)
    if (typeof value === "string" && value.includes(AboutMeta.MTAG.DEBUG)) {
      labels.code_health = "WARN";
    }

    // 排除描述欄位
    if (key.endsWith("_desc")) continue;

    const currentKey = `${prefix}.${key}`;

    // 處理溯源鏈
    if (key === "source" && typeof value === "object") {
      const nextPrefix = isSourceLayer ? `${prefix}.src` : "src";
      const subLabels = flattenToIndexedLabels(value, nextPrefix, true);
      if (subLabels.code_health === "WARN") labels.code_health = "WARN";
      delete subLabels.code_health;
      labels = { ...labels, ...subLabels };
      continue;
    }

    // 處理嵌套純物件
    if (
      AboutMeta.isPureObj(value) &&
      // 排除特殊型別的標記 @type，避免產出無異議的 ob.xxx.@type 扁平化數據
      !value["@type"]
    ) {
      const subLabels = flattenToIndexedLabels(
        value,
        currentKey,
        isSourceLayer,
      );
      if (subLabels.code_health === "WARN") labels.code_health = "WARN";
      delete subLabels.code_health;
      labels = { ...labels, ...subLabels };
    } else {
      // 基礎型別或已修剪的特殊標記
      labels[currentKey] = value;
    }
  }
  return labels;
}

/**
 * 向外提供的安全序列化 (保持原名，但內部改用中繼器)
 */
function safeJsonStringify(obj, options) {
  return JSON.stringify(pruneForLog(obj, options));
}

/**
 * 格式化與截斷 Stack 資訊
 * @param {Error} error - 錯誤實例
 * @param {object} options - { isRoot, isMiddle }
 */
function formatStack(error, lineCounts = LINE_COUNT.BOT) {
  if (!error || !error.stack) return "No stack available";
  // 開發環境回傳完整版
  if (process.env.NODE_ENV === "dev") return error.stack;

  const rawStack = error.stack.split("\n");
  const originalLength = rawStack.length;

  // 決定實際輸出的行數（取設定值與實際長度的最小值）
  const targetLines = Math.min(originalLength, lineCounts);
  const isTruncated = originalLength > lineCounts;

  let processedStack = rawStack
    // 截斷
    .slice(0, targetLines)
    // 脫敏(隱藏絕對路徑)
    .map((line) => line.replace(/.*[\\/]your-project-name[\\/]/g, "/app/"));

  let result = processedStack.join("\n");

  // 截斷標記
  if (isTruncated) {
    const hiddenCount = originalLength - lineCounts;
    result += `\n    ... [Truncated: ${hiddenCount} more frames]`;
  }
  return result;
}
// 遞歸處理每一層的 Stack 建立鏈路描述
function snippetStackChain(error, isFirst = true, lineCounts = {}) {
  if (!error) return "";

  const {
    t = LINE_COUNT.TOP,
    m = LINE_COUNT.MID,
    b = LINE_COUNT.BOT,
  } = lineCounts;
  const isRoot = !error.cause;

  let tag;
  let sliceCounts;

  if (isFirst) {
    tag = isRoot ? "[Mono Observer]" : "[Chain Observer]";
    sliceCounts = t;
  } else if (isRoot) {
    tag = "[Root Source]";
    sliceCounts = b;
  } else {
    tag = "[Via]";
    sliceCounts = m;
  }

  let currentStack = `${tag} --> ${formatStack(error, sliceCounts)}\n`;
  if (!isRoot) {
    currentStack += `\n  ↓ (caused by) \n\n${snippetStackChain(
      error.cause,
      false,
      { t, m, b },
    )}`;
  }
  return currentStack;
}

module.exports = {
  LOG_WEIGHT,
  resolveFinalLogLevel,
  snippetStackChain,
  formatStack,
  pruneForLog,
  safeJsonStringify,
  flattenToIndexedLabels,
};
