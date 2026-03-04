/**
 * @description
 */
/* NPM        ----------------------------------------------------------------------------- */
const Router = require("@koa/router");
const { Diagnostics } = require("../../utils");

const { SystemError } = Diagnostics;

const router = new Router({
  prefix: "/test",
});

router.post("/env", async (ctx) => {
  ctx.body = "env";
});

router.get("/panic", async (ctx) => {
  throw new SystemError();
});

module.exports = router;
