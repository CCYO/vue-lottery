// src/utils/request/auth.ts

import { type StandardApiResponse, type UserProfile } from "@/types/api";
// import api from "./_x_api";

const API = {
  PROFILE: "/api/app/me",
  LOGOUT: "/api/app/logout",
};

async function getMe(
  customConfig = {},
): Promise<StandardApiResponse<UserProfile>> {
  const response = await api.get(API.PROFILE, customConfig);
  const { errno, data } = response.data;
  return data;
}

async function logout(): Promise<true> {
  const response = await api.get(API.LOGOUT);
  return true;
}

export default { getMe, logout };
