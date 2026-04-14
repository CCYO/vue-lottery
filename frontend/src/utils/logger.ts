/** src/utils/logger.ts
 *
 */

const isDev = import.meta.env.DEV; // Vite 環境變數

const noop = () => {};

// 具備環境感知能力的控制台方法
export const info = isDev ? console.info : noop;
export const warn = isDev ? console.warn : noop;
// error 不封裝，因為任何環境都需要捕捉 Runtime Panic
export const panic = console.error;
