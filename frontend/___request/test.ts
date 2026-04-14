// src/utils/request/test.ts

import { type StandardApiResponse } from "@/types/api";
import api from "./_x_api";

const API = {
  PANIC: "/api/test/panic",
  NOT_FOUND: "/api/test/not_found",
};

async function panic(customConfig = {}): Promise<StandardApiResponse> {
  const { data } = await api.get(API.PANIC, customConfig);
  return data;
}

async function notFound(customConfig = {}): Promise<StandardApiResponse> {
  const { data } = await api.get(API.NOT_FOUND, customConfig);
  return data;
}

export default { panic, notFound };
