/**
 * @description 彙整api routes
 */
const Router = require("@koa/router");

const test = require("./test");
const app = require("./app");

const router = new Router({
  prefix: "/api",
});

router.use(app.routes());
router.use(test.routes());

module.exports = router;
