// service/index.js

const Auth = require("./auth");
const OAuth = require("./oauth");
const Cache = require("./cache");
const DB = require("./db");

/* Exports ---- */

module.exports = {
  DB,
  Cache,
  OAuth,
  Auth,
};
