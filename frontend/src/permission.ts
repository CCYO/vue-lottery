/** src/permission.ts
 *
 */

import router from "./router";
import { useAuthStore } from "./stores";

router.beforeEach(async (to, from) => {
  // 不可在路由守衛外部調用，因為 app 與 pinia 未建立完成
  const authStore = useAuthStore();

  if (to.name === "auth") {
    return authStore.isLogin ? { name: "home" } : true;
  }

  // 判斷是否應轉址至登入頁
  const redirectToAuth = to.meta.checkAuth && !authStore.isLogin;

  if (redirectToAuth) {
    alert("請先登入，才能使用該功能");
    return { name: "auth" };
  }

  if (authStore.isLogin && !authStore.isFinish && to.name !== "setting") {
    alert("會員資訊尚未設定完成");
    return { name: "setting" };
  }

  return true;
});
