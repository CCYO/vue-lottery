// middleware/responseErrorHandler.js

const { v4: uuidv4 } = require("uuid");
const { Diagnostics, authHelper } = require("../utils");

/* CONSTANT   ----------------------------------------------------------------------------- */
const API_PREFIX = "/api";
const ERROR_INFO_PAGE_URL = "/errInfo";

const {
  getStandardError,
  ServiceLayerProcessError,
  ERR_CODES,
  ErrModel,
  tracer,
} = Diagnostics;

const { clearAppSession } = authHelper;

/**
 * 請求診斷上下文管理器
 * 負責在 Koa 狀態中設置和獲取 Request ID。
 */
const _diagnosticContext = {
  setId: function (ctx) {
    // 設置請求 ID 命名空間
    ctx.state._ = {
      // 使用 UUID 簡化版
      requestId: uuidv4().substring(0, 12).toUpperCase(),
    };
  },
  getId: function (ctx) {
    return ctx.state._?.requestId || "N/A";
  },
};

/**
 * 重定向到錯誤資訊頁面
 * 建立一個安全編碼的 URL，並設置 302 狀態碼。
 * @param {object} ctx - Koa Context 物件
 * @param {SystemError} finalError - 最終處理後的 SystemError 實例
 */
function _redirectToErrorPage(ctx, finalError) {
  // 獲取診斷資訊
  const requestId = _diagnosticContext.getId(ctx);
  const errno = finalError.errno;

  // 使用 URL API 確保 Query 參數安全編碼
  const redirectUrl = new URL(ERROR_INFO_PAGE_URL, ctx.origin);
  redirectUrl.searchParams.set("error_id", requestId);
  redirectUrl.searchParams.set("errno", errno);

  ctx.status = 302;
  // 範例輸出 Location Header: /${ERROR_INFO_PAGE_URL}?${key}=${val}&...
  ctx.redirect(redirectUrl.pathname + redirectUrl.search);
}

async function notFound(ctx) {
  if (ctx.status === 404) {
    throw new ServiceLayerProcessError(
      "The requested resource was not found on this server.",
      ERR_CODES.SYSTEM.ROUTE_NOT_FOUND,
      {
        identity: {
          flow_stage: "ROUTING_FALLBACK",
          component_name: "RootRouter",
        },
        context: {
          method: ctx.method,
          url: ctx.url,
        },
      },
    );
  }
}

module.exports = {
  notFound,
  globalMiddleware,
};

/**
 * 全局錯誤捕獲中間件 (Global Error Middleware)
 * 負責生成 Request ID、捕獲所有未處理的異常，並根據請求類型響應錯誤。
 * @param {object} ctx - Koa Context 物件
 * @param {function} next - 下一個中間件
 */
async function globalMiddleware(ctx, next) {
  try {
    _diagnosticContext.setId(ctx);
    await next();
  } catch (err) {
    const { finalError } = getStandardError(err);

    if (finalError.forceLogout || finalError.httpStatus === 401) {
      clearAppSession(ctx);
    }

    // 設置響應狀態碼
    ctx.status = finalError.httpStatus;

    if (ctx.status !== 401) {
      // 觸發日誌紀錄
      ctx.app.emit("error", finalError, ctx);
    } else {
      tracer.emitTrace(finalError);
    }

    // 判斷響應類型
    const isApiRequest = ctx.url.startsWith(API_PREFIX);
    const expectsJson = isApiRequest || ctx.accepts("json"); // 檢查 Accept Header 是否期待 JSON

    // 根據響應類型提供響應格式
    if (expectsJson) {
      // API 請求：返回 JSON 格式的錯誤
      ctx.type = "application/json";
      const responseBody = ErrModel.fromSystemError(finalError);
      responseBody.requestId = _diagnosticContext.getId(ctx);
      ctx.body = responseBody;
    } else {
      // 頁面請求：重定向到錯誤提示頁
      _redirectToErrorPage(ctx, finalError);
    }
    // 確保響應被送出 ( catch 區塊的總結尾)
    return;
  }
}
