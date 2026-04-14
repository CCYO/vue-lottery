// src/utils/request/_api.ts

import { type StandardErrorResponse, type EnhancedError } from "@/types/api";
import Axios, { type AxiosResponse, type AxiosError } from "axios";

// 宣告全域變數來儲存導航函式
let navigateToAuth: ((shouldRedirect: boolean) => void) | undefined = undefined;
let navigateToNotFound: (() => void) | undefined = undefined;
let navigateToError:
  | ((responseData?: StandardErrorResponse) => void)
  | undefined = undefined;

// 提供一個設置導航至登入頁之函式的方法
export const setAuthNavigation = (
  callback: (shouldRedirect: boolean) => void,
) => {
  navigateToAuth = callback;
};

// 提供一個設置導航至 404 頁之函式的方法
export const setNotFoundNavigation = (callback: () => void) => {
  navigateToNotFound = callback;
};

// 提供一個設置導航至錯誤資訊頁之函式的方法
export const setErrorNavigation = (
  callback: (responseData?: StandardErrorResponse) => void,
) => {
  navigateToError = callback;
};

import { useRuntimeConfig } from "#imports";

function _getBaseURL() {
  if (import.meta.server) {
    // SSR -> 走內網
    const { backendHost, backendPort } = useRuntimeConfig();
    return `http://${backendHost}:${backendPort}`;
  }
  // CSR -> 走 Nginx
  return "";
}

const api = Axios.create({
  get baseURL() {
    return _getBaseURL();
  },
});

api.interceptors.request.use((config) => {
  return config;
});

api.interceptors.response.use(onFulfilled, onRejected);

function onFulfilled(response: AxiosResponse): AxiosResponse {
  return response;
}

export const GLOBAL_HANDLED_ERROR_FLAG = Symbol("GLOBAL_HANDLED");

function onRejected(error: AxiosError) {
  const config = error.config;
  const response = error.response;

  // ===========================================
  // A. 處理無響應/網路錯誤 (強制中斷)
  // - 伺服器有響應 (如 401, 500)：error.response 存在。
  // - 無響應錯誤 (如超時、DNS 錯誤、斷線)：error.response 為 undefined。
  // - 極端異常 (如初始化失敗)：error.config 可能不存在。
  // ===========================================
  if (!response || !config) {
    // 伺服器無響應 (超時, 斷線, DNS 錯誤等)

    // 執行全局副作用：給予統一提示 ( ex:顯示彈窗、日誌記錄 )
    // TODO[待設計函數]： 顯示錯誤資訊 showToast(responseData.message)

    // 路由轉址
    navigateToError?.();

    // 終止 Promise 鏈 (靜默中斷)
    return new Promise(() => {});
  }

  // ===========================================
  // B. 處理有響應的全局錯誤
  // ===========================================
  const responseData = response.data as StandardErrorResponse;
  const { status } = response;
  const isAuthError = status === 401 || responseData.forceLogout;
  const isNotFound = status === 404;

  if (isNotFound) {
    navigateToNotFound?.();
  }

  isAuthError && navigateToAuth?.(status === 401);

  !isNotFound && status !== 401 && navigateToError?.(responseData);

  const errorPayload: EnhancedError = {
    ...responseData,
    status,
    _isAxiosError: true,
  };

  // 拋出錯誤資訊，交由上層處理
  return Promise.reject(errorPayload);
}

export default api;
