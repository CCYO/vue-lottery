/** src/stores/auth.ts
 *
 */

const initProfile = () => ({
  user_id: undefined,
  email: undefined,
  nickname: undefined,
  avatar: undefined,
  addr: undefined,
  age: undefined,
});

export const useAuthStore = defineStore(
  "auth",
  () => {
    const authApi = useAuthApi();

    // Auth 身份數據
    const profile = reactive(initProfile());

    // 身份初始化
    async function updateAuth() {
      const userProfile = await authApi.getProfile();
      Object.assign(profile, userProfile);
      return profile;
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
        await authApi.logout();
      } finally {
        clearSession();
        await navigateTo({
          path: "/Auth",
          query: {
            // TODO: Auth 頁面 onMounted 時讀取此值
            message: "成功登出！",
            // 保留原本的重導向邏輯
            // redirect: useRouter().currentRoute.value.fullPath,
          },
        });
      }
    }

    const isLogin = computed(() => !!profile.user_id);
    const isFinish = computed(() => !!profile.addr);

    return {
      updateAuth,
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
    persist: true, // 簡化寫法，稍後我們會處理持久化插件
    // persist: {
    //   key: "auth", // 存儲在 localStorage 的鍵名
    //   storage: localStorage, // 存儲媒介
    //   pick: ["profile"], // 指定「只有」profile 欄位需要被持久化
    // },
  },
);
