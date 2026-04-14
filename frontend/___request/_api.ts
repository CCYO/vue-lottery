// src/utils/request/_api.ts

import { type StandardErrorResponse, type EnhancedError } from "@/types/api";

const $api = $fetch.create({
  // 請求攔截器
  onRequest({ options }) {
    const { backendHost, backendPort } = useRuntimeConfig();
    // CSR 時走相對路徑，由 Nginx 處理
    options.baseURL = "";

    // SSR 時走內網，不須經過 Nginx
    if (import.meta.server) {
      options.baseURL = `http://${backendHost}:${backendPort}`;
    }

    // 這裡可以統一加上 Headers，例如 Authorization
    // options.headers = { ...options.headers, Authorization: '...' };
  },

  // 請求錯誤攔截器
  onRequestError({ error }) {
    // error 結構：{ message, request, options, cause }
    console.error("[Request Error]", error);

    const globalError = useErrorStore();
    globalError.setError({
      errno: 999,
      message: "網路連線異常，請檢查網路狀態",
      forceLogout: false,
      requestId: "N/A",
    });

    // 讓上層 try-catch 捕捉
    throw error;
  },

  // 錯誤攔截器 (相當於 axios.onRejected)
  async onResponseError({ response }) {
    const globalError = useErrorStore();
    const status = response.status;
    const data = response._data as StandardErrorResponse;

    const _errorData: StandardErrorResponse = {
      status,
      errno: data.errno || 999999,
      message: data.message || "API Error",
      forceLogout: data.forceLogout || true,
      requestId: data.requestId || "N/A",
    };

    if (status === 401) {
      useAuthStore().clearSession();
    }

    if (status >= 500) {
      useErrorStore().setError(_errorData);
    }

    throw _errorData;
  },
});

exports {
  get(options){ return $api({ method: 'get', ...options})}
}