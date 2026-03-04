const seq = require("../seq");
const { UUID } = require("../_types");

const tableName = "UserIdentityLink";

const fields = {
  user_id: {
    type: UUID,
    allowNull: false,
    primaryKey: true,
  },
  line_id: {
    type: UUID,
    unique: true,
    allowNull: false,
  },
  // 預留的未來擴充欄位：
  // google_id: {
  //     type: UUID,
  //     allowNull: true,
  //     unique: true,
  // },
};

const options = { tableName, underscored: true };

/* Exports ---- */
module.exports = seq.define(tableName, fields, options);
