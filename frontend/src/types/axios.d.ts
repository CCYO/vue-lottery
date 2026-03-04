// src/types/axios.d.ts

import "axios";

declare module "axios" {
  export interface AxiosRequestConfig {
    /** 設置為 true，則忽略 401 錯誤的全局轉址行為 */
    shouldRedirect?: boolean;
    showTip?: boolean;
  }
}
