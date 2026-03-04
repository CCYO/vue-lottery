/** src/stores/test.ts
 *
 */

import { defineStore } from "pinia";
import { reactive } from "vue";
import { request, logApiError, info } from "../utils";

const initState = () => ({
  a: "A",
});

export const useTestStore = defineStore("test", () => {
  const state = reactive(initState());

  async function panic() {
    try {
      const responseData = await request.Test.panic();
      info("Test Panic", responseData);
    } catch (e) {
      logApiError(e, "Test");
    }
  }

  async function notFound() {
    try {
      const responseData = await request.Test.notFound();
      info("Test NotFound", responseData);
    } catch (e) {
      logApiError(e, "Test");
    }
  }

  return {
    state,
    panic,
    notFound,
  };
});
