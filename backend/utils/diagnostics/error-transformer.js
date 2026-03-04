// utils/diagnostics/error-transformer.js

// 確保引入 SystemError 類別和 SYSTEM.UNEXPECTED_ERROR 配置
// 假設這些類別和配置從錯誤處理的核心文件中引入
const { SystemError } = require("./classes");
const { AboutMeta } = require("./helper");

// CONSTANT ----

// * PUBLIC

/**
 * 將任何 Error 實例標準化為 SystemError，並確定其最終的 HTTP 狀態碼。
 * 此函數用於確保錯誤在進入日誌或響應流程前，具有一致且安全的結構。
 *
 * @param {Error|object} source - 原始異常
 * @param {object} contextMetadata - 呼叫端傳入的背景元數據 (用於補強定位)
 */
function getStandardError(
  source,
  rawMetadata = {},
  options = { forceOverride: false },
) {
  let finalError;
  let diag_mode;

  // 非標準化錯誤
  if (!(source instanceof SystemError)) {
    diag_mode = "ESCAPED"; // 異常逃逸／全局攔截
    // 直接使用 rawMetadata
    finalError = new SystemError(source, rawMetadata, {
      skipFn: getStandardError,
    });
  }
  // 標準化錯誤 SystemError
  else {
    diag_mode = "HANDLED"; // 錯誤處理過程完整
    finalError = source;

    // 強覆蓋場景，但要確認 rawMetadata 的 identity 資訊完整才執行
    if (options.forceOverride && AboutMeta.hasFullIdentity(rawMetadata)) {
      const { identity, context, directive } =
        AboutMeta.filterMeta(rawMetadata);
      // 注入身分性質的屬性
      Object.assign(finalError.identity, identity);
      // 注入證據性質的屬性
      Object.assign(finalError.context, context);
      // 注入操作性質的屬性
      finalError.applyDirectives(directive);
    }
  }

  // TODO: 未來考慮是否加入 httpStatus 穿透機制
  // const finalStatusCode = finalError.httpStatus;

  return { finalError, diag_mode };
}

module.exports = { getStandardError };
