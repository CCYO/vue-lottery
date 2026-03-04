/** db/mysql/_sync.js
 *
 */

const { _seq } = require("./model");
const { logger } = require("../../utils");

const alter = true;
const force = false;

const sync = async () => {
  const component_name = "db.mysql._sync";
  try {
    await _seq.sync({
      force, // 危險操作：刪除並重建表
      alter, // 根據模型變動修改表結構
    });

    logger.info(
      {
        component_name,
        event: "EXEC_SUCCESS",
        mode: (alter && "ALTER") || "FORCE",
      },
      "Sequelize Schema Sync: 資料庫同步完成",
    );

    // 延遲一點點確保日誌已寫入 stdout (Pino 非同步特性)
    setTimeout(() => process.exit(0), 100);
  } catch (error) {
    logger.error(
      {
        component_name,
        event: "CRASH",
        error_msg: error.message,
        stack: error.stack,
      },
      "Sequelize Schema Sync: 資料庫同步失敗",
    );

    setTimeout(() => process.exit(1), 100);
  }
};

sync();
