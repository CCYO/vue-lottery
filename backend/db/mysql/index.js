// db/mysql/index.js

module.exports = {
  seq: require("./seq"),
  ...require("./model"),
};
