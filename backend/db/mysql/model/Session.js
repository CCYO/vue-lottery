// db/mysql/models/Session.js

/**
 * @description 核心使用者模型，所有業務邏輯都將圍繞這個 App User ID 展開。
 */

const seq = require("../seq");
const { STRING, UUID, UUIDV4, INTEGER, DATE } = require("../_types");

const tableName = "Session";

const fields = {
  id: {
    type: UUID,
    defaultValue: UUIDV4,
    primaryKey: true,
    allowNull: false,
  },
  user_id: {
    type: UUID,
    allowNull: false,
    unique: true, // 單設備限制
  },
  version: {
    type: UUID,
    allowNull: false,
  },
  exp_at: {
    type: DATE,
    allowNull: false,
  },
};

const options = {
  tableName,
  paranoid: false,
  underscored: true,
  // 建立高性能聯合索引
  indexes: [
    {
      name: "idx_session_validation",
      unique: false, // 因為 user 有 unique，此處索引不需再 unique，而是純粹為了查詢加速
      fields: ["user_id", "version", "exp_at"],
    },
  ],
};

/* Exports ---- */

module.exports = seq.define(tableName, fields, options);
