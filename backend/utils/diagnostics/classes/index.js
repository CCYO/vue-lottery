// utils/diagnosit/classes/index.js

const errors = require("./errors");
const events = require("./events");

module.exports = {
  ...errors,
  ...events,
};
