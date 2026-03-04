// db/mysql/models/Line.js

const seq = require("../seq");
const { STRING, UUID, UUIDV4, DATE } = require("../_types");

const tableName = "Line";

const fields = {
  id: {
    type: UUID,
    defaultValue: UUIDV4,
    primaryKey: true,
    allowNull: false,
  },
  sub: {
    type: STRING,
    unique: true,
    allowNull: false,
    comment: "LINE 提供的外部使用者 ID",
  },
  encrypted_at: {
    type: STRING(1024),
    comment: "LINE AT Token (已加密)",
  },
  at_exp_at: {
    type: DATE,
    comment: "'LINE AT Token 的過期時間",
  },
  encrypted_rt: {
    type: STRING(1024),
    comment: "LINE Refresh Token (需加密)",
  },
  rt_exp_at: {
    type: DATE,
    comment: "LINE Refresh Token 的過期時間",
  },
  email: {
    type: STRING,
    comment: "LINE 提供的 Email",
  },
  picture: {
    type: STRING,
    validate: {
      isUrl: true,
    },
  },
  name: {
    type: STRING,
    allowNull: false,
    comment: "LINE 提供的 name",
  },
};

const options = { tableName, paranoid: true, underscored: true };

/* Exports ---- */
module.exports = seq.define(tableName, fields, options);
