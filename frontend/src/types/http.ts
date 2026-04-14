/** src/types/http.ts
 *
 * types/
 *  ├── nuxt.d.ts      # 【框架擴充層】擴充 Nuxt/Vue 內部的定義 (不可自動引入)
 *  ├── api.ts         # 【業務數據層】定義後端回傳的 Data 結構 (UserProfile 等)
 *  └── http.ts        # 【協議基礎層】定義請求工具的形狀 (CustomApi, StandardResponse)
 */

import type { NitroFetchRequest, NitroFetchOptions } from "nitropack";

/** 成功響應模型 (對應後端 SuccModel) */
export interface SuccResponse<T = any> {
  errno: 0; // 成功時 errno 必為 0
  message?: string;
  data: T; // 成功時必有數據
  requestId: string; // 後端 globalMiddleware 統一附加
}

/** 錯誤響應模型 (對應後端 ErrModel) */
export interface ErrResponse {
  errno: number; // 錯誤碼 (非 0)
  message: string; // 錯誤訊息
  forceLogout?: boolean; // 選項屬性
  requestId: string; // 必有，用於追蹤日誌
}

/** 綜合響應 (給插件攔截器使用) */
export type StandardResponse<T = any> = SuccResponse<T> | ErrResponse;

/** 定義系統預設錯誤碼 */
export type SystemErrno =
  | -1 // 前端邏輯/代碼崩潰 (Client Side Crash)
  | -2 // 網路層/連線錯誤 (Network/Request Error)
  | -3; // 協議/格式解析錯誤 (Protocol/Response Parsing Error)

/** API 總體錯誤碼：系統預設碼 + 後端業務碼(number) */
export type ApiErrno = SystemErrno | number;

/** buildApiError 工廠函數的輸入參數規範 */
export interface BuildApiErrorOptions {
  status: number;
  data: any;
  defaultErrno: SystemErrno;
}

/** 攔截器使用的錯誤物件結構 */
export interface ApiError {
  status: number;
  errno: ApiErrno; // 使用規範後的型別
  message: string;
  forceLogout: boolean;
  requestId: string;
}

/** 通用的 Fetch 選項 */
export type AnyFetchOptions = NitroFetchOptions<NitroFetchRequest>;

/** 仿 Axios 的 API 實例介面 */
export interface CustomApi {
  get<T>(url: NitroFetchRequest, opts?: AnyFetchOptions): Promise<T>;
  post<T>(
    url: NitroFetchRequest,
    body?: any,
    opts?: AnyFetchOptions,
  ): Promise<T>;
  put<T>(
    url: NitroFetchRequest,
    body?: any,
    opts?: AnyFetchOptions,
  ): Promise<T>;
  delete<T>(url: NitroFetchRequest, opts?: AnyFetchOptions): Promise<T>;
}
