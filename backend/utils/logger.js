// utils/logger.js

const { ENV } = require("../config");

const pino = require("pino");

// 根據環境配置 Pino
const logger = pino({
  // 設置日誌級別：生產環境為 info，開發環境為 debug
  // - trace < debug < info < warn < error < fatal
  level: ENV.isProd ? "info" : "debug",
  // 設置基礎屬性，讓每條日誌都帶有應用程式名稱
  base: {
    pid: process.pid,
    appName: process.env.APP_NAME || "Vue-Monorepo",
  },
  formatters: {
    // label 表示 logger.[log] 的 log 類型(ex: console.warn ---> label 就是 warn )
    level: (label) => ({ level: label.toUpperCase() }), // 將級別轉為大寫
  },
  // 開發環境使用 pino-pretty 進行美化
  transport: ENV.isProd
    ? undefined
    : {
        target: "pino-pretty",
        options: {
          colorize: true,
          translateTime: "SYS:yyyy-mm-dd HH:MM:ss",
          ignore: "pid,hostname,appName",
        },
      },
});

module.exports = logger;
