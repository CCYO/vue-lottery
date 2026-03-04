// /utils/error-handling/index.js

const {
  SystemError,
  ExternalAPIError,
  CachePersistenceError,
  ServiceLayerProcessError,
  TraceEventPayload,
  UnknownError,
  SyntheticSourceError,
} = require("./classes");

const ERR_CODES = require("./codes");
const { ERR_CONFIGS, ERR_REGISTRY } = require("./configs");
const { logErrorHandler, logTraceHandler } = require("./log-handler");
const { ErrModel, SuccModel } = require("./response-models/index");
const { getStandardError } = require("./error-transformer");

const { AboutMeta } = require("./helper");

const { als, tracer } = require("./als");

module.exports = {
  // 核心錯誤 class
  SystemError,
  ExternalAPIError,
  CachePersistenceError,
  ServiceLayerProcessError,
  UnknownError,
  SyntheticSourceError,

  // 追蹤事件 class
  TraceEventPayload,
  tracer,
  als,

  // 錯誤資訊的命名空間與配置
  ERR_CODES,
  ERR_CONFIGS,
  ERR_REGISTRY,

  // 輔助函數: 將錯誤標準化
  AboutMeta,
  getStandardError,

  // 日誌處理: 由 app.on 事件綁定
  logErrorHandler,
  logTraceHandler,

  // 組裝響應: 用於 Controller/Middleware 層
  ErrModel,
  SuccModel,
};
