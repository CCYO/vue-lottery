// service/auth/app_facade.js

//* _Modules
const { Diagnostics } = require("../../utils");
const S_Auth_AppAdapter = require("./app_adapter");

//* Constant
const { SystemError } = Diagnostics;

const provider = "APP_AUTH";

//* Public

/**
 * 驗證應用程式會話 (Entry Point)
 * 執行 JWT 簽名校驗、解碼以及後端會話版本同步檢查。
 *
 * @param {string} tokenString - 客戶端傳入的加密 Session JWT。
 * @returns {Promise<object>} - 返回經過解碼且校驗合法的 Claim 內容。
 * @throws {SystemError} - 封裝 Service 層拋出的認證失敗細節。
 */
async function verifySession(tokenString) {
  const component_name = "service.auth.app_facade.verifySession";

  //* 驗證 Token & 版本檢查
  let flow_stage = "SESSION_VALIDATION";

  try {
    // 驗簽、解碼、版本檢查
    const { claim } = await S_Auth_AppAdapter.checkSessionToken(tokenString);
    return claim;
  } catch (error) {
    throw new SystemError(error, { provider, component_name, flow_stage });
  }
}

/**
 * 頒發應用程式會話令牌 (Session Token) 的 Facade 門戶函數。
 * 此函數協調底層 Adapter 進行 JWT 實體簽發與 Cookie 載荷組裝，
 * 作為授權流程最終階段的輸出網關。
 *
 * @param {object} params - 簽發參數物件。
 * @param {string} params.user_id - 核心應用程式使用者 ID (UUID)。
 * @param {string} params.version - 會話版本號 (與 Redis/DB 同步的版本識別碼)。
 * @param {number} params.cookie_exp_ts_ms - Cookie 預計失效的絕對毫秒時間戳。
 * @returns {Promise<object>} - 返回符合 Koa 規範的 Cookie 配置對象 { name, value, options }。
 * @throws {ServiceLayerProcessError} - 當 JWT 簽署失敗或配置遺失時拋出。
 */
async function issueSessionToken({ user_id, version, cookie_exp_ts_ms }) {
  // 宣告流程階段變數，用於錯誤追蹤
  const component_name = "auth.app_facade.issueSessionToken";
  let flow_stage;

  try {
    //* 簽發 sessionToken
    flow_stage = "TOKEN_ISSUANCE"; // 階段：執行 JWT 簽署與 Cookie 載荷組裝

    // 執行 JWT 簽名與 Cookie 載荷組裝： Session Token 用於資源請求，JWT 有效期短，而 Cookie 存活期長 (Claims Window)。
    return await S_Auth_AppAdapter.issueSessionToken({
      user_id,
      version,
      cookie_exp_ts_ms,
    });
  } catch (error) {
    throw new SystemError(error, {
      provider: "App",
      component_name: "Auth.AppFacade.issueSessionToken",
      flow_stage,
      user_id,
      version,
    });
  }
}

/**
 * 驗證並刷新會話門面服務
 * 1. 整合 Adapter 層的令牌校驗、版本檢查與設定檔獲取邏輯。
 * 2. 判定會話狀態（VALID / REFRESH），並在緩衝期內自動觸發令牌續期。
 * 3. 封裝受控錯誤，確保異常能正確轉化為具備行為指令的 SystemError。
 *
 * @param {string} tokenString - 來自客戶端 Cookie 的 JWT 字串。
 * @returns {Promise<{profile: object, newTokenResult: object|null}>} - 包含使用者設定檔與可能的刷新令牌結果。
 * @throws {SystemError} - 封裝後的系統錯誤，用於驅動全局處理器執行 401 響應。
 */
async function verifyAndRefreshSession(tokenString) {
  const component_name = "auth.app_facade.verifyAndRefreshSession";

  flow_stage = "SESSION_VALIDATION"; // 階段：初始會話驗證與版本校驗

  try {
    // 執行令牌校驗（內部含：驗簽、過期檢查、絕對生命週期邊界檢查、版本同步）
    const { status, claim } =
      await S_Auth_AppAdapter.checkSessionToken(tokenString);

    flow_stage = "PROFILE_RETRIEVAL"; // 使用者設定檔提取

    // 獲取 Profile ( Cache > DB )
    let profileJson = await S_Auth_AppAdapter.getProfile(claim.user_id);
    let newTokenString = null;

    // Token 刷新
    if (status === "REFRESH") {
      flow_stage = "SESSION_TOKEN_REISSUE"; // 會話令牌換發

      // 頒發新的 Session Token，將舊 Token 的 claim 傳入以繼承 Session 資訊。
      newTokenString = await S_Auth_AppAdapter.issueSessionToken(claim);
    }

    return { profile: profileJson, newTokenString };
  } catch (error) {
    const metadata = {
      provider,
      component_name,
      flow_stage,
    };

    throw new SystemError(error, metadata);
  }
}

async function clearSession(tokenString) {
  const component_name = "auth.app_facade.clearSession";

  let flow_stage = "AUTH_DOMAIN_CLEARANCE"; // 領域清理
  try {
    await S_Auth_AppAdapter.clearSession(tokenString);
  } catch (error) {
    throw new SystemError(error, { component_name, flow_stage, provider });
  }
}

//* Export
module.exports = {
  verifySession,
  issueSessionToken,
  verifyAndRefreshSession,
  clearSession,
  // TODO ------------------------ 忽略下方
};
