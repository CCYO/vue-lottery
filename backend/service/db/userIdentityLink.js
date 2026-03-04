/** service/db/userIdentityLink.js
 *
 */

//* _Modules
const { Diagnostics } = require("../../utils/");
const R = require("../../repository");

//* Constant
const { ServiceLayerProcessError, ERR_CODES } = Diagnostics;
const { IdentityLink: R_DB_IdentityLink } = R.DB;

const provider = "DB";

//* Public

/**
 * 建立或更新 LINE 憑證 (line_id) 與核心使用者 (user_id) 之間的身份聯結。
 * 使用 upsert 確保操作的冪等性，並處理潛在的重複關聯場景。
 *
 * @param {object} params
 * @param {string} params.line_id - LineCredential 的主鍵 ID (UUID)。
 * @param {string} params.user_id - 核心使用者 (User) 的主鍵 ID (UUID)。
 * @returns {Promise<object>} - 返回聯結實例 JSON。
 * @throws {ServiceLayerProcessError} - 拋出業務流程錯誤，包含底層 DB 錯誤作為 cause。
 */

async function linkToLine({ line_id, user_id }) {
  const component_name = "service.db.userIdentityLink.linkToLine";
  let flow_stage = "IDENTITY_LINK_ATTEMPT"; // 階段：嘗試建立身份聯結紀錄

  let instance;
  let cause;
  try {
    instance = await R_DB_IdentityLink.create({ line_id, user_id });
  } catch (cause) {
    const isConcurrency =
      cause.name === "SequelizeUniqueConstraintError" ||
      cause.name === "SequelizeDeadlockError";
    // 衝突處理，執行補償讀取策略
    if (isConcurrency) {
      flow_stage = "IDENTITY_LINK_CONCURRENCY_RECOVERY"; // 階段：併發衝突補償讀取
      instance = await R_DB_IdentityLink.findOne({
        where: { line_id },
        lock: true,
      });
    }
  }
  if (!instance) {
    const message = `Line 與 User 聯結建立失敗：補償機制無法獲取紀錄。參數: { user_id: ${user_id}, line_id: ${line_id} }`;

    throw new ServiceLayerProcessError(
      message,
      ERR_CODES.LINE_AUTH.UPSERT_COMPENSATION_FAILED,
      { provider, component_name, flow_stage, line_id, user_id },
      { cause },
    );
  }
  return instance.toJSON();
}

/**
 * 根據 LINE 憑證 ID 查詢對應的身份聯結，用於登入識別。
 *
 * @param {string} line_id - LineCredential 的 UUID。
 * @returns {Promise<object>} - 返回聯結實例 JSON。
 * @throws {ServiceLayerProcessError} - 當 Line 數據存在但聯結紀錄遺失時拋出。
 */
async function loginByLine(line_id) {
  const component_name = "service.db.userIdentityLink.loginByLine";
  let flow_stage = "QUERY_LINK_BY_LINE"; // 階段：根據 LINE 憑證 ID 查詢聯結關係

  let instance = await R_DB_IdentityLink.findOne({
    where: { line_id },
    attribute: { exclude: ["password", "createdAt", "updatedAt", "deletedAt"] },
    include: [
      {
        association: "account",
        attribute: {
          exclude: ["password", "createdAt", "updatedAt", "deletedAt"],
        },
      },
    ],
    lock: true,
  });

  // 無數據，代表資料庫不一致: Line 數據存在，但與之對應的關聯表(UserIdentityLink)紀錄遺失
  if (!instance) {
    const message = `資料庫數據不一致：Line(line.id: ${line_id})存在，但 UserIdentityLink 關聯數據遺失。`;

    throw new ServiceLayerProcessError(
      message,
      ERR_CODES.LINE_AUTH.IDENTITY_LINK_MISSING,
      { provider, component_name, flow_stage, line_id },
    );
  }

  const { account, ...linkData } = instance.toJSON();

  return {
    link: linkData,
    user: account,
  };
}

//* Exports
module.exports = {
  linkToLine,
  loginByLine,

  // TODO ------------------------ 忽略下方
};
