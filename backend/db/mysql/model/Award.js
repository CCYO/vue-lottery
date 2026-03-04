// db/mysql/model/Award.js

/**
 * 獎項定義模型，紀錄獎項名稱和庫存數量。
 */

const seq = require("../seq");
const { STRING, INTEGER, UUID, UUIDV4 } = require("../_types");

const tableName = "Award";

const fields = {
  id: {
    type: UUID,
    defaultValue: UUIDV4,
    primaryKey: true,
    allowNull: false,
  },
  name: {
    type: STRING,
    allowNull: false,
  },
  count: {
    type: INTEGER,
    allowNull: false,
    defaultValue: 1,
  },
};

const options = {
  tableName,
  paranoid: true,
  underscored: true,
};

/* Exports ---- */
module.exports = seq.define(tableName, fields, options);
