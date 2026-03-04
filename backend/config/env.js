/**
 * @description 環境變量
 */

const NODE_ENV = process.env.NODE_ENV;

module.exports = {
  NODE_ENV,
  isDev: NODE_ENV === "dev",
  isStaging: NODE_ENV === "staging",
  isProd: NODE_ENV === "prod",
};
