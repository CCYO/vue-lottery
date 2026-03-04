// db/mysql/seq.js

//* _Modules
const { MYSQL } = require("../../_config");
const { logger } = require("../../utils");

//* NPM
const { Sequelize } = require("sequelize");
const cls = require("cls-hooked");
const namespace = cls.createNamespace("seq-namespace");

//* Constant
const { password, ...DB_CONFIG } = MYSQL;
const component_name = "db.mysql.seq";

//* Runtime
Sequelize.useCLS(namespace);

const seq = new Sequelize({ ...MYSQL, logging: false });

seq
  .authenticate()
  .then(async () => {
    logger.info(
      {
        component_name,
        event: "STARTUP",
        ...DB_CONFIG,
      },
      "Sequelize: DB 連線成功",
    );
  })
  .catch((error) => {
    logger.fatal(
      {
        component_name,
        event: "CRASH",
        error_msg: error.message,
        ...DB_CONFIG,
      },
      "Sequelize: DB 連線失敗",
    );
    throw error;
  });

module.exports = seq;
