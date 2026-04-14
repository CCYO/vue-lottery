/** src/types/api.ts
 *
 * types/
 *  ├── nuxt.d.ts      # 【框架擴充層】擴充 Nuxt/Vue 內部的定義 (不可自動引入)
 *  ├── api.ts         # 【業務數據層】定義後端回傳的 Data 結構 (UserProfile 等)
 *  └── http.ts        # 【協議基礎層】定義請求工具的形狀 (CustomApi, StandardResponse)
 */

import type { AnyFetchOptions } from "@/types/http";

/** 用戶個人資料 */
export interface UserProfile {
  user_id: string | undefined;
  email: string | null | undefined;
  nickname: string | undefined;
  avatar: string | undefined;
}

/** Auth 模組的 Composition API 介面定義 */
export interface AuthApiModule {
  getProfile(options?: AnyFetchOptions): Promise<UserProfile>;
  logout(options?: AnyFetchOptions): Promise<any>;
}

/** Test 模組的 Composition API 介面定義 */
export interface TestApiModule {
  panic(options?: AnyFetchOptions): Promise<any>;
  notFound(options?: AnyFetchOptions): Promise<any>;
}
