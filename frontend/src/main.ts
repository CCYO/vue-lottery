/** src/main.ts
 *
 */

// --- Imports (靜態資源與工具) ---
import "./assets/main.css";

import { createApp } from "vue";
import { createPinia } from "pinia";
import piniaPluginPersistedstate from "pinia-plugin-persistedstate";
import App from "./App.vue";
import router from "./router";
import "./permission";

import { request, info } from "./utils";
import { useAuthStore, useErrorStore } from "./stores";
import type { StandardErrorResponse } from "./types/api";

// --- Instance Factory (實例創建與配置) ---
const app = createApp(App);
const pinia = createPinia();
pinia.use(piniaPluginPersistedstate);

app.use(pinia);
app.use(router);

/** 直接呼叫 startApp 而不加 await 的理由：
 * 1. 利用 startApp 內部的 await，已能保證「先拿資料、後掛載」的順序。
 * 2. 在 main.ts 頂層不使用 await 可以確保最大的環境兼容性。
 * 3. 由於 app.mount 是在 startApp 內部執行的，就算 main.ts 執行完了，異步的掛載行為依然會按預期在背景完成。
 */
startApp();

// --- Bootstrapping Logic (核心啟動邏輯) ---
async function startApp() {
  const authStore = useAuthStore();

  // 配置全局攔截器導航
  setupRequestNavigation(authStore);

  // 初始化並掛載
  await authStore.initAuth();
  app.mount("#app");
}

// --- Helper (局部輔助函式) ---
function setupRequestNavigation(authStore: ReturnType<typeof useAuthStore>) {
  // 「不需要強制跳轉」的頁面白名單
  const SILENT_PAGE = ["home", "auth"];

  /**
   * 授權異常處理注入 (401 Unauthorized)
   * 當底層 Axios 攔截器偵測到 401 響應時，會觸發此 CB。
   */
  request.setAuthNavigation((shouldRedirect = true) => {
    // 當前路由的響應式狀態
    const { meta, name } = router.currentRoute.value;

    // 重置 profile 響應式數據、連動插件清空 localStorage 持久化緩存
    authStore.clearSession();

    // 該頁面是否為「受保護資源」
    const needsAuth = meta?.checkAuth === true;

    // 該頁面是否允許訪客模式(靜默處理)
    const isSilentPage = SILENT_PAGE.includes(name as string);

    // 受保護頁面(如抽獎頁)發生憑證無效狀況(如過期) -> 強制重定向至登入頁
    if (shouldRedirect && needsAuth && !isSilentPage) {
      info(
        `[Auth_Monitor] 401 Force Redirect: Current page [${String(name)}] requires auth.`,
      );
      router.push({ path: "/auth" });
    }
    // 公開頁面(如首頁)發生憑證無效狀況 -> 靜默處理，不中斷用戶體驗
    else {
      info(
        "[Auth_Monitor] 401 Detected at public route, local session cleared.",
      );
    }
  });

  /**
   * 資源不存在 (404 Not Found) 導航行為注入
   * 當底層 Axios 攔截器偵測到 404 響應時，執行全域性的轉移重定向。
   */
  request.setNotFoundNavigation(() => {
    // 避免重複導航至 404 頁
    if (router.currentRoute.value.name !== "notFound") {
      info("[Auth_Monitor] Resource not found, redirecting to notFound page.");
      router.push({ path: "/notFound" });
    }
  });

  /**
   * 系統級異常處理注入 (Network Error / 5xx Server Error)
   * 當底層 Axios 攔截器偵測到非業務邏輯的致命錯誤(通常處理 500 或 網路斷線)，執行全域性的故障轉移重定向。
   */
  request.setErrorNavigation((errorData?: StandardErrorResponse) => {
    // 避免重複導航至錯誤頁
    if (router.currentRoute.value.name !== "error") {
      // 預防網路斷線等極端狀況，內建一個保底數據
      const fallbackError: StandardErrorResponse = {
        errno: -1,
        message: "網路連線異常，請檢查您的網路設定",
        requestId: "NETWORK_ERROR",
      };

      // 將數據存入 Pinia
      const errorStore = useErrorStore();
      errorStore.setError(errorData || fallbackError);

      info("[Auth_Monitor] System level error detected, redirecting.");

      router.push({ path: "/error" });
    }
  });
}
