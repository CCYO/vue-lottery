/**
 * @description firebase init
 */

/* NPM        ----------------------------------------------------------------------------- */
const { getStorage } = require("firebase-admin/storage");

const app = require("./app");
const storage = getStorage(app);

// 檢查 Firebase Storage 連線狀態
_check();

module.exports = storage;

/**
 * 檢查 Firebase Storage 連線狀態的函式
 * 透過執行一個簡單的 API 請求來驗證連線與權限
 */
async function _check() {
  try {
    // 這裡使用 getFiles() 方法來發起一個 API 請求
    // 這個請求會向 Firebase Storage 詢問 Bucket 中的檔案列表
    // 成功執行代表連線與憑證皆有效
    await storage.bucket().getFiles({ maxResults: 1 });
    console.log(`Firebase Storage 連線成功 => ${app.options.storageBucket}`);
  } catch (error) {
    // 如果發生錯誤，代表連線或憑證有問題
    console.error(`Firebase Storage 連線失敗: \n`, error);
    throw error;
  }
}
