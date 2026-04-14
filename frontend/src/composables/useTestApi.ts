// src/composables/useAuthApi.ts

import type { TestApiModule } from "@/types/api";

const API = {
  PANIC: "/api/test/panic",
  NOT_FOUND: "/api/test/not_found",
} as const;

export const useTestApi = (): TestApiModule => {
  const { $api } = useNuxtApp();

  return {
    panic: (opts) => {
      console.log(7877);
      return $api.get(API.PANIC, opts);
    },
    notFound: (opts) => $api.get(API.NOT_FOUND, opts),
  };
};
