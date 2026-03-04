import { defineStore } from "pinia";
import { reactive } from "vue";

const initProfile = () => ({
  user_id: undefined,
  email: undefined,
  name: undefined,
  picture: undefined,
});

// 後端 LINE 授權的相對路徑
const REDIRECT_API = "/auth/line/authZ";

/**
 * 啟動（Initiate）Line 外部授權流程。
 * 將使用者重導向至後端 Line 授權的起點 URL。
 * @param redirectTo 授權成功後，後端最終應將前端重導向的目標路由。預設為 '/home'。
 */
export const useLineStore = defineStore("line", () => {
  const userInfo = reactive(initProfile());
  let x = "/home";
  function initAuth(redirectTo = x): void {
    // 配合 location.origin 當前域名的絕對 URL，構建完整 URL 實例。
    let authorizationURL = new URL(REDIRECT_API, window.location.origin);
    try {
      // URLSearchParams 介面會安全地添加查詢參數，自動對 target_page 的值進行 encodeURIComponent 處理。
      authorizationURL.searchParams.set("target_page", redirectTo);
    } catch (error) {
      console.error("URL 構建失敗，將使用預設路徑:", error);
      authorizationURL.searchParams.set("target_page", "/home");
    }
    // 使用 replace 跳轉，避免在歷史記錄中留下當前頁面
    location.replace(authorizationURL.href);
    return;
  }

  return {
    initAuth,
    userInfo,
  };
});
