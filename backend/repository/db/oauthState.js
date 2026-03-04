/** respository/db/oauthState.js
 *
 */

//* _Modules
const { MySQL } = require("../../db");

//* Constant
const { OAuthState } = MySQL;

//* Public

async function create(values, options) {
  return await OAuthState.create(values, options);
}

async function destroy(options) {
  return await OAuthState.destroy(options);
}

module.exports = {
  create,
  destroy,

  // TODO ---------- 忽略下方

  findOne,
};

async function findOne(options) {
  return await OAuthState.findOne(options);
}
