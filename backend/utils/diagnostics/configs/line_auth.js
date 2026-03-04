/** utils/diagnostics/configs/line_auth.js
 * @description
 *
 * 錯誤碼架構規範：六位數分區制 (XX S YYY)
 *
 * --------------------------------------------------------------------------
 * 模塊區間 (XX)：劃分基礎設施或業務領域以及HTTP 狀態映射 (第 1、2 位)
 * --------------------------------------------------------------------------
 * - 10: [LINE_AUTH] LINE 授權服務領域 (OAuth2 流程、LINE API 交互)。
 * - 20: [APP_AUTH] 應用程式內部認證領域 (Session 管理、JWT 簽發/驗證)。
 * - 40: [HTTP_4XX] 客戶端通用語意錯誤映射 (400, 401, 403, 404...)。
 * - 50: [HTTP_5XX] 伺服器通用語意錯誤映射 (500, 502, 503...)。
 * - 90: [INFRA/SYS] 系統核心基礎設施 (網通、全域未捕獲異常)。
 * 
 * --------------------------------------------------------------------------
 * 階段/子模塊 (S)：區分領域內的核心業務階段 (第 3 位)
 * --------------------------------------------------------------------------
 * - 0: [GENERAL] 通用階段或未細分階段。
 * - 1: [INGRESS/LOGIN] 入口/登入註冊 (State 驗證、Code 交換、身份持久化)。
 * - 2: [SESSION/TOKEN] 會話/憑證處理 (Token 解析、版本驗證、JTI 檢查)。
 * - 3: [ROTATION/SYNC] 憑證輪換與同步 (Refresh Token 換領、Cache 同步)。 

 * --------------------------------------------------------------------------
 * 錯誤類型 (YYY)：微觀錯誤分類 (第 4, 5, 6 位)
 * --------------------------------------------------------------------------
 * - 000 - 049: [RUNTIME] 系統異常 -> 代碼執行錯誤或非預期崩潰。
 *   (例：TypeError, ReferenceError, 未捕獲的 Exception)
 * 
 * - 050 - 099: [PROTOCOL] 協議與安全 -> 請求不符合協議規範或安全攔截。
 *   (例：缺失參數、格式非法、CSRF 攔截、State 缺失)
 *   101090 (缺失 State) -> 落在此區間。
 * - 100 - 199: [EXTERNAL] 外部交互 -> 與第三方服務或資料庫交互失敗。
 *   (例：LINE API 逾時、MySQL 斷線、Redis 連線失敗)
 *   101101 (LINE Token API 500) -> 落在此區間。
 * 
 * - 200 - 299: [LOGIC] 業務狀態 -> 邏輯判斷不符預期或狀態失效。
 *   (例：Session 過期、版本不符、資料庫查無此人、重複註冊)
 *   101201 (State 已過期) -> 落在此區間。
 * 
 * - 800 - 899: [DIAGNOSTIC] 診斷追蹤 -> 僅用於開發調試或系統追蹤。
 *   (例：888 Trace)
 * 
 * - HTTP 映射: 若 YYY > 900，通常用於透傳標準 HTTP 後兩位。
 *   (例：400404 -> Not Found)
 */

//* Constant
const { LINE_AUTH } = require("../codes");

//* Exports
module.exports = {
  // LINE OAuth 授權回調 URL，缺失用來防範 CRSF 的 STATE 參數
  [LINE_AUTH.STATE_MISSING]: {
    errorType: LINE_AUTH.STATE_MISSING,
    httpStatus: 403, // Forbidden: 請求因安全校驗未通過而被禁止
    errno: 101090, // XX=10([LINE_AUTH]LINE授權服務), S=1([INGRESS]入口階段), YYY=090([SECURITY]安全攔截 - 缺失 State)
    logLevel: "error", // 涉及資安防護失效，定義為 error
    isSecurity: true, // 標記為資安事件：疑似 CSRF 攻擊或非法入口調用
    forceLogout: true, // 涉及安全風險，必須強制清除所有狀態
    clientMessage: "授權請求無效，請確保從正常管道登入。",
    logMessage:
      "LINE OAuth 授權回調攔截：缺失 State 參數，疑似 CSRF Attack 非法請求。",
  },

  // LINE OAuth 授權回調 URL，返回失敗訊息（例如：用戶拒絕授權）。
  [LINE_AUTH.AUTH_CALLBACK_REJECTED]: {
    errorType: LINE_AUTH.AUTH_CALLBACK_REJECTED,
    httpStatus: 400, // Bad Request: 授權服務回傳錯誤 (屬於客戶端拒絕行為)
    errno: 101091, // XX=10([LINE_AUTH]LINE授權服務), S=1([LOGIN]登入註冊), YYY=091([PROTOCOL]協議規範 - 外部拒絕)
    logLevel: "warn", // 用戶取消授權通常視為警告而非錯誤
    isSecurity: false, // 屬於正常業務流程中的拒絕
    forceLogout: true, // 終止本次登入流程並清理潛在殘留狀態
    clientMessage: "您已取消 LINE 授權，請重新嘗試。",
    logMessage: "LINE OAuth 授權回調受阻：用戶拒絕授權或請求參數有誤。",
  },

  // LINE OAuth 授權回調協議錯誤，缺失關鍵授權碼 CODE
  [LINE_AUTH.CODE_MISSING]: {
    errorType: LINE_AUTH.CODE_MISSING,
    httpStatus: 400, // Bad Request: 請求協議不完整
    errno: 101092, // XX=10([LINE_AUTH]LINE授權服務), S=1([INGRESS]入口階段), YYY=093([PROTOCOL]協議規範 - 缺失 Code)
    logLevel: "error", // 關鍵憑證缺失，視為嚴重流程錯誤
    isSecurity: false, // 較偏向協議錯誤而非惡意攻擊
    forceLogout: true, // 流程無法繼續，強制清理狀態
    clientMessage: "授權流程發生異常，請重新嘗試登入。",
    logMessage:
      "LINE OAuth 授權回調協議錯誤：未發現 error 但同時缺失 code 參數。",
  },

  // Cache 讀取不到 State (屬於內部診斷，隨後會降級查詢 DB)
  [LINE_AUTH.CACHE_OAUTH_STATE_MISSING]: {
    errorType: LINE_AUTH.CACHE_OAUTH_STATE_MISSING,
    httpStatus: 200, // OK: 僅作為內部追蹤，不應導致業務中斷
    errno: 101200, // XX=10([LINE_AUTH]LINE授權服務), S=1([INGRESS]入口階段), YYY=200([LOGIC]業務狀態 - Cache 數據缺失/未命中)
    logLevel: "info", // 緩存失效為系統預期內的行為，紀錄資訊即可
    isSecurity: false, // 快取缺失不代表受攻擊，安全性交由後續 DB 鎖定檢查
    forceLogout: false, // 尚有備援機制，不需中斷用戶流程
    clientMessage: "認證已逾時，請重新操作。",
    logMessage:
      "OAuth State 驗證診斷：Cache 中找不到對應的 State Key，啟動 DB 備援流程。",
  },

  // LINE OAuth 授權回調時，DB 中找不到對應的 State 紀錄 (疑似偽造或過期被清理)
  [LINE_AUTH.DB_OAUTH_STATE_MISSING]: {
    errorType: LINE_AUTH.DB_OAUTH_STATE_MISSING,
    httpStatus: 403, // Forbidden: 請求因安全校驗未通過而被禁止
    errno: 101093, // XX=10([LINE_AUTH]LINE授權服務), S=1([INGRESS]入口階段), YYY=093([PROTOCOL]協議與安全 - 資料庫查無此 State 紀錄)
    logLevel: "warn", // 雖然涉及安全，但可能是用戶操作過慢導致，先以警告紀錄
    isSecurity: true, // 標記為資安事件：無法排除惡意 State 注入之可能性
    forceLogout: true, // 為了確保流程一致性，發生憑證缺失必須重啟所有會話
    clientMessage: "認證請求無效，請重新登入。",
    logMessage: "OAuth 授權回調攔截：DB 查無此 State，疑似惡意請求或跨站攻擊。",
  },

  // LINE OAuth 授權回調時，資料庫中查到 State 紀錄但已過期 (TTL 超時)
  [LINE_AUTH.DB_OAUTH_STATE_EXPIRED]: {
    errorType: LINE_AUTH.DB_OAUTH_STATE_EXPIRED,
    httpStatus: 401, // Unauthorized: 憑證已過期，客戶端需重新進行身份驗證
    errno: 101201, // XX=10([LINE_AUTH]LINE授權服務), S=1([INGRESS]入口階段), YYY=201([LOGIC]業務狀態 - State 紀錄已過期)
    logLevel: "info", // 屬於正常的 session 逾時現象，記錄資訊供維運參考即可
    isSecurity: false, // 紀錄確實存在於系統內，僅是時效問題，不視為惡意攻擊
    forceLogout: true, // 授權憑證已失效，必須引導用戶回登入起點以清理過時狀態
    clientMessage: "登入逾時，請重新嘗試。",
    logMessage: "OAuth 授權回調受阻：DB:OAuthState 存在數據但已超過 TTL 效期。",
  },

  // LINE 持久化操作缺失唯一識別碼 (id 與 sub 皆為空)
  [LINE_AUTH.MISSING_LINE_UPSERT_UNIQUE_KEY]: {
    errorType: LINE_AUTH.MISSING_LINE_UPSERT_UNIQUE_KEY,
    httpStatus: 400, // StatusCode 定義: 請求參數錯誤，無法定位目標紀錄
    errno: 101202, // XX=10([LINE_AUTH]LINE授權服務), S=1([INGRESS]入口階段), YYY=202([LOGIC]業務狀態 - 缺失唯一識別碼)
    logLevel: "warn", // 屬於代碼調用邏輯異常，但不至於導致系統崩潰，設為警告
    isSecurity: false, // 純屬內部傳參錯誤，非外部攻擊行為
    forceLogout: true, // 無法定位用戶身份，必須清理狀態強制重新登入
    clientMessage: "認證請求無效，請重新嘗試。",
    logMessage: "LINE 憑證 Upsert 失敗：調用參數中缺少關鍵識別標記 (id/sub)。",
  },

  // 併發衝突補償機制失效 (在 UniqueConstraint 衝突後重新 FindOne 仍拿不到數據)
  [LINE_AUTH.UPSERT_COMPENSATION_FAILED]: {
    errorType: LINE_AUTH.UPSERT_COMPENSATION_FAILED,
    httpStatus: 500, // Internal Server Error: 伺服器內部錯誤，併發修復邏輯崩潰
    errno: 101103, // XX=10([LINE_AUTH]LINE授權服務), S=1([INGRESS]入口階段), YYY=103([EXTERNAL]外部交互 - 併發補償修復失敗)
    logLevel: "error", // 高併發下的補償機制失靈，代表資料庫狀態極度異常，需介入排查
    isSecurity: false, // 屬於資料庫競爭衝突，非直接資安威脅
    forceLogout: true, // 數據一致性受損，必須中斷該次授權事務
    clientMessage: "伺服器忙碌中，請稍後再試。",
    logMessage:
      "LINE 憑證持久化關鍵錯誤：併發衝突修復機制未能成功載入對手建立的紀錄。",
  },

  // LINE 帳號實體同步至資料庫失敗
  [LINE_AUTH.LINE_PROFILE_SYNC_FAILED]: {
    errorType: LINE_AUTH.LINE_PROFILE_SYNC_FAILED,
    httpStatus: 500, // Internal Server Error: LINE 帳號資料寫入/更新失敗
    errno: 101104, // XX=10([LINE_AUTH]), S=1([INGRESS]), YYY=004([RUNTIME]單一實體同步異常)
    logLevel: "error", // 單一實體同步失敗，需檢查資料庫 Schema 或欄位長度
    isSecurity: false,
    forceLogout: true,
    clientMessage: "帳號同步失敗，請稍後再試。",
    logMessage: "LINE Profile 同步事務受阻：單一實體持久化發生非預期錯誤。",
  },

  // LINE 憑證已存在於系統，但查無與 User 表的關聯紀錄
  [LINE_AUTH.IDENTITY_LINK_MISSING]: {
    errorType: LINE_AUTH.IDENTITY_LINK_MISSING,
    httpStatus: 500, // Internal Server Error: 伺服器內部錯誤，數據結構斷裂
    errno: 101203, // XX=10([LINE_AUTH]LINE授權服務), S=1([INGRESS]入口階段), YYY=203([LOGIC]業務狀態 - 身份關聯數據遺失)
    logLevel: "error", // 數據一致性受損，需人工介入檢查數據完整性
    isSecurity: false, // 屬於數據維修問題，非外部安全威脅
    forceLogout: true, // 無法完成身份映射，必須終止會話
    clientMessage: "帳號聯結異常，請聯繫客服處理。",
    logMessage:
      "數據完整性警報：檢索到 LINE 憑證但 UserIdentityLink 紀錄遺失。",
  },

  // LINE 憑證持久化事務中發生非預期的系統級異常
  [LINE_AUTH.AUTH_PERSIST_TXN_UNKNOWN_ERROR]: {
    errorType: LINE_AUTH.AUTH_PERSIST_TXN_UNKNOWN_ERROR,
    httpStatus: 500, // Internal Server Error: 伺服器內部錯誤，事務執行期間發生崩潰
    errno: 101102, // XX=10([LINE_AUTH]LINE授權服務), S=1([INGRESS]入口階段), YYY=102([EXTERNAL]外部交互 - 事務執行未知異常)
    logLevel: "fatal", // 事務內部的未知崩潰可能導致資料不一致，定為最高級別警報
    isSecurity: false, // 除非捕獲特定特徵，否則預設為系統異常
    forceLogout: true, // 事務崩潰代表會話建立失敗，必須強制登出
    clientMessage: "登入服務發生系統錯誤，請稍後再試。",
    logMessage: "LINE 憑證持久化事務受阻：發生非預期的代碼或環境異常。",
  },
  // TODO --- 略過下面 ---------------------

  [LINE_AUTH.STATE_EXPIRED]: {
    errorType: LINE_AUTH.STATE_EXPIRED,
    httpStatus: 401, // Unauthorized
    errno: 101091, // XX=10(LINE_AUTH), S=1(核心登入流程), YYY=091(通用/系統層錯誤 - 安全檢查失敗)
    logLevel: "info", // 正常流程或閒置導致
    isSecurity: true, // 潛在的資安風險
    forceLogout: true, // State 失效或過期
    clientMessage: "授權憑證過期，請重新登錄。",
    logMessage:
      "使用防範 CRSF 的 STATE 參數查詢 CACHE，卻找不到匹配數據，可能是 TTL 導致被刪除，也可能是 CSRF Attack",
  },

  // TODO -----------------------
};
