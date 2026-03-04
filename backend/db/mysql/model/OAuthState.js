// db/mysql/models/OAuthSate.js

const seq = require("../seq");
const { STRING, DATE } = require("../_types");

const tableName = "OAuthSate";

const fields = {
  state: {
    type: STRING(32),
    primaryKey: true,
    allowNull: false,
    comment: "防範 CSRF 的隨機狀態碼 (Hex 32 chars)",
  },
  exp_at: {
    type: DATE,
    allowNull: false,
    comment: "'LINE STATE 的過期時間",
  },
  target_page: {
    type: STRING,
    allowNull: true,
    comment: "授權成功後，引導前端轉址的目標",
  },
};

const options = {
  tableName,
  paranoid: false,
  underscored: true,
  indexes: [
    { fields: ["exp_at"] }, // 為定時清理優化
  ],
};

/* Exports ---- */
module.exports = seq.define(tableName, fields, options);
