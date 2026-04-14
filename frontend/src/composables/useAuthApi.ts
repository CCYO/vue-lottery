// src/composables/useAuthApi.ts

import type { AuthApiModule } from "@/types/api";

const API = {
  PROFILE: "/api/app/me",
  LOGOUT: "/api/app/logout",
} as const;

export const useAuthApi = (): AuthApiModule => {
  const { $api } = useNuxtApp();

  return {
    getProfile: (opts) => $api.get(API.PROFILE, opts),
    logout: (opts) => $api.get(API.LOGOUT, opts),
  };
};
