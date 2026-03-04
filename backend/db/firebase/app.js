/**
 * @description firebase init
 */

/* NPM        ----------------------------------------------------------------------------- */
const { initializeApp, applicationDefault } = require("firebase-admin/app");

/* _CONFIG    ----------------------------------------------------------------------------- */
const { GFB } = require("../../_config");

const firebaseConfig = {
  //  applicationDefault() 會撈取環境變量 GOOGLE_APPLICATION_CREDENTIALS 的值，該值必須是服務帳號密鑰的檔案路徑
  //  (1)命令行聲明 $ export GOOGLE_APPLICATION_CREDENTIALS="path/to/key.json"
  //  (2)配合 npm: dotenv(此專案使用此方法)
  credential: applicationDefault(),
  //  firebase storage 功能，需額外設置 firebaseConfig.storageBucket
  //  參考: https://reurl.cc/AyV3Ke
  storageBucket: GFB.storageBucket,
};

module.exports = initializeApp(firebaseConfig);
