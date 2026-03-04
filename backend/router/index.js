/**
 * @description 彙整routes
 */

//* _Module
const { ENV } = require("../config");

const api = require("./api");
const auth = require("./auth");

//* NPM
let Router = require("@koa/router");

//* Constant
const router = new Router();

// --- Runtime ---

if (!ENV.isProd) {
  // 會自動處理 HEAD 請求
  router.get("/wait-on", async (ctx) => {
    ctx.status = 200;
    // 如果是 GET 請求會發送，HEAD 請求會忽略
    ctx.body = "OK";
  });
}
router.get("/env", async (ctx) => {
  ctx.body = ENV.NODE_ENV;
});

router.use(auth.routes());
router.use(api.routes());

// --- Export ---
module.exports = router;
