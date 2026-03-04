import type { StandardErrorResponse } from "@/types/api";
import { defineStore } from "pinia";
import { reactive, toRefs } from "vue";

function initState() {
  return {
    errno: null,
    message: null,
    forceLogout: false,
    requestId: null,
  };
}

export const useErrorStore = defineStore("error", () => {
  const state = reactive(initState());

  function setError(err: StandardErrorResponse) {
    Object.assign(state, err);
  }

  function clearError() {
    Object.assign(state, initState());
  }

  return {
    state,
    ...toRefs(state),
    setError,
    clearError,
  };
});
