// app.js

// --- Config ---
const { ENV } = require("./config");

// --- Utils ---
const { Diagnostics } = require("./utils");

// --- _Module ---
const Middleware = require("./middleware");
const router = require("./router");

// --- NPM ---
const Koa = require("koa");
const SourceMap = require("source-map-support");

// --- CONSTANT ---
const app = new Koa();
const { globalMiddleware, notFound } = Middleware;
const { logErrorHandler, logTraceHandler, als, tracer } = Diagnostics;

// --- RUNTIME ---

// 初始化 Tracer：確保即使沒有 HTTP 請求，Tracer 也能找到 app 來發送 emit('trace')
tracer.init(app);

// 資料庫連線、初始化
require("./db");

// 支援sourcemap
SourceMap.install();

// 告訴 Koa 信任代理伺服器傳來的標頭 (例如 X-Forwarded-Proto)。
// 當 X-Forwarded-Proto: https 時，Koa 的 ctx.secure 會回傳 true。
app.proxy = true;

// 將當前請求 ctx 存入非同步的獨立儲存空間
app.use(async (ctx, next) => {
  await als.run({ ctx }, async () => await next());
});

// 全局錯誤處理
app.use(globalMiddleware);

if (!ENV.isProd) {
  //  打印每一次的request與response
  app.use(require("koa-logger")());

  //  針對JSON類型的response，提高可讀性
  app.use(require("koa-json")());
}

// 處理非 multipart/form-data 的請求體
app.use(
  require("koa-bodyparser")({
    enableTypes: ["json", "form", "text"],
  }),
);

// ROUTER
app.use(router.routes(), router.allowedMethods());
app.use(notFound);

// 日誌處理：應用程式錯誤 & 系統錯誤/異常
app.on("error", logErrorHandler);

// 日誌處理：應用程式警告/非中斷性事件
app.on("trace", logTraceHandler);

module.exports = app;
