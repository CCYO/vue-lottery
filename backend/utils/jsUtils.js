function isPureObj(o) {
  return (
    o !== null &&
    typeof o === "object" &&
    Object.getPrototypeOf(o) === Object.prototype
  );
}

function isNodeJSNativeError(err) {
  // 偵測是否為 Node.js 核心錯誤或系統崩潰 (通常帶有特定的 errno 字串)
  const yes =
    (err.stack && err.stack.includes("node:internal")) ||
    ["ECONNRESET", "ETIMEDOUT", "ENOTFOUND"].includes(err.code);
  return yes;
}

module.exports = {
  isNodeJSNativeError,
  isPureObj,
};
