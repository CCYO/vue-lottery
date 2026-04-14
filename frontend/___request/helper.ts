/** src/utils/request/helpers.ts
 *
 */

import { type EnhancedError } from "@/types/api";

/**
 * 【型別謂語函式】(Type Predicate Function)
 * 作用：在 Catch 區塊中，將未知型別的 e 「精煉」為我們自定義的 EnhancedError 型別。
 * 語法：e is EnhancedError (這是關鍵，告訴編譯器：若回傳 true，e 就等於 EnhancedError)
 */
export function isApiError(e: unknown): e is EnhancedError {
  return !!(e && typeof e === "object" && "_isAxiosError" in e);
}
