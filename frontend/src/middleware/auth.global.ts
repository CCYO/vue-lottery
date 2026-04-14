/** src/middleware/auth.global.ts
 *
 */

// TODO 記得要設計 frontend/src/error.vue 用來處理 SSR 遇上 Backend 掛掉的狀況
export default defineNuxtRouteMiddleware(async (to, from) => {
  // Nuxt 保證執行此處時 Pinia 已就緒，直接調用
  const authStore = useAuthStore();

  // 1. 處理已登入用戶進入登入頁 (Auth.vue) 的情況
  // 注意：Nuxt 路由名稱通常是檔名的小寫
  if (to.name === "Auth" && authStore.isLogin) {
    return navigateTo("/"); // 跳轉到首頁
  }

  // 2. 判斷是否需要權限檢查 (對應您原本的 to.meta.checkAuth)
  // 在 Nuxt 中，meta 可以在頁面 definePageMeta 中定義
  const redirectToAuth = to.meta.checkAuth && !authStore.isLogin;

  if (redirectToAuth) {
    // 只有在客戶端才顯示 alert，避免 SSR 報錯
    if (import.meta.client) {
      alert("請先登入，才能使用該功能");
    }
    return navigateTo("/Auth");
  }

  // 3. 處理會員資訊未完成的情況
  if (authStore.isLogin && !authStore.isFinish && to.name !== "Setting") {
    if (import.meta.client) {
      alert("會員資訊尚未設定完成");
    }
    return navigateTo("/Setting");
  }

  return true;
});
