/** respository/db/userIdentityLink.js
 *
 */

//* _Modules
const { MySQL } = require("../../db");

//* Constant
const { UserIdentityLink } = MySQL;

//* Public

/**
 * 在資料庫中創建新的 UserIdentityLink 紀錄。
 *
 * @param {object} values - 欲寫入的屬性鍵值對 (符合 UserIdentityLink 模型定義)。
 * @param {import('sequelize').CreateOptions} [options={}] - Sequelize 創建操作的配置選項 (如：transaction, lock 等)。
 * @returns {Promise<import('sequelize').Model>} - 返回新創建的 UserIdentityLink 實例。
 * @throws {import('sequelize').ValidationError} - 當數據驗證失敗時拋出。
 * @throws {import('sequelize').UniqueConstraintError} - 當唯一鍵衝突時拋出。
 */
// respository/db/userIdentityLink.js
async function create(values, options) {
  // instance
  return await UserIdentityLink.create(values, options);
}

/**
 * 根據查詢條件查找單個 UserIdentityLink 實例。
 *
 * @param {object} options - Sequelize 查詢條件物件 (e.g., { where: { lineId: '...' } })。
 * @returns {Promise<object | null>} - 返回格式化後的 UserIdentityLink 實例或 null。
 */
async function findOne(options) {
  // instance
  return await UserIdentityLink.findOne(options);
}

//* Exports
module.exports = {
  create,
  findOne,

  // TODO ---------- 忽略下方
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
