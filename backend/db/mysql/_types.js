// db/mysql/_type.js

// https://sequelize.org/docs/v7/models/data-types/
const { DataTypes } = require("sequelize");

module.exports = {
  STRING: DataTypes.STRING,
  // TEXT: DataTypes.TEXT,
  INTEGER: DataTypes.INTEGER,
  // BOO: DataTypes.BOOLEAN,
  DATE: DataTypes.DATE,
  UUID: DataTypes.UUID,
  UUIDV4: DataTypes.UUIDV4,
};
