// utils/jwt.js

const jwt = require("jsonwebtoken");

module.exports = {
  asyncSign,
  asyncVerify,
  decode: jwt.decode,
  JsonWebTokenError: jwt.JsonWebTokenError,
  TokenExpiredError: jwt.TokenExpiredError,
};

/**
 * 驗證
 * @async
 * @param {string} token - 要驗證的token
 * @param {string|Buffer} secretOrPrivateKey - 用於驗證的密鑰。
 * @param {object} [options] - 驗證選項
 * @returns {Promise<string>} - 成功時解析出的 payload
 * @throws {Error} - 如果簽名失敗，拋出由 jsonwebtoken 產生的原生錯誤。
 */
async function asyncVerify(token, secretOrPublicKey, options) {
  return new Promise((resolve, reject) => {
    // ... (調整為具名參數)
    jwt.verify(token, secretOrPublicKey, options, (error, decode) => {
      if (error) {
        return reject(error);
      }
      resolve(decode);
    });
  });
}

/**
 * 簽名
 * @async
 * @param {object|string|Buffer} payload - 要簽名的資料體。
 * @param {string|Buffer} secretOrPrivateKey - 用於簽名的密鑰。
 * @param {object} [options] - 簽名選項 (例如: { expiresIn: '1h' })。
 * @returns {Promise<string>} - 成功時解析為簽名後的 JWT 字串。
 * @throws {Error} - 如果簽名失敗，拋出由 jsonwebtoken 產生的原生錯誤。
 */
async function asyncSign(payload, secretOrPrivateKey, options) {
  return new Promise((resolve, reject) => {
    // 🚨 這裡需要將參數展開為陣列形式，以適應 jwt.sign 的 API
    jwt.sign(payload, secretOrPrivateKey, options, (error, token) => {
      if (error) {
        return reject(error);
      }
      resolve(token);
    });
  });
}
