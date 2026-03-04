// utils/httpClient.js

/* _Modules ---- */

const { ExternalAPIError } = require("./diagnostics");

/* NODE.JS ---- */

const querystring = require("querystring");

/* NPM ---- */

const axios = require("axios");

/* Private ---- */

/**
 * 檢查 Header 是否為 form-urlencoded，並執行數據轉換。
 *
 * @param {object|string|Buffer} data - 請求數據。
 * @param {object} headers - 請求 Header。
 * @returns {string|object|Buffer} - 轉換後的數據。
 *
 * 執行數據轉換：將 JS Object 轉為 form-urlencoded 字串
 * { refresh_token: 'abc 123&xyz',client_id: 'C123456789'}
 * 轉換為
 * refresh_token=abc%20123%26xyz&client_id=C123456789
 */
function _formUrlencodedTransformer(config) {
  const contentType = config.headers["Content-Type"];
  const isFormUrlencoded = contentType === "application/x-www-form-urlencoded";

  let data = config.data;
  const isPureObj =
    data !== null &&
    typeof data === "object" &&
    Object.getPrototypeOf(data) === Object.prototype;

  if (isFormUrlencoded && isPureObj) {
    config.data = querystring.stringify(config.data);
  }
  return config;
}

/**
 * Axios 錯誤處理攔截器
 * @param {AxiosError} error - 原始的 Axios 錯誤物件
 */
function _handleAxiosError(error) {
  const response = error.response;

  let status = 503;
  let internalCode = error.code;
  let message;

  // 請求成功發出，也確實得到響應: API 端判斷業務失敗，故響應描述業務失敗的數據資訊
  if (response) {
    status = response.status;
    message = `外部 API 回傳錯誤狀態 [${status}]。/ External API returned status ${status}.`;
  }
  // 請求成功發出，沒有得到響應: 請求沒有抵達 API 端，所以沒有任何響應，通常是 (Timeout / Network Down)
  else if (error.request) {
    // 底層錯誤碼 internalCode：由 Axios 從 Node.js 底層 (V8/OS) 取得的系統級錯誤常數，用於精確診斷網路問題
    // ex: ETIMEDOUT, ECONNREFUSED, ENOTFOUND
    message = `外部 API 伺服器無回應 (網路/超時)。/ External service unavailable.｜CODE: ${internalCode}`;
  }
  // 請求根本沒發出，代表發出請求前在應用端就發生問題，通常是配置出錯
  else {
    message = `外部 API 請求配置異常。/ External API request config error.`;
  }

  // 封裝成受控 Error，並將原始 error 傳入作為證據
  return new ExternalAPIError(message, error, { status, internalCode });
}

/* Public ---- */

const httpRequest = axios.create();

// 請求攔截器
httpRequest.interceptors.request.use(
  (config) => {
    // 編碼 application/x-www-form-urlencoded 數據
    config = _formUrlencodedTransformer(config);

    // 返回修改後的 config
    return config;
  },
  (error) => {
    // 處理請求配置時的錯誤
    return Promise.reject(error);
  }
);

// 響應攔截器設置
httpRequest.interceptors.response.use(
  // 成功回調(onFulfilled)
  (response) => response,

  // 失敗回調(onRejected): axios 得到非 2xx 狀態碼時，便會來到錯誤響應攔截器
  (error) => {
    // 確保錯誤是 Axios 錯誤，而不是攔截器自己拋出的錯誤
    if (axios.isAxiosError(error)) {
      // 調用錯誤處理函數，拋出標準化的 Error
      throw _handleAxiosError(error);
    }

    // 如果不是 Axios 錯誤（如程式碼錯誤），則拋出原始錯誤
    throw error;
  }
);

/* Exports ---- */

module.exports = httpRequest;
