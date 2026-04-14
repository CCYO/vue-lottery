/** src/stores/error.ts
 *
 */

import type { ApiError } from "@/types/http";

function initState(): ApiError {
  return {
    status: 200,
    errno: 0,
    message: "",
    forceLogout: false,
    requestId: "N/A",
  };
}

export const useErrorStore = defineStore("api_error", () => {
  const state = reactive<ApiError>(initState());

  function setError(err: ApiError) {
    Object.assign(state, err);
  }

  function clearError() {
    Object.assign(state, initState());
  }

  // 計算屬性：方便 UI 判斷目前是否有錯誤發生
  const hasError = computed(() => state.errno !== 0);

  return {
    state,
    ...toRefs(state),
    setError,
    clearError,
    hasError,
  };
});
