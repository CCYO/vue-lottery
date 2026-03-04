// router/api/app.js

/* _Modules ---- */

const Middleware = require("../../middleware");
const C = require("../../controller");
const { Diagnostics } = require("../../utils");

/* CONSTANT ---- */

const { App } = Middleware;
const { SuccModel } = Diagnostics;
const { auth: C_Auth } = C;

/* NODE.JS ---- */

/* NPM ---- */

const Router = require("@koa/router");

/* Public ---- */

const router = new Router({ prefix: "/app" });

/* RUNTIME ---- */

/**
 * [GET] /api/app/me
 * 職責：獲取當前登入使用者的設定檔 (Profile)。
 * 安全：受 apiAuth 中間件保護，若 Token 進入緩衝期將自動執行無感刷新。
 * 應用：Vue 前端路由守衛或 App 初始化時，用於同步使用者登入狀態。
 */
router.get("/me", App.apiAuth, async (ctx) => {
  const profile = ctx.state._profile;
  ctx.body = new SuccModel(profile);
  return;
});

router.get("/logout", C_Auth.logout);

/* EXPORT ---- */

module.exports = router;

// TODO ---
