// router/auth/index.js

/* _Module ---- */

const line = require("./line");

/* Constant ---- */

/* NPM ---- */

const Router = require("@koa/router");

/* Public ---- */

const router = new Router({
  prefix: "/auth",
});

/* Runtime ---- */

router.use(line.routes());

/* Export ---- */

module.exports = router;
