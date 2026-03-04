/** respository/db/session.js
 *
 */

//* _Modules
const { MySQL } = require("../../db");

//* Constant
const { Session } = MySQL;

//* Public

async function findOne(options) {
  // instance
  return await Session.findOne(options);
}

async function create(values, options = {}) {
  // instance
  return await Session.create(values, options);
}

async function destory(options) {
  return await Session.destroy(options);
}

//* Exports
module.exports = {
  findOne,
  create,
  destory,

  // TODO ------------------------ 忽略下方
};

/**
 * [Repository] 建立或更新 User 與 OAuth 憑證之間的身份聯結。
 * 這是實現多重身份驗證和帳號整合的基礎。
 *
 * @param {object} data - 包含 line_id 和 user_id 的資料物件。
 * @param {object} options - Sequelize 查詢選項。
 * @returns {Promise<[UserIdentityLink, boolean]>} - 返回實例和布林值 (是否為 CREATE)。
 */
async function upsert(data, options) {
  const [instance, isCreated] = await UserIdentityLink.upsert(data, options);
  return [instance, isCreated];
}
