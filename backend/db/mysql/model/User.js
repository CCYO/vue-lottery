// db/mysql/models/User.js

/**
 * @description 核心使用者模型，所有業務邏輯都將圍繞這個 App User ID 展開。
 */

const seq = require("../seq");
const { STRING, UUID, UUIDV4, INTEGER } = require("../_types");

const tableName = "User";

const fields = {
  id: {
    type: UUID,
    defaultValue: UUIDV4,
    primaryKey: true,
    allowNull: false,
  },
  password: {
    type: STRING,
  },
  email: {
    type: STRING,
    unique: true,
  },
  nickname: {
    type: STRING,
    unique: true,
  },
  age: {
    type: INTEGER,
  },
  addr: {
    type: STRING,
  },
  avatar: {
    type: STRING,
    validate: {
      isUrl: true,
    },
  },
  primary_type: {
    type: STRING,
    allowNull: true,
    defaultValue: "line_id",
    comment: "指名主要的憑證服務，只能設置 `${OauthType}_id`，ex: line_id",
  },
};

const options = {
  tableName,
  paranoid: true,
  underscored: true,
};

/* Exports ---- */

module.exports = seq.define(tableName, fields, options);
