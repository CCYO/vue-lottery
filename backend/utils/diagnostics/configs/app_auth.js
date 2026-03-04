// utils/diagnostics/configs/app_auth.js

const { APP_AUTH } = require("../codes");

module.exports = {
  // 請求未攜帶 Cookie Session Token
  [APP_AUTH.SESSION_TOKEN_MISSING]: {
    errorType: APP_AUTH.SESSION_TOKEN_MISSING,
    httpStatus: 401, // Unauthorized: 請求中完全缺失認證所需的 Cookie 憑證
    errno: 202051, // XX=20([APP_AUTH]應用程式認證), S=2([SESSION/TOKEN]會話/憑證處理), YYY=051([PROTOCOL]協議與安全 - 請求未攜帶憑證)
    logLevel: "info", // 訪客初次訪問或 Cookie 已過期被瀏覽器刪除，屬預期行為
    isSecurity: false, // 正常未登入訪問，不視為威脅
    forceLogout: true, // 確保清除客戶端殘留的無效 Cookie
    clientMessage: "請先登入以使用此功能。",
    logMessage: "Request Header/Cookie 未檢測到 Session Token，視為訪客身份。",
  },

  // Session JWT Token 驗簽失敗
  [APP_AUTH.SESSION_TOKEN_INVALID_SIGNATURE]: {
    errorType: APP_AUTH.SESSION_TOKEN_INVALID_SIGNATURE,
    httpStatus: 401, // Unauthorized: 請求憑證的簽名無效，可能涉及 Token 偽造或密鑰變更
    errno: 202052, // XX=20([APP_AUTH]應用程式認證), S=2([SESSION/TOKEN]會話/憑證處理), YYY=052([PROTOCOL]協議與安全 - 憑證簽名或格式無效)
    logLevel: "warn", // 簽名不符暗示密鑰不匹配或遭受竄改攻擊，需人工介入觀察
    isSecurity: true, // 簽名不合法代表 Token 內容可能被竄改，具備潛在威脅
    forceLogout: true, // JWT 結構損壞，必須強制中止當前會話
    clientMessage: "認證失敗，請重新登入。",
    logMessage: "Session JWT Token 驗簽失敗，可能是密鑰不匹配或 Token 被竄改。",
  },

  // 無法匹配會話版本 (Version Check 失敗)
  [APP_AUTH.SESSION_VERSION_MISMATCH_SECURITY]: {
    errorType: APP_AUTH.SESSION_VERSION_MISMATCH_SECURITY,
    httpStatus: 401, // Unauthorized: 請求的版本號與資料庫最新紀錄不符。可能原因：多端登入剔除、手動登出、或 Token 遭劫持重放。
    errno: 202053, // XX=20([APP_AUTH]應用程式認證), S=2([SESSION/TOKEN]會話/憑證處理), YYY=053([PROTOCOL]協議與安全 - 會話版本號衝突)
    logLevel: "warn", // 高頻觸發可能代表發生 Token 劫持或帳號被盜用
    isSecurity: true, // 版本衝突具備「過時憑證重放」特徵，需納入資安審計標記
    forceLogout: true, // 會話版本已失效，必須強制重定向至登入頁面
    clientMessage: "登入已逾時，請重新登入。",
    logMessage: "會話安全檢核失敗：版本號不匹配，攔截過期或遭劫持的 Token。",
  },

  // 最大會話生命週期超時
  [APP_AUTH.SESSION_MAX_LIFETIME_EXCEEDED]: {
    errorType: APP_AUTH.SESSION_MAX_LIFETIME_EXCEEDED,
    httpStatus: 401, // Unauthorized: 會話已達到最大物理生存邊界，拒絕自動刷新
    errno: 202200, // XX=20([APP_AUTH]應用程式認證), S=2([SESSION/TOKEN]會話/憑證處理), YYY=200([LOGIC]業務狀態 - 會話總生命週期耗盡)
    logLevel: "info", // 這是基於安全策略的強制到期，屬業務流程正常邊界
    isSecurity: false, // 正常的會話策略終止，非異常攻擊
    forceLogout: true, // 已達物理效期上限，必須重新完成 LINE 授權流程
    clientMessage: "登入已逾時，請重新登入。",
    logMessage: "Session JWT 已超出最大物理生命週期。",
  },

  // 認證安全狀態 (State) 持久化失敗
  [APP_AUTH.OAUTH_STATE_CREATE_FAILED]: {
    errorType: APP_AUTH.OAUTH_STATE_CREATE_FAILED,
    httpStatus: 500, // 伺服器內部錯誤：無法建立安全上下文，無法引導用戶前往登入。
    errno: 201001, // XX=20([APP_AUTH]應用程式認證), S=1([INGRESS/LOGIN]入口/登入註冊), YYY=001([RUNTIME]系統異常 - 資料持久化操作失敗)
    logLevel: "critical", // 嚴重：若無法建立 State，所有新用戶皆無法啟動登入流程。
    isSecurity: false, // 屬於可用性故障，非安全性攻擊。
    forceLogout: false, // 尚未進入會話狀態，無須登出。
    clientMessage: "系統暫時無法處理登入請求，請稍後再試。",
    logMessage:
      "OAuth 認證流程中斷：DB:oauthState 寫入發生異常，導致認證流程中斷。",
  },

  // Session 併發衝突補償機制失效 (在 UniqueConstraint 衝突後重新補償讀取仍失敗)
  [APP_AUTH.UPSERT_COMPENSATION_FAILED]: {
    errorType: APP_AUTH.UPSERT_COMPENSATION_FAILED,
    httpStatus: 500, // Internal Server Error: 伺服器內部錯誤，Session 補償邏輯崩潰
    errno: 201102, // XX=20([APP_AUTH]應用程式認證), S=1([INGRESS]入口階段), YYY=102([EXTERNAL]外部交互 - 併發補償修復失敗)
    logLevel: "error", // 高併發 Session 競爭修復失靈，可能影響用戶登入成功率
    isSecurity: false, // 屬於資料庫競爭衝突，非直接資安威脅
    forceLogout: true, // Session 狀態不一致，必須強制登出以確保安全邊界
    clientMessage: "伺服器忙碌中，請重新嘗試登入。",
    logMessage:
      "Session 持久化併發修復失敗：嘗試補償讀取已存在的會話紀錄時失敗。",
  },

  // Session 持久化事務中發生非預期的系統級異常
  [APP_AUTH.SESSION_PERSIST_UNKNOWN_ERROR]: {
    errorType: APP_AUTH.SESSION_PERSIST_UNKNOWN_ERROR,
    httpStatus: 500, // Internal Server Error: 伺服器內部錯誤，Session 寫入失敗
    errno: 201103, // XX=20([APP_AUTH]應用程式認證), S=1([INGRESS]入口階段), YYY=103([EXTERNAL]外部交互 - 事務執行未知異常)
    logLevel: "fatal", // Session 失敗代表用戶無法取得合法憑證，需高優先級排查
    isSecurity: false, // 預設為純系統面異常
    forceLogout: true, // 寫入失敗無法發行 Token，必須終止流程
    clientMessage: "登入服務暫時無法使用，請稍後再試。",
    logMessage: "Session 持久化事務崩潰：資料庫寫入或更新發生非預期錯誤。",
  },

  // Session 業務領域中，發生了 Cache 基礎故障
  [APP_AUTH.SESSION_CACHE_FAILURE]: {
    errorType: APP_AUTH.SESSION_CACHE_FAILURE,
    httpStatus: 500,
    errno: 201102, // XX=20(APP_AUTH), S=1(核心登入/註冊流程), YYY=102(憑證/參數/格式錯誤 - 數據存儲格式或操作失敗)
    logLevel: "error",
    isSecurity: false,
    forceLogout: true, // 為了確保流程安全，強制登出
    clientMessage: "登入服務器資料處理失敗，請稍後再試。",
    logMessage: "應用程式會話：身份會話 (Session) 初始持久化失敗，服務不可用。",
  },

  // Session 緩存持久化失敗
  [APP_AUTH.SESSION_CACHE_FAILURE]: {
    errorType: APP_AUTH.SESSION_CACHE_FAILURE,
    httpStatus: 500, // Internal Server Error: 伺服器無法建立有效的會話快取
    errno: 201004, // XX=20([APP_AUTH]應用認證), S=1([INGRESS]入口階段), YYY=004([RUNTIME]單一實體同步異常)
    logLevel: "error", // 快取失敗會導致後續 JWT 校驗無法通過版本比對，屬嚴重功能障礙
    isSecurity: false, // 屬於系統可用性問題，非直接受攻擊之資安威脅
    forceLogout: true, // 無法建立會話快取，代表該次登入無效，必須強制中止
    clientMessage: "伺服器暫時無法建立連線，請稍後再試。",
    logMessage:
      "會話快取同步失敗：無法將使用者 Session (含 version) 寫入 Redis。",
  },

  // 使用者個人資料快取持久化失敗
  [APP_AUTH.PROFILE_CACHE_FAILURE]: {
    errorType: APP_AUTH.PROFILE_CACHE_FAILURE,
    httpStatus: 500, // Internal Server Error: 無法將使用者 Profile 同步至快取層
    errno: 201005, // XX=20([APP_AUTH]應用程式認證), S=1([INGRESS]入口階段), YYY=005([RUNTIME]系統異常 - 單一實體快取同步異常)
    logLevel: "warn", // Profile 屬於非敏感展示數據，快取失敗可由 DB 補償，故設為警告級別
    isSecurity: false, // 純屬快取基礎設施交互異常，不涉及權限或攻擊風險
    forceLogout: false, // 建議：此數據失效不影響會話安全性，應允許回退 DB 查詢而非強制登出
    clientMessage: "系統忙碌中，請重新整理頁面。",
    logMessage:
      "使用者 Profile 快取寫入失敗：Redis 持久化異常，將導致資料庫查詢壓力增加。",
  },

  // OAuth 註冊流程中的持久化崩潰
  [APP_AUTH.OAUTH_REGISTRATION_SYNC_FAILED]: {
    errorType: APP_AUTH.OAUTH_REGISTRATION_SYNC_FAILED,
    httpStatus: 500,
    errno: 201200, // XX=20([APP_AUTH]應用程式認證), S=1([LOGIN]入口/登入註冊), YYY=200([LOGIC]業務狀態 - 身份同步與補償機制徹底失效)
    logLevel: "error", // 系統運維：註冊流程關鍵節點失效，用戶無法產生帳號實體
    isSecurity: false, // 安全評估：屬於流程原子性失效，非安全性攻擊
    forceLogout: true, // 狀態控制：註冊失敗應清除可能殘留的半授權 Session 狀態
    clientMessage: "帳號註冊異常，請嘗試重新登入或聯繫客服。",
    logMessage:
      "應用程式認證：OAuth 實體同步失敗，執行補償讀取後仍無法獲取用戶紀錄。",
  },
  // TODO --- 略過下面 ---------------------

  [APP_AUTH.SESSION_MISSING_SECURITY]: {
    errorType: APP_AUTH.SESSION_MISSING_SECURITY,
    httpStatus: 401,
    errno: 202201, // XX=20(APP_AUTH), S=2, YYY=201(狀態/版本/會話錯誤 - 會話紀錄不存在)
    logLevel: "critical", // 最高等級安全警報
    isSecurity: true, // 最高安全風險
    forceLogout: true, // 安全級別錯誤，需強制登出
    clientMessage: "認證異常，請重新登入。",
    logMessage:
      "AT: 過期檢查時，Cache Session 不存在，可能存在 AT 密鑰挾持風險。",
  },

  // 找不到用戶數據(根據 Session Token 的 user_id )
  [APP_AUTH.USER_PROFILE_NOT_FOUND]: {
    errorType: APP_AUTH.USER_PROFILE_NOT_FOUND,
    httpStatus: 401,
    errno: 202300, // XX=20(APP_AUTH), S=2(Session 處理), YYY=300(數據邏輯錯誤 - 用戶不存在)
    logLevel: "error",
    isSecurity: false,
    forceLogout: true,
    clientMessage: "認證失敗，無法找到您的帳戶資料，請重新登入。",
    logMessage:
      "Session Token 有效，但找不到對應的用戶 Profile (DB/Cache 均無)。",
  },

  // 使用者在登入時輸入了錯誤的密碼
  [APP_AUTH.PASSWORD_INCORRECT]: {
    errorType: APP_AUTH.PASSWORD_INCORRECT,
    httpStatus: 200, // **核心：設定 200，強制讓 Axios 進入 _resolve 成功攔截器**
    errno: 201001, // 業務錯誤碼：20(APP_AUTH), 1(登入流程), 001(密碼錯誤)
    logLevel: "info", // 密碼錯誤為常見業務行為，記錄為 info 即可
    isSecurity: false,
    forceLogout: false, // 非致命錯誤，不需登出
    clientMessage: "使用者名稱或密碼錯誤。", // 簡潔提示
    logMessage: "使用者嘗試登入失敗，提供的密碼錯誤。",
  },
};
