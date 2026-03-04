/** utils/diagnostics/configs/index.js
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

// 系統級別的錯誤配置
const SYSTEM = require("./system");

const DB = require("./db");

// service 級別的錯誤配置
const APP_AUTH = require("./app_auth");
const LINE_AUTH = require("./line_auth");
const LINE_OAUTH = require("./line_oauth");

// 以 server 級別劃分各自的錯誤配置
const ERR_CONFIGS = { SYSTEM, DB, APP_AUTH, LINE_AUTH, LINE_AUTH };
// 扁平化的查找表，所有錯誤配置的集合，供 ErrModel 透過 errorType 查表
const ERR_REGISTRY = {
  ...SYSTEM,
  ...DB,
  ...APP_AUTH,
  ...LINE_AUTH,
  ...LINE_OAUTH,
};

module.exports = {
  ERR_REGISTRY,
  ERR_CONFIGS,
};

// AI 指令說明：
// 「請參考下方 [XX S YYY 錯誤碼規範] 調整代碼註釋，並嚴格遵循格式要求：
// 1.結構化行內註釋：
// - 配置頂部：需有一行該錯誤定義的中文簡述。
// - httpStatus：格式為 [HTTP Standard Name]: [原因簡述]。
// - errno：嚴格執行 三段式結構。格式為 XX=..([TAG]頂層中文), S=..([TAG]頂層中文), YYY=..([TAG]頂層中文 - 業務具體原因)。
// - logLevel / isSecurity / forceLogout：簡述說明設置該值原因。
// 2. 標籤精確擇一：從聯集標籤（如 INGRESS/LOGIN）中挑選最符合現況的一個 [TAG]。
// 3. 三段式註釋結構：格式為 XX=..([TAG]頂層中文), S=..([TAG]頂層中文), YYY=..([TAG]頂層中文 - 業務具體原因)。
// 4. 語意對齊：前方的『頂層中文』必須與規範定義之描述完全一致。
// 5. 編號邏輯隔離：若代碼中出現 // TODO --- 略過 等忽略標記，嚴禁參考該區塊內的 errno 編號。請僅針對『當前審視中』的配置進行 YYY 的連號遞增分配，確保編號緊湊且不被舊代碼干擾。
// 6. 邊界擴充預警：若遇到現有規範無法涵蓋的新業務（如新的 XX 區間或 S 階段），請先提出擴充建議，待我確認後再進行代碼調整。
// [XX S YYY 錯誤碼規範]：
// XX (模塊): 10[LINE_AUTH]LINE授權服務, 20[APP_AUTH]應用程式認證, 90[INFRA/SYS]系統核心基礎設施
// S (階段): 0[GENERAL]通用階段, 1[INGRESS/LOGIN]入口/登入註冊, 2[SESSION/TOKEN]會話/憑證處理, 3[ROTATION/SYNC]憑證輪換與同步
// YYY (類型): 000-049[RUNTIME]系統異常, 050-099[PROTOCOL]協議與安全, 100-199[EXTERNAL]外部交互, 200-299[LOGIC]業務狀態, 800-899[DIAGNOSTIC]診斷追蹤」
