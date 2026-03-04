// middleware/index.js

// --- _Module ---

const { globalMiddleware, notFound } = require("./global");
const App = require("./app");
const Auth = require("./auth");

// ---- Export
module.exports = {
  App,
  Auth,
  globalMiddleware,
  notFound,
};

// TODO ----
