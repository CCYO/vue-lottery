/** server/auth/line_adapter.js
 *
 */

//* _Module

const { Diagnostics } = require("../../utils");

const { MySQL } = require("../../db");

const S_DB = require("../db");
const S_Cache = require("../cache");

//* Constant
const { seq } = MySQL;
const { ServiceLayerProcessError, ERR_CODES, tracer } = Diagnostics;
const {
  Line: S_DB_Line,
  IdentityLink: S_DB_IdentityLink,
  User: S_DB_User,
  Session: S_DB_Session,
} = S_DB;
const { APP: S_Cache_Auth_APP } = S_Cache.Auth;

const provider = "APP";

//* Public

/**
 * 將 LINE 憑證與用戶數據持久化至資料庫 (採原子性事務處理)。
 * 協調 LINE Profile、Identity Link 與應用端 Session 的連鎖寫入。
 * @param {object} params - 封裝後的參數物件。
 * @param {object} params.profile - 包含 sub, email, name, picture 的用戶原始資料。
 * @param {object} params.tokens - 包含 access_token, refresh_token 的憑證資料。
 * @param {object} params.timeline - 由 Facade 生成的絕對時間基準對象。
 * @returns {Promise<object>} 包含 profile, line, link, session 的複合結果物件。
 */
async function persistAuthTXN({ profile, tokens, timeline }) {
  const component_name = "service.auth.line_adapter.persistAuthTXN";

  // 應用端使用者 ID
  let flow_stage;
  let result = { profile };

  const upsertParams = {
    profile: {
      sub: profile.sub,
      name: profile.name,
      email: profile.email,
      picture: profile.picture,
    },
    tokens: {
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
    },
    timeline,
  };

  try {
    await seq.transaction(async (t) => {
      //* 持久化/更新 LINE 憑證資料
      flow_stage = "DB_LINE_PROFILE_PERSIST"; // 階段：同步 LINE 原始 Profile 與 Token 至資料庫
      const { json: lineJson, isCreate } =
        await S_DB_Line.upsertProfile(upsertParams);
      result.line = lineJson;

      //* 註冊
      if (isCreate) {
        flow_stage = "LINE_REGISTRATION_FLOW"; // 階段：新用戶註冊，建立 User 與 IdentityLink 關聯
        const { link: linkJson, user: userJson } = await _register({
          ...profile,
          avatar: profile.picture, // 對齊欄位
          line_id: result.line.id, // 對齊欄位
        });
        result.link = linkJson;
        result.user = userJson;
      }

      //* 登入
      else {
        flow_stage = "DB_USER_LOGIN_LINK"; // 階段：既有用戶登入，檢索身份關聯紀錄
        const { link: linkJson, user: userJson } =
          await S_DB_IdentityLink.loginByLine(result.line.id);
        result.link = linkJson;
        result.user = userJson;
      }

      //* 簽發應用端會話
      flow_stage = "DB_SESSION_ISSUANCE"; // 階段：於資料庫建立新的 Session 紀錄並生成 Version
      result.session = await S_DB_Session.issueSession({
        user_id: result.link.user_id,
        exp_at: timeline.app_session_exp_at,
      });
    });

    return result;
    /*
    {
      profile: {        // 原始且最新的 profile，用於 Cache 同步
        sub, email, name, picture 
      },
      line: { ... },      // DB persistProfile 的回傳 (包含 id)
      user: { ... },      // DB User 的回傳 (包含 id)
      link: { ... },      // DB IdentityLink 關聯結果
      session: { ... }    // DB Session 結果 (包含 version, exp_at)
    } */
  } catch (cause) {
    if (cause instanceof ServiceLayerProcessError) throw cause;

    throw new ServiceLayerProcessError(
      "LINE 身份數據與會話持久化事務失敗",
      ERR_CODES.LINE_AUTH.AUTH_PERSIST_TXN_UNKNOWN_ERROR,
      { flow_stage, component_name, provider },
      { cause },
    );
  }
}

/**
 * 同步緩存中的 LINE 數據與 Session 狀態。
 * 採用容錯設計 (Best-effort)，同步失敗將記錄診斷追蹤而不中斷主流程。
 * @param {object} params - 緩存同步參數。
 * @param {string} params.user - 應用端使用者數據。
 * @param {object} params.line - 資料庫傳回的 LINE 憑證紀錄。
 * @param {string} params.version - Session 驗證版本號。
 * @param {object} params.timeline - 時間基準對象。
 */
async function syncCache({ user, line, version, timeline }) {
  const component_name = "service.auth.line_adapter.syncCache";
  let flow_stage = "CALCULATE_CACHE_TTL"; // 階段：計算 Redis 鍵值的生存時間 (TTL)
  try {
    flow_stage = "CACHE_SESSION_INIT"; // 階段：寫入 Session 緩存數據與 Token 效期
    const oauth = "line";

    // 初始化 Session 緩存
    await S_Cache_Auth_APP.initSession({
      oauth,
      user_id: user.id,
      version,
      encrypted_at: line.encrypted_at,
      ttl: timeline.app_session_ttl,
      at_exp_at: timeline.line_at_exp_at,
      rt_exp_at: timeline.line_rt_exp_at,
    });

    // 初始化 Profile 緩存
    flow_stage = "CACHE_PROFILE_SET"; // 階段：同步用戶個人資料至快取
    await S_Cache_Auth_APP.setProfile(user);
  } catch (error) {
    const desc = `[Cache_Sync_Failed] 於 ${flow_stage} 階段同步失敗 | User: ${user_id}`;

    tracer.emitTrace(error, desc, { flow_stage, provider, component_name });
  }
}

//* _Public

/**
 * 內部註冊邏輯：建立 User 實體與身份連結。
 */
async function _register({ sub, email, avatar, line_id } = {}) {
  const component_name = "server/auth/line_adapter._register";

  // 新建應用端使用者
  const userJson = await S_DB_User.createFromOauth({
    email: email || null,
    nickname: `User_${sub.substring(0, 8)}`, // 添加 sub 避免 nickname 衝突
    avatar,
  });

  // 建立 Line 身分關聯
  const linkJson = await S_DB_IdentityLink.linkToLine({
    user_id: userJson.id,
    line_id,
  });

  return { link: linkJson, user: userJson };
}

//* Export
module.exports = {
  syncCache,
  persistAuthTXN,

  // TODO ---------- 忽略下方
};
