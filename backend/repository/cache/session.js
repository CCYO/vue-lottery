// respository/cache/session.js

const {
  Redis: { cache },
} = require("../../db");

/* CONSTANT   ----------------------------------------------------------------------------- */

const prefix = {
  AuthSession: "line:sess:",
  AuthRefreshToken: "line:",
};

module.exports = {
  deleteLineSession,

  findLineSession,
};

// TODO 待整理 --------------------------------------------------
async function findLineSession(user_id) {
  const hkey = `${prefix.AuthSession}${user_id}`;
  const result = await cache.hgetall(hkey);
  if (![...result].length) {
    return null;
  }
  return result;
}

//

/**
 * 刪除指定的用戶身份驗證會話緩存 (Line Session Cache)。
 * @param {string} user_id - 用戶的唯一識別碼 (User ID)。
 * @returns {Promise<boolean>} - 刪除操作執行成功時返回 true。
 */
async function deleteLineSession(user_id) {
  const hkey = `${prefix.AuthSession}${user_id}`;
  await cache.del(hkey);
  return true;
}
