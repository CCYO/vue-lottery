/** src/utils/logger.ts
 *
 */

import request from "./request";

const isDev = import.meta.env.DEV; // Vite 環境變數

const noop = () => {};

// 具備環境感知能力的控制台方法
export const info = isDev ? console.info : noop;
export const warn = isDev ? console.warn : noop;
// error 不封裝，因為任何環境都需要捕捉 Runtime Panic
export const panic = console.error;

export const logApiError = (e: unknown, context: string) => {
  if (request.isApiError(e)) {
    const { status, message } = e;

    if (status === 401) {
      info(`[${context}] Unauthorized: Access denied or session expired.`);
    } else {
      // API 異常
      warn(`[${context}] API Exception (Status: ${status}): ${message}`);
    }
  } else {
    // 嚴重代碼錯誤
    panic(`[${context}] Runtime Panic:`, e);
  }
};
