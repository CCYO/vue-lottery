// db/mysql/model/Lottery.js

/**
 * 抽獎結果模型，紀錄每個使用者的抽獎參與和結果。
 */

const seq = require("../seq");

const { DATE, UUID, UUIDV4 } = require("../_types");

const tableName = "Lottery";

const fields = {
  id: {
    type: UUID,
    defaultValue: UUIDV4,
    primaryKey: true,
    allowNull: false,
  },
  user_id: {
    type: UUID,
    unique: true,
    allowNull: false,
  },
  award_id: {
    type: UUID,
  },
  prize_code: {
    type: UUID,
    unique: true,
    comment: "兌換序號",
  },
  redeemed_at: {
    type: DATE,
    comment: "兌換日期",
  },
};

const options = {
  tableName,
  paranoid: true,
  underscored: true,
};

/* Exports ---- */
module.exports = seq.define(tableName, fields, options);
