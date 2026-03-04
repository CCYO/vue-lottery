/** service/db/user.js
 *
 */

//* _Modules
const { Diagnostics } = require("../../utils");
const R = require("../../repository");

//* Constant
const { ServiceLayerProcessError, ERR_CODES } = Diagnostics;
const { User: R_DB_User } = R.DB;

//* Public

async function createFromOauth(data) {
  const component_name = "service.db.user.createFromOauth";

  let instance;
  let cause;

  try {
    instance = await R_DB_User.create(data);
  } catch (error) {
    cause = error;
    const isConcurrency =
      cause.name === "SequelizeUniqueConstraintError" ||
      cause.name === "SequelizeDeadlockError";
    // 衝突處理，執行補償讀取策略
    if (isConcurrency) {
      instance = await R_DB_User.findOne({
        where: { nickname: data.nickname, email: data.email }, // 對應創建時的 unique 欄位
        exclude: ["password", "createdAt", "deletedAt", "updatedAt"],
        lock: true,
      });
    }
  }
  if (!instance) {
    const msg = `OAuth 註冊補償機制失效。無法建立且無法讀取預期的用戶紀錄: ${JSON.stringify(data)}`;
    const code = ERR_CODES.APP_AUTH.OAUTH_REGISTRATION_SYNC_FAILED;

    throw new ServiceLayerProcessError(
      msg,
      code,
      {
        provider: "APP_AUTH",
        flow_stage: "OAUTH_ENTITY_SYNC", // OAuth 實體同步階段
        component_name,
        ...data,
      },
      { cause },
    );
  }
  return instance.toJSON();
}

async function getProfile(id) {
  const component_name = "db.User.getProfile";
  const instance = await R_DB_User.findByPk(id, {
    attributes: {
      exclude: ["password", "createdAt", "deletedAt", "updatedAt"],
    },
  });
  if (instance) {
    return instance.toJSON();
  }
  throw ServiceLayerProcessError(
    `DB:User 找不到資料 ( user.id: ${id})`,
    ERR_CODES["應該歸類DB還是APP_AUTH?"]["請建議code命名"],
    { provider: "DB還是APP_AUTH?", flow_stage: "請建議", component_name, id },
  );
}

//* Exports
module.exports = {
  createFromOauth,
  getProfile,

  // TODO ---------- 忽略下方

  findUserByNickname,
};

async function findUserByNickname(nickname, options) {
  const instance = await R_DB_User.findOne({
    where: { nickname },
    attributes: { exclude: ["password"] },
  });
  if (!instance) {
    return null;
  }
  return instance.toJSON();
}
