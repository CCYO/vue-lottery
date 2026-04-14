/** src/plugins/api.ts
 *
 */

import type { CustomApi } from "@/types/http";
import { buildApiError } from "@/utils/apiErrorHandler";

/** 規格化 API 錯誤響應的工廠函數 */
export default defineNuxtPlugin(() => {
  const config = useRuntimeConfig();
  const authStore = useAuthStore();
  const errorStore = useErrorStore();
  const router = useRouter();

  const baseURL = import.meta.server
    ? // SSR 時走內網，不須經過 Nginx
      `http://${config.backendHost}:${config.backendPort}`
    : // CSR 時走相對路徑，由 Nginx 處理
      "";

  const fetchIns = $fetch.create({
    baseURL,
    // 請求攔截器
    onRequest({ options }) {
      // 這裡可以統一加上 Headers，例如 Authorization
      // options.headers = { ...options.headers, Authorization: '...' };
    },

    // 請求錯誤攔截器
    onRequestError({ error }) {
      // error 結構：{ message, request, options, cause }

      warn(`[API Network Error]: ${error.message}`, error.cause);

      const message = import.meta.server ? "內網連線失敗" : "網路連線異常";

      // 網路連線錯誤拋出 -2
      throw buildApiError({
        status: 0,
        data: { message },
        defaultErrno: -2,
      });
    },

    // 錯誤攔截器 (相當於 axios.onRejected)
    async onResponseError({ response, options }) {
      // 規格化錯誤物件
      const errorPayload = buildApiError({
        status: response.status,
        data: response._data,
        defaultErrno: -3,
      });

      // 將錯誤資訊存入 store
      errorStore.setError(errorPayload);

      if (!options.slient) {
        // TODO: toast
        alert(errorPayload.message);
      }

      if (errorPayload.forceLogout) {
        authStore.clearSession();

        // 根據 SSR 與 CSR 階段的不同，此刻進行 navigateTo 會有不同處置
        // SSR: 拋出內部 Redirect Error 觸發 302，上層代碼也因此被截停。
        // CSR: 執行路由跳轉，代碼繼續往下走。
        await navigateTo({
          // Auth 頁的 onMount，要檢查 errorStore，如果有 message 的存在，則要跳出提示
          path: "/auth",
          query: {
            redirect: router.currentRoute.value.fullPath,
          },
        });
      }

      // 統一拋錯，確保上層能捕捉並截斷業務邏輯
      throw errorPayload;
    },
  });

  const $api: CustomApi = {
    get: (url, opts) => fetchIns(url, { ...opts, method: "GET" }),
    post: (url, body, opts) => fetchIns(url, { ...opts, method: "POST", body }),
    put: (url, body, opts) => fetchIns(url, { ...opts, method: "PUT", body }),
    delete: (url, opts) => fetchIns(url, { ...opts, method: "DELETE" }),
  };

  return {
    provide: {
      api: $api,
    },
  };
});
