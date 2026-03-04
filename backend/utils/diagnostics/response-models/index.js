// utils/error-handling/response-models/index.js

/* _Module ---- */
const Config = require("../configs");

const ERR_CODES = require("../codes");
const { SystemError, UnknownError } = require("../classes");

/* CONST ---- */
const { ERR_REGISTRY } = Config;

/* Private ---- */

class _Model {
  constructor({ errno = 0, message = undefined, data = undefined }) {
    this.errno = errno;
    if (message) this.message = message;
    if (data) this.data = data;
  }
}

/* Public ---- */

class SuccModel extends _Model {
  constructor(data) {
    super({ data });
  }
}

class ErrModel extends _Model {
  constructor({ errno, message, forceLogout = false }) {
    super({ errno, message });

    // 💡 僅當 forceLogout 為 true 時，才將此屬性加入模型
    if (forceLogout === true) {
      this.forceLogout = true;
    }
  }

  /**
   * 專門用於將後端 SystemError 實例轉換為客戶端響應模型。
   * @param {SystemError } systemError - SystemError 實例。
   * @returns {ErrModel}
   */
  static fromSystemError(causeError) {
    if (causeError instanceof SystemError) {
      const { errno, clientMessage: message, forceLogout = false } = causeError;
      return new ErrModel({ errno, message, forceLogout });
    }
  }
}

/* Exports ---- */
module.exports = {
  SuccModel,
  ErrModel,
};
