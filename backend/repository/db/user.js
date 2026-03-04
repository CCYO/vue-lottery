/** respository/db/user.js
 *
 */

//* _Modules
const { MySQL } = require("../../db");

//* Constant
const { User } = MySQL;

//* Public

/**
 * 創建一個新的應用程式核心使用者 (User) 實例。
 * 由於 User 模型包含 UUIDV4 作為預設 ID，此處只需執行創建操作。
 * @param {object} [data] - 用於創建用戶的初始數據（可為空）。
 * @returns {Promise<object>} - 返回新創建的 User 實例 (Sequelize Instance)。
 */
async function create(data = {}, options) {
  return await User.create(data, options);
}

async function findOne(options) {
  // instance
  return await User.findOne(options);
}

//* Exports
module.exports = {
  create,
  findOne,

  // TODO ---------- 忽略下方

  findByPk,
};

/**
 * 根據 User ID 取出 User 用戶的資訊。
 *
 * @param {string} id - User 的主鍵 ID。
 * @param {object} [options] - Sequelize 查詢選項，例如 `transaction`。
 * @returns {Promise<object>} - 返回經過格式化後的使用者資料實例。
 */
async function findByPk(id, options) {
  const instance = await User.findByPk(id, options);
  return instance;
}

// TODO ----
