/** utils/urlUtils.js
 *
 */

//* Public

/**
 * 執行 URL 的解碼、清理和安全檢查。
 * 檢查邏輯：確保 URL 是相對路徑或同源路徑，防止開放重定向攻擊。
 *
 * @param {string | undefined} rawUrl - 從查詢參數中獲取的原始 URL。
 * @param {string} currentHost - 應用的當前 Host (例如: 'api.example.com')。
 * @returns {{ path: string, logPayload?: object }} - 包含安全路徑和可選日誌酬載的物件。
 */
function sanitizeAndDecodeUrl(rawUrl, currentHost) {
  const defaultSafePath = "/";

  if (!rawUrl) {
    return { path: "/" };
  }

  let isPathSafe = true;
  let decodedUrl = "";
  let logPayload = undefined;

  try {
    // URL 解碼
    decodedUrl = decodeURIComponent(rawUrl);
  } catch (e) {
    // 解碼失敗：視為安全風險，採用默認安全路徑
    logPayload = {
      _desc: `URL 解碼異常，已替換為默認安全路徑 (${defaultSafePath})。`,
      original_url: rawUrl,
    };
    return { path: defaultSafePath, logPayload };
  }

  // 安全性檢查 - 檢查是否為絕對 URL
  if (decodedUrl.match(/^(https:\/\/|mailto:)/i)) {
    try {
      // 嚴格的 URL 結構驗證
      const urlObj = new URL(decodedUrl);

      // 檢查是否為同源 URL (Same-Origin Check)
      if (urlObj.host !== currentHost) {
        isPathSafe = false;

        // 解碼失敗：跨域重定向
        logPayload = {
          _desc: `偵測到跨域重定向企圖，已阻擋外部主機跳轉，並替換為默認路徑 (${defaultSafePath})。`,
          original_url: rawUrl,
        };
      }
      // 如果是同源，則只保留其路徑和查詢部分
      decodedUrl = urlObj.pathname + urlObj.search;
    } catch (e) {
      // 結構驗證失敗：URL 格式不正確，視為外部 URL 或惡意輸入
      isPathSafe = false;
      logPayload = {
        _desc: `URL 結構驗證失敗，已替換為默認路徑 (${defaultSafePath})。`,
        original_url: decodedUrl,
      };
    }
  }

  if (isPathSafe) {
    return { path: decodedUrl };
  }

  return {
    path: defaultSafePath,
    logPayload,
  };
}

//* Export
module.exports = {
  sanitizeAndDecodeUrl,
};

// TODO ---------- 忽略下方
