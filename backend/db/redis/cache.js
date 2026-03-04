/** db/redis/cache.js
 *
 */

//* _Module
const _CONFIG = require("../../_config");
const Lua = require("./lua");
const { logger } = require("../../utils");

//* NPM
const { Redis } = require("ioredis");

//* Constant
const { CACHE } = _CONFIG.REDIS;

const redisStatus = {
  isAvailable: false,
  isFirstConnect: true,
  reconnectCount: 0,
  recoveryCount: 0,
  lastError: null,
};
const component_name = "db.redis";

//* RUNTIME
const store = new Redis(CACHE);

// *---- 處理連線異常
store.on("reconnecting", (delay_ms) => {
  redisStatus.isAvailable = false;
  redisStatus.reconnectCount++;

  if (
    redisStatus.reconnectCount === 1 ||
    redisStatus.reconnectCount % 10 === 0
  ) {
    logger.warn(
      {
        component_name,
        event: "STATUS_CHANGE",
        host: CACHE.host,
        port: CACHE.port,
        reconnect_attempt: redisStatus.reconnectCount,
        delay_ms,
        reason: redisStatus.lastError || "Network Jitter / Socket Error",
      },
      `[Redis] 連線異常: 將於 ${delay_ms}ms 後嘗試第 ${redisStatus.reconnectCount} 次重連`,
    );
  }
});

// *---- 全域錯誤過濾
store.on("error", (err) => {
  const error_msg = err.message || "";
  redisStatus.lastError = error_msg;

  // 由應用端業務層代碼處理錯誤日誌
  const isCommandIssue =
    error_msg.includes("command timed out") || err.name === "ReplyError";

  // 僅針對「非指令、非斷線」的背景異常進行紀錄
  if (redisStatus.isAvailable && !isCommandIssue) {
    logger.error(
      {
        component_name,
        event: "CRASH",
        error_msg,
      },
      `[Redis] 背景監控異常: ${error_msg}`,
    );
  }
});

// *---- 成功連線與恢復
store.on("ready", () => {
  const now = new Date().toISOString();
  if (redisStatus.isFirstConnect) {
    logger.info(
      { component_name, event: "STARTUP", host: CACHE.host, port: CACHE.port },
      "Redis 初始化成功",
    );

    redisStatus.isFirstConnect = false;
  } else {
    redisStatus.recoveryCount++;
    logger.info(
      {
        component_name,
        event: "EXEC_RECOVERY",
        host: CACHE.host,
        recovery_count: redisStatus.recoveryCount,
      },
      `Redis 服務已修復，這是第 ${redisStatus.recoveryCount} 次重連成功`,
    );
  }
  // 加入 lua 指令
  store.defineCommand("lua_hsetex", {
    numberOfKeys: 1, // 只傳入 hkey
    lua: Lua.HSETEX,
  });
  redisStatus.isAvailable = true;
  redisStatus.reconnectCount = 0;
});

/* Exports ---- */
module.exports = {
  store,
  checkRedis: () => redisStatus.isAvailable,
};
