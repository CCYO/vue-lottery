/** service/auth/line_facade.js
 *
 */

//* _Modules
const { Diagnostics, authHelper } = require("../../utils");
const { Redis } = require("../../db");
const S_OAuth = require("../oauth");
const S_Auth_State = require("./state");
const S_Auth_LineAdapter = require("./line_adapter");

//* Constant
const { cache } = Redis;
const { SystemError } = Diagnostics;
const { createAuthTimeline } = authHelper;
const { Line: S_OAuth_Line } = S_OAuth;

let provider = "Line";

/**
 * 構建 LINE OAuth 2.0 授權請求 URL。
 * - 持久化安全狀態 (State) 以防範 CSRF 攻擊，
 * - 封裝最終導向 LINE 平台的授權位址。
 * @param {string} target_page - 使用者完成授權後預期跳轉的應用程式頁面。
 * @returns {Promise<string>} - 完整且具備 state 參數的 LINE 授權 URL。
 * @throws {SystemError} - 當狀態持久化失敗或網址建構異常時拋出。
 */
async function buildAuthCodeReqUrl(target_page) {
  const component_name = "service.auth.line_facade.buildAuthCodeReqUrl";
  let flow_stage;

  try {
    //* DB 持久化、Cache 同步
    flow_stage = "PREPARE_OAUTH_STATE"; // 階段：準備與持久化 OAuth 安全狀態
    const state = await S_Auth_State.persistState({
      oauth: provider,
      target_page,
    });

    //* 建構 LINE 官方授權引導網址
    flow_stage = "BUILD_LINE_AUTHORIZATION_URL"; // 階段：建構 LINE 官方授權引導網址
    return S_OAuth_Line.buildAuthUrl(state);
  } catch (error) {
    throw new SystemError(error, {
      provider,
      component_name,
      flow_stage,
    });
  }
}

/**
 * 處理 LINE 授權服務回調的核心業務流程 (Facade)。
 * 負責協調身份驗證、數據持久化和會話初始化。
 *
 * @param {object} params - 參數物件。
 * @param {string} params.state - 用於防範 CSRF 攻擊的隨機狀態碼。
 * @param {string} params.code - LINE 提供的單次授權碼。
 * @returns {Promise<object>} - 包含使用者 ID、會話版本、目標頁面與時間基準。
 * @returns {string} return.version - 會話版本號。
 * @returns {string} return.user_id - 內部系統使用者唯一識別碼。
 * @returns {string} return.target_page - 最終跳轉目標路徑。
 * @returns {object} return.timeline - 包含 Token 與 Session 到期時間的物件。
 */
async function processAuth({ state, code }) {
  const component_name = "auth.line_facade.processAuth";
  // 宣告流程階段變數，用於錯誤追蹤
  let flow_stage;

  try {
    //* 驗證用來 CSRF 防禦的 State 參數
    // 校驗並消耗快取中的 State 憑證
    flow_stage = "LINE_AUTH_STATE_CONSUMPTION";
    const target_page = await S_Auth_State.consumeAuthState({
      state,
      oauth: provider,
    });

    //* Code 交換 Token
    // 持有授權碼 (Code) 向 LINE 交換存取憑證與 Profile
    flow_stage = "LINE_CODE_EXCHANGE";
    const {
      access_token,
      expires_in,
      refresh_token,
      sub,
      email,
      name,
      picture,
    } = await S_OAuth_Line.retrieveUserCredentials(code);

    // 建立單一時間基準
    const timeline = createAuthTimeline(expires_in);

    //* 持久化事務(DB寫入)
    // 執行身份與授權數據的資料庫寫入事務
    flow_stage = "LINE_AUTH_TXN_PERSISTENCE";
    const {
      profile,
      line: lineJson,
      user: userJson,
      link: linkJson,
      session: sessionJson,
    } = await S_Auth_LineAdapter.persistAuthTXN({
      profile: { sub, email, name, picture },
      tokens: { access_token, refresh_token },
      timeline,
    });

    //* 緩存同步(容錯處理)
    if (cache.checkRedis) {
      // 同步最新的 User Session 與 Profile 數據至 Cache
      flow_stage = "LINE_AUTH_CACHE_SYNC";
      await S_Auth_LineAdapter.syncCache({
        user: userJson,
        line: lineJson,
        version: sessionJson.version,
        timeline,
      });
    }

    return {
      version: sessionJson.version,
      user_id: linkJson.user_id,
      target_page,
      timeline,
    };
  } catch (error) {
    throw new SystemError(error, { flow_stage, provider, component_name });
  }
}

module.exports = {
  buildAuthCodeReqUrl,
  processAuth,

  // TODO ---------- 忽略下方
};
