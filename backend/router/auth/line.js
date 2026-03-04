/** router/auth/line.js
 *
 */

//* _Modules
const Middleware = require("../../middleware");
const C = require("../../controller");

//* NPM
const Router = require("@koa/router");

//* CONSTANT
const { App, Auth } = Middleware;
const { line: C_Line } = C;

//* Public

const router = new Router({ prefix: "/line" });

/**
 * [端點職責] LINE OAuth 2.0 授權發起端點
 * - 未登入：導向 LINE 授權頁面。
 * - 已登入：通過 Session 校驗，導向業務目標頁。
 */
router.get("/authz", App.guest, C_Line.redirectToOAuth);

/**
 * [端點職責] LINE OAuth 2.0 授權回調接收端點
 * 請比照前一個 router 鍊補充註釋
 */
router.get(
  "/authz_callback",
  Auth.Line.validateCallback,
  C_Line.exchangeCodeForLogin,
);

// TODO ---------- 忽略下方

// LINE Webhook
router.post("/webhook", async (ctx) => {
  ctx.body = "測試ok";
});

/* EXPORT ---- */

module.exports = router;
