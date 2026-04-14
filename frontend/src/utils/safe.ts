/** src/utils/safe.ts
 *
 */

import type { ApiError } from "@/types/http";

import { buildClientError } from "@/utils/apiErrorHandler";

export async function runSafe(promise: Promise<any>) {
  let data = null;
  let error = null;
  console.log(666);
  try {
    data = await promise;
  } catch (e: any) {
    // [ 重要 ] SSR 階段的 navigateTo，拋出內部 Redirect Error 觸發 302，上層代碼也因此被截停。
    if (e?.__nuxt_redirect) throw e;

    // e 具備 errno，說明是 api.ts 拋出的規格化錯誤，直接透傳
    if (e?.errno) {
      return [null, e as ApiError];
    }

    // 否則，使用工具函式將其轉化為 errno: -1 的規格化錯誤
    return [null, buildClientError(e)];
  }

  return [data, error];
}
