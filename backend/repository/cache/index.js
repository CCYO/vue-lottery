/** repository/cache/index.js
 *
 */

//* __Modules
const { Redis } = require("../../db");
const { Diagnostics } = require("../../utils");

//* Constant
const { store } = Redis.cache;
const { CachePersistenceError } = Diagnostics;

async function hget(key, field) {
  return await store.hget(key, field);
}

async function setex(key, val, ttl_sec) {
  // store.setex 若成功，RV 為 'OK'
  return await store.setex(key, ttl_sec, val);
}

/**
 * 將多個欄位原子化地儲存至指定 Hash Key，並設定其過期時間 (TTL)。
 * 此函數是 HSET 和 EXPIRE 的原子化組合。
 *
 * @param {object} params
 * @param {string} params.key - 緩存 Hash 結構的完整 Key。
 * @param {object} params.fields - 要儲存的 Hash 欄位及其值 (e.g., {field1: value1, field2: value2})。
 * @param {number} params.ttl - 緩存的過期時間 (Time-To-Live, 秒)。
 * @returns {Promise<void>}
 * @throws {CachePersistenceError} - 如果緩存操作失敗。
 */
async function hsetex(hkey, fields, ttl_sec) {
  const args = [ttl_sec]; // ARGV[1] 是 TTL

  // 扁平化 fields 物件為 [field1, value1, field2, value2, ...] 格式
  for (const field in fields) {
    if (fields.hasOwnProperty(field)) {
      args.push(field, JSON.stringify(fields[field])); // Redis 參數需為字符串
    }
  }

  try {
    // 使用 ioredis 的自定義命令調用 Lua 腳本
    // 參數: KEYS[1] = hkey, ARGV = args
    const result = await store.lua_hsetex(hkey, ...args);

    // 由於 Lua 腳本已經處理了原子性和補償邏輯，這裡只需返回結果
    return result;
  } catch (error) {
    // 捕獲由 Lua 腳本拋出的錯誤 (如 ERR_LUA_EXPIRE_FAILED_COMPENSATED)
    if (error.message.startsWith("ERR_LUA_")) {
      const errorMessage = `原子化 HSETEX 失敗。Lua 腳本錯誤: ${error.message}`;
      throw new CachePersistenceError(errorMessage, error);
    }

    // 處理其他網路或連線錯誤
    throw new CachePersistenceError("緩存基礎服務連線或 I/O 錯誤。", error);
  }
}

async function hgetall(hkey) {
  const result = await store.hgetall(hkey);
  if (!Object.keys(result).length) {
    return null;
  }

  for (let key in result) {
    result[key] = JSON.parse(result[key]);
  }
  return result;
}

async function hget(key, field) {
  const val = await store.hget(key, field);
  return val ? JSON.parse(val) : null; // 預防 val 為 空字符 或是 undefined
}

async function getdel(key) {
  // 原子操作：GET (取值) 並且 DEL (刪除)。
  return await store.getdel(key);
}

async function del(key) {
  // count
  return await store.del(key);
}

//* Export
module.exports = {
  hget,
  setex,
  hsetex,
  getdel,
  hgetall,
  del,
};

/**
 * 檢查 Redis Pipeline 執行結果陣列中是否存在任何錯誤。
 *
 * Pipeline 執行結果的格式為：[[err1, res1], [err2, res2], ...]
 * 如果發現錯誤，則拋出一個包含所有失敗命令細節的單一錯誤。
 *
 * @param {Array<Array<Error|null, *>>} results - Redis Pipeline exec() 返回的結果陣列。
 * @param {string} key - 發生操作的 Redis Key (用於錯誤日誌/訊息)。
 * @param {Array<string>} commandSequence - 依序記錄 Pipeline 中每個命令名稱的陣列。
 * @throws {CachePersistenceError} - 如果 Pipeline 中任何命令執行失敗。
 */
function _checkPipelineErrors(results, key, commandSequence) {
  const failedCommands = [];

  // 遍歷所有命令的結果
  results.forEach((result, index) => {
    const [error] = result; // 只需要檢查第一個元素 (Error)

    if (error) {
      // 記錄失敗命令的詳細資訊
      failedCommands.push({
        index: index,
        command: commandSequence[index] || "UNKNOWN",
        message: error.message,
      });
    }
  });

  if (failedCommands.length > 0) {
    const errorMessage = `Cache Pipeline execution failed on key [${key}] with ${failedCommands.length} error(s).`;

    // 將 failedCommands 作為第二個參數傳遞給 CachePersistenceError
    throw new CachePersistenceError(errorMessage, failedCommands);
  }

  // 如果沒有錯誤，則返回 true 或不返回任何東西
  return true;
}
