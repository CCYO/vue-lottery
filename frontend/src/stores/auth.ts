/** src/stores/auth.ts
 *
 */

import { defineStore } from "pinia";
import { reactive, computed } from "vue";
import { request, logApiError, info } from "../utils";

const initProfile = () => ({
  id: undefined,
  email: undefined,
  nickname: undefined,
  avatar: undefined,
  addr: undefined,
  age: undefined,
});

export const useAuthStore = defineStore(
  "auth",
  () => {
    // Auth 身份數據
    const profile = reactive(initProfile());

    // 身份初始化
    async function initAuth() {
      try {
        // 後端 API：檢測 Auth 狀態
        const responseData = await request.Auth.getMe();
        // 同步更新 profile
        Object.assign(profile, responseData);
      } catch (e) {
        logApiError(e, "Auth_Init");
        clearSession();
      } finally {
        return profile;
      }
    }

    // 全域會話清除
    function clearSession() {
      info("[Store] Local auth state cleared. Session invalidated.");

      // 清除 Cookie 憑證(已由後端響應設定)

      // 重置記憶體中的響應式數據
      Object.assign(profile, initProfile());
    }

    async function logout() {
      try {
        await request.Auth.logout();
      } catch (e) {
        logApiError(e, "Auth_Logout");
      } finally {
        clearSession();
        alert("成功登出");
      }
    }

    const isLogin = computed(() => !!profile.id);
    const isFinish = computed(() => !!profile.addr);

    return {
      initAuth,
      logout,
      clearSession,
      isLogin,
      isFinish,
      profile,
    };
  },

  // pinia-plugin-persistedstate 配置區
  // 插件自動協助：當 profile 改變時，自動同步到 localStorage；頁面重整時，從 localStorage 自動讀回 profile。
  {
    persist: {
      key: "auth", // 存儲在 localStorage 的鍵名
      storage: localStorage, // 存儲媒介
      pick: ["profile"], // 指定「只有」profile 欄位需要被持久化
    },
  },
);
