// utils/diagnostics/helper/aboutMeta.js

const { isPureObj, isNodeJSNativeError } = require("../../jsUtils");

const MTAG = {
  DEBUG: "DEBUG",
};

const DIRECTIVE_KEYS = ["isSecurity"];
const REQUIRED_IDENTITY_KEYS = ["provider", "component_name"];
const IDENTITY_BASE_KEYS = ["flow_stage", ...REQUIRED_IDENTITY_KEYS];

const NODEJS_ERR_IDENTITY = {
  provider: "SYSTEM",
  flow_stage: "INFRASTRUCTURE_FAULT", // 這是環境問題，非代碼違約
  component_name: "NodeJS.Runtime",
};
const ESCAPE_ERR_IDENTITY = {
  provider: "APP",
  flow_stage: `[${MTAG.DEBUG}:UNHANDLED_EXCEPTION_ESCAPE]`,
  component_name: "Koa.ErrorHandler",
};

// 異常逃逸錯誤的 identity 兜底
function padIdentityForStandardErr(err) {
  // 基礎設施崩潰 / 系統級錯誤
  if (!isNodeJSNativeError(err)) return NODEJS_ERR_IDENTITY;
  // 開發者漏抓的業務代碼錯誤的異常逃逸: 例如未妥善處理的 Reject
  return ESCAPE_ERR_IDENTITY;
}

function filterMeta(rawMetadata) {
  let result = {
    identity: {},
    context: {},
    directive: {},
  };

  if (!isPureObj(rawMetadata)) {
    return result;
  }

  // 自動分類定位資訊(identity)與業務證據(context)
  Object.keys(rawMetadata).forEach((key) => {
    if (DIRECTIVE_KEYS.includes(key)) {
      result.directive[key] = rawMetadata[key];
    } else if (IDENTITY_BASE_KEYS.includes(key)) {
      result.identity[key] = rawMetadata[key];
    } else {
      result.context[key] = rawMetadata[key];
    }
  });
  return result;
}

function hasFullIdentity(meta) {
  if (!isPureObj(meta)) {
    return false;
  }
  const missKeys = IDENTITY_BASE_KEYS.filter((key) => !meta[key]);
  return !missKeys.length;
}

function getMissingIdentityKeys(obj) {
  // 若非純物件，視為遺失所有必要欄位
  if (!isPureObj(obj)) {
    return IDENTITY_BASE_KEYS;
  }
  return IDENTITY_BASE_KEYS.filter((k) => !obj[k]);
}

/**
 * 填充 Identity 負面表述 (Padding)
 * 確保 identity 物件具備所有基礎 Key，若缺失則填充 [DEBUG:MISSING_...] 標籤
 *
 * @param {object} identity - 原始身分物件
 * @returns {object} 填充後的完整身分物件
 */
function padIdentity(identity) {
  const res = { ...identity };
  if (!hasFullIdentity(res)) {
    let missKeys = getMissingIdentityKeys(res);
    missKeys.forEach((key) => {
      if (!res[key]) {
        // [前綴:錯誤原因_欄位名]
        res[key] = `[${MTAG.DEBUG}:MISSING_${key.toUpperCase()}]`;
      }
    });
  }
  return res;
}

module.exports = {
  DIRECTIVE_KEYS,
  IDENTITY_BASE_KEYS,
  MTAG,
  padIdentityForStandardErr,
  filterMeta,
  hasFullIdentity,
  getMissingIdentityKeys,
  isPureObj,
  padIdentity,
};
