/** src/types/nuxt.d.ts
 *
 * types/
 *  ├── nuxt.d.ts      # 【框架擴充層】擴充 Nuxt/Vue 內部的定義 (不可自動引入)
 *  ├── api.ts         # 【業務數據層】定義後端回傳的 Data 結構 (UserProfile 等)
 *  └── http.ts        # 【協議基礎層】定義請求工具的形狀 (CustomApi, StandardResponse)
 */

import { CustomApi } from "./http";

declare module "ofetch" {
  interface FetchOptions {
    /** 是否靜默處理錯誤（不跳出全域 Toast/Alert） */
    slient?: boolean;
  }
}

declare module "#app" {
  interface NuxtApp {
    $api: CustomApi;
  }
}

declare module "@vue/runtime-core" {
  interface ComponentCustomProperties {
    $api: CustomApi;
  }
}

export {}; // 確保這是一個模組
