/** utils/cryptoUtils.js
 *
 */

//* NPM
const crypto = require("crypto");

//* Constant

// AES-256-GCM 標準 IV 長度
const IV_LENGTH = 16;
// 加密後 Token 結構 (IV.密文.Tag) 的分隔符
const TOKEN_SEPARATOR = ".";

// * Public

/**
 * 生成用於 CSRF/Nonce (隨機亂數) 防禦的 32 字元十六進制 (Hex) 隨機字串。
 * 在 OAuth 流程中，此值常被稱為 'state' 參數。
 *
 * @returns {string} - 32 字元十六進制字串 (16 Bytes)。 (ex: 2c19a0b1d3d6e5a4f78c9b2d0e7f1a3b)
 */
function genState() {
  // 隨機生成 16 Bytes 並轉換為 32 字元 Hex ex: 2c19a0b1d3d6e5a4f78c9b2d0e7f1a3b
  return crypto.randomBytes(16).toString("hex");
}

//* Export
module.exports = {
  genState,

  encryptToken,
  decryptToken,
};

// TODO ---------- 忽略下方

// ---- Private ----

/**
 * 驗證 Base64 編碼的密鑰字串，解碼後長度是否符合 AES-256 (32 Bytes) 標準。
 *
 * 註：Base64 編碼時，長度 32 Bytes 的密鑰對應為 44 個 Base64 字元。
 *
 * @param {string} ENCRYPTION_KEY - Base64 編碼的密鑰字串。
 * @throws {Error} - 如果密鑰缺失或長度不符合 32 Bytes 的要求。
 */
function _verifyKEYLength(ENCRYPTION_KEY) {
  if (!ENCRYPTION_KEY) {
    throw new Error("Encryption key not set.");
  }

  // 將 Base64 字串解碼回 Buffer，並檢查其原始位元組長度是否為 32 Bytes
  const decodedKeyLength = Buffer.from(ENCRYPTION_KEY, "base64").length;

  if (decodedKeyLength !== 32) {
    // 拋出的錯誤訊息應更清楚地說明問題所在
    throw new Error(
      `Encryption key has incorrect decoded length: ${decodedKeyLength} bytes. ` +
        "It must be 32 bytes (AES-256 standard).",
    );
  }
}

/**
 * 使用 AES-256-GCM (認證加密) 加密成 Base64 字串。
 *
 * @param {string} text - 要加密的純文本。
 * @param {string} ENCRYPTION_KEY - Base64 編碼的 32 Bytes 密鑰。
 * @returns {string} - Base64 格式的字串，結構為 'IV.密文.Tag'。
 */
function encryptToken(text, ENCRYPTION_KEY) {
  _verifyKEYLength(ENCRYPTION_KEY);

  // 將 Base64 Key 轉為 32 Bytes Buffer
  const key = Buffer.from(ENCRYPTION_KEY, "base64");

  // 生成一個隨機的 IV (Initialization Vector)
  const iv = crypto.randomBytes(IV_LENGTH);

  // 建立加密器('aes-256-gcm' 認證加密模式)
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);

  // 加密數據
  let encrypted = cipher.update(text, "utf8", "base64");
  encrypted += cipher.final("base64");

  // 取得認證標籤 (Authentication Tag)
  const tag = cipher.getAuthTag();

  // 格式: IV (Base64) + TOKEN_SEPARATOR + 密文 (Base64) + TOKEN_SEPARATOR + Tag (Base64)
  return (
    iv.toString("base64") +
    TOKEN_SEPARATOR +
    encrypted +
    TOKEN_SEPARATOR +
    tag.toString("base64")
  );
}

// ---- Public ----

/**
 * 將依據 encryptToken 加密的密文解密。
 *
 * @param {string} encryptedText -  Base64 格式的密文字串，結構為 'IV.密文.Tag'。
 * @param {string} ENCRYPTION_KEY - Base64 編碼的 32 Bytes 密鑰。
 * @returns {string} - 解密後的純文本。
 * @throws {Error} - 如果密文格式無效，或認證標籤 (Tag) 驗證失敗 (數據被篡改)。
 */
function decryptToken(encryptedText, ENCRYPTION_KEY) {
  _verifyKEYLength(ENCRYPTION_KEY);

  const parts = encryptedText.split(TOKEN_SEPARATOR);
  if (parts.length !== 3) {
    throw new Error(
      "Invalid encrypted token format. Expected 'IV:Ciphertext:Tag'.",
    );
  }

  // 將 Base64 Key 轉為 32 Bytes Buffer
  const key = Buffer.from(ENCRYPTION_KEY, "base64");

  // 解析出 IV, 密文, Tag
  const iv = Buffer.from(parts[0], "base64");
  const encrypted = parts[1];
  const tag = Buffer.from(parts[2], "base64");

  // 建立解密器
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);

  // 設置認證標籤 (Authentication Tag)
  decipher.setAuthTag(tag);

  // 解密數據
  let decrypted = decipher.update(encrypted, "base64", "utf8");
  // Finalize 階段會執行 Tag 驗證
  decrypted += decipher.final("utf8");

  return decrypted;
}
