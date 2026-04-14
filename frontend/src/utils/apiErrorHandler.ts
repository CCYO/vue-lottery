/** src/utils/apiErrorHandler.ts
 *
 */

/** src/utils/apiErrorHandler.ts */
import type { BuildApiErrorOptions, ApiError } from "@/types/http";

/** 規格化 API 錯誤響應的基礎工廠 */
export const buildApiError = ({
  status,
  data,
  defaultErrno,
}: BuildApiErrorOptions): ApiError => {
  const getFallbackMessage = () => {
    if (defaultErrno === -3 && typeof data === "string")
      return "伺服器響應格式錯誤 (Nginx/WAF)";
    if (defaultErrno === -2)
      return import.meta.server ? "內網連線失敗" : "網路連線異常";
    if (defaultErrno === -1) return "前端執行異常 (Client Crash)";
    return "Api Error";
  };

  return {
    status,
    errno: data?.errno ?? defaultErrno,
    message: data?.message ?? getFallbackMessage(),
    forceLogout: data?.forceLogout || status === 401,
    requestId:
      data?.requestId ?? (defaultErrno === -1 ? "CLIENT_ERROR" : "N/A"),
  };
};

/** 專供給 runSafe (Client Crash) 使用的快速捷徑 */
export const buildClientError = (e: any): ApiError =>
  buildApiError({
    status: 0,
    data: { message: e?.message },
    defaultErrno: -1,
  });
