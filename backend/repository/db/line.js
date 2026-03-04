/** respository/db/line.js
 *
 */

//* _Modules
const { MySQL } = require("../../db");

//* Constant
const { Line } = MySQL;

//* Public

async function findOne(options) {
  // instance
  return await Line.findOne(options);
}

async function create(values, options = {}) {
  // instance
  return await Line.create(values, options);
}

//* Exports
module.exports = {
  findOne,
  create,

  // TODO ---------- 忽略下方
};

async function update(datas, options) {
  const [affectedRows] = await Line.update(datas, options);
  return affectedRows;
}

/**
 * 根據 User ID (或 LineCredential ID) 取出 LINE 用戶的資訊。
 *
 * @param {string} id - LineCredential 的主鍵 ID。
 * @param {object} [options] - Sequelize 查詢選項，例如 `transaction`。
 * @returns {Promise<object>} - 返回經過格式化後的使用者資料實例 (LineCredential)。
 */
async function findByPk(id, options) {
  const instance = await Line.findByPk(id, options);
  return instance;
}

/**
 * 執行 LINE 用戶資料原子性地「更新或插入」(Upsert) 操作。
 * 必須明確指定 `where` 條件，以 LINE 提供的唯一識別碼( id 或 sub )作為判斷依據。
 *
 * @param {object} datas - 待寫入的用戶資料物件。
 * @param {object} [options] - Sequelize 寫入選項，例如 `transaction`、`fields` 等。
 * @returns {Promise<object>} - 返回物件，包含格式化後的 LineCredential 實例 (`json`) 和是否為新創建 (`isCreate`)。
 */
async function upsert(datas, options) {
  const [instance, isCreate] = await Line.upsert(datas, options);
  return [instance, isCreate];
}
