// ! [擴充用] ------ 以下是 Line RT / AT 刷新機制 -----------

/**
 * 執行 RT 無感刷新作業，包含會話狀態檢查、數據完整性校驗，並在成功時，
 * 透過 LINE API 取得新憑證、更新 DB/Cache 的持久化數據。
 *
 * @param {object} cookies - 請求中的 Cookies 存取物件，用於取得 RT-C。
 * @returns {Promise<object>} - 統一返回結構，包含：
 * - status: 'LOGOUT' (無 RT) 或 'REFRESHED_RT_SUCCESS' (成功刷新)
 * - payload: 最新的用戶 Profile 數據。
 * - new_at: 新頒發的 Access Token (字串)。
 * - new_rt: 新頒發的 Refresh Token (字串)。
 * @throws {ServiceLayerProcessError} - 處理所有業務或數據完整性錯誤，包括：
 * - RT 簽名無效/過期 (本地檢查失敗)。
 * - Session 版本不匹配 (資安錯誤，防止 Token 挾持)。
 * - 資料庫數據完整性錯誤 (DB 缺失 Identity 或 LineData 記錄)。
 * - RT 官方過期 (需強制重新授權)。
 */
async function verifyRTAndrefreshTokens(cookies) {
  const RT = cookies.get(COOKIE_POLICY.LINE.RT.COOKIE_NAME);

  if (!RT) {
    // 使用者無登入/授權狀態
    return { status: "LOGOUT", payload: undefined };
  }

  // 驗證 RT (簽名、格式、未過期)
  const payload = await _verifyLineRT(RT);

  const { version, user_id } = payload;

  // 取得 session
  const session = await _verifyLineSession({ version, user_id }, "RT");

  // 找出 DB:identity 數據條目
  const identityData_in_db = await S_DB_IdentityLink.getIdentityLink({
    user_id,
  });

  // 防禦性編程：Identity 數據缺失 (數據完整性錯誤)
  if (!identityData_in_db || !identityData_in_db.line_id) {
    // [不合理情況] JWT 有效但 DB 找不到匹配的 identityLink 鏈接記錄。
    // 這表示在初次登入/持久化時，DB 寫入操作失敗或數據被意外刪除。

    // 刪除相關 session，促使前端所有既存 token 失效
    await S_Cache_Session.logout(user_id);

    const code = ERR_CODES.DB.DATA_INTEGRITY_MISSING_IDENTITY;
    const message = `數據完整性錯誤：RT 有效，但找不到 user_id (${user_id}) 對應的 Identity 鏈接紀錄。`;
    throw new ServiceLayerProcessError(message, code, { user_id });
  }

  const { line_id } = identityData_in_db;
  // 找出 DB:Line 條目數據
  const lineData_in_db = await S_DB_Line.getDataByLineId(line_id);

  // 防禦性編程：Line 帳號數據缺失 (數據完整性錯誤)
  if (!lineData_in_db) {
    // [不合理情況] Identity 存在但找不到對應的 LINE 帳號數據。
    // 這表示在初次登入/持久化時，DB 寫入操作失敗或數據被意外刪除。

    // 刪除相關 session，促使前端所有既存 token 失效
    await S_Cache_Session.logout(user_id);

    const code = ERR_CODES.DB.DATA_INTEGRITY_MISSING_LINE_RECORD;
    const message = `數據完整性錯誤：找到 Identity 鏈接但找不到 line_id (${line_id}) 對應的 Line 帳號數據。`;
    throw new ServiceLayerProcessError(message, code, { line_id });
  }

  if (!lineData_in_db.rt) {
    // 代表先前曾因為確認過 Line RT 過期已刪除相關紀錄
    // 依據後端的架構思路，此情況不合理：
    // - 考慮到 [ Line RT > RT-C maxAge 效期 ]，故當前 Line RT 不存在的情況下，前端請求不可能攜帶 RT-C 前來後端
    // - 考慮到 [ Line RT > sessoin ttl ]，故當前 Line RT 不存在的情況下，session 數據也不應該存在

    // 刪除相關 session，促使前端所有既存 token 失效
    await S_Cache_Session.logout(user_id);

    const code = ERR_CODES.DB.LINE_RT_INCONSISTENCY;
    const message = `數據一致性錯誤：User ID (${user_id}) 的 LINE RT 已從 DB 清除，但客戶端仍持有有效 RT-C/Session。`;
    throw new ServiceLayerProcessError(message, code, { user_id, line_id });
  }

  const { rt, rt_exp_at } = lineData_in_db;
  // Line RT 過期檢查(防禦編程)
  let now = new Date();
  let isExpired =
    now > rt_exp_at ||
    Math.floor(now.getTime() / 1000) >= session.rt_exp_ts_sec;

  if (isExpired) {
    // 依據後端的架構思路，此情況不合理：
    // - 考慮到 [ Line RT > session ttl ]，既然 Line RT 超時，則 session 不應該存在

    await seq.transaction(async (t) => {
      // 廢棄 DB 的 RT 記錄，防止後續意外使用。
      await S_DB_Line.clearRT(line_id);

      // 刪除相關 session，促使前端所有既存 token 失效
      await S_Cache_Session.logout(user_id);
    });

    //   拋出錯誤，強制前端引導用戶重新進行 LINE 授權。
    const code = ERR_CODES.LINE_AUTH.RT_EXPIRED_REAUTH;
    const message = "LINE Refresh Token 服務器紀錄已過期，必須重新授權。";
    throw new ServiceLayerProcessError(message, code, {
      user_id,
      line_id: identityData_in_db.line_id,
    });
  }

  // 使用 Line RT 向 Line Login API 發出請求
  const { access_token, refresh_token, expires_in } =
    await S_OAuth.rotateLineCredential(rt);
  // 更新 session 數據

  // 更新 DB 數據

  // 響應 使用者資訊 + AT + RT
}

async function hardIssueLineAT({ user_id, version }) {
  const access_token = await S_Cache.Session.getLineAT(user_id);
  const { email, name, picture } = await S_OAuth_Line.fetchLineUserProfile(
    access_token
  );
  const userInfo = { user_id, email, name, picture };
  const payload = { ...userInfo, version };
  const AT = await _createCookiePayload(
    payload,
    SECRET_KEY.LINE.COOKIE_TOKEN.AT_KEY,
    COOKIE_POLICY.LINE.AT
  );
  return { userInfo, AT };
}

async function softIssueLineAT({
  user_id,
  version,
  email,
  name,
  picture,
  cookie_exp_ts_sec,
}) {
  return await _createCookiePayload(
    { user_id, version, email, name, picture, cookie_exp_ts_sec },
    SECRET_KEY.LINE.COOKIE_TOKEN.AT_KEY,
    COOKIE_POLICY.LINE.AT
  );
}

/**
 * 認證服務層核心函數：檢查請求中攜帶的 AT 和 RT 是否有效，並決定後續流程 (有效/過期刷新/要求重登)。
 * @async
 * @param {object} cookies - Koa Context 的 cookies 物件，用於讀取 AT 和 RT。
 * @returns {Promise<object>} - 返回包含 'status' (操作狀態) 和 'session' (用戶數據) 的結果物件。
 * @throws {SystemError} - 拋出所有技術錯誤或安全錯誤。
 */
async function checkLineAT(cookies) {
  const access_token = cookies.get(COOKIE_POLICY.LINE.AT.COOKIE_NAME);

  if (!access_token) {
    // 嘗試 ** RT 無感刷新流程 **
    return { status: "CHECK_RT", payload: undefined };
  }

  // 驗證 AT (簽名、格式、未過期)
  const { isExpired, payload } = await _verifyLineAT(access_token);

  const { user_id, name, email, picture, version, cookie_exp_ts_sec } = payload;

  // 進行 version 匹配，則 AT 仍為當前最新一次的登入紀錄，進行 **由 AT 引導的無感刷新**
  // 確認 Session 狀態與版本的安全檢查
  const session = await _verifyLineSession({ user_id, version }, "AT");

  // ---- version 匹配通過

  // AT 仍新鮮，直接 PASS！
  if (!isExpired) {
    return { status: "AT_VALID", payload };
  }

  // ---- AT 已過新鮮期
  // 判斷進行 硬式 or 軟式 的 **AT 無感刷新 **

  // new AT 新鮮效期絕對時間 = 當前時間 + AT 新鮮效期
  let new_at_exp_ts_sec = Math.floor(
    (new Date().getTime() + COOKIE_POLICY.LINE.AT.JWT_EXP_MSEC) / 1000
  );

  // [ new AT 新鮮效期絕對時間 + 緩衝時間 ] < [ 當前 AT-C 的有效期 ]
  if (new_at_exp_ts_sec + 60 < cookie_exp_ts_sec) {
    // 進行 **AT 軟式無感刷新**
    return { status: "SOFT_ISSUE_AT", payload };
  }

  // new AT-C 有效期 = 當前時間 + AT-C 有效期
  let new_at_cookie_maxAge_sec = Math.floor(
    (new Date().getTime() + COOKIE_POLICY.LINE.AT.COOKIE_OPTIONS.maxAge) / 1000
  );

  // [ new AT-C 有效期 ] < [ 當前 Line AT 的有效期 ]
  if (new_at_cookie_maxAge_sec < session.at_exp_ts_sec) {
    // 進行 **AT 硬式無感刷新**
    return { status: "HARD_ISSUE_AT", payload };
  }

  // 嘗試 ** RT 無感刷新流程 **
  return { status: "CHECK_RT", payload: undefined };
}

async function _verifyLineAT(access_token) {
  // 取得密鑰
  let payload = undefined;
  let isExpired = false;

  try {
    payload = await jwt.asyncVerify(
      access_token,
      SECRET_KEY.LINE.COOKIE_TOKEN.AT_KEY
    );
  } catch (verifyErr) {
    // 超時
    if (verifyErr instanceof jwt.TokenExpiredError) {
      // 標示超時
      isExpired = true;
      // 解碼取得 payload
      payload = jwt.decode(access_token);
    } else {
      // 其他錯誤
      const message = `Line AT 驗簽時，發生錯誤`;
      const code = ERR_CODES.LINE_AUTH.AT_INVALID_SIGNATURE;
      throw new ServiceLayerProcessError(message, code, verifyErr);
    }
  }
  return { payload, isExpired };
}

/**
 * 核心安全檢查：驗證 Token payload 攜帶的版本號與後端 Session 狀態是否一致。
 * 此函數為 Token 驗證的第二道防線，專門處理資安相關的狀態不匹配錯誤。
 *
 * @private
 * @async
 * @param {object} payload - 從 AT 或 RT 解碼/驗證後得到的 payload ({ user_id, version })。
 * @param { string } tokenType - 指示當前驗證的是 Access Token (AT) 還是 Refresh Token (RT)。
 * @returns {Promise<object>} - 如果通過驗證，返回 Session 物件。
 * @throws {SystemError} - SystemError。
 */
async function _verifyLineSession({ user_id, version }, tokenType) {
  const session = await S_Cache.Session.getLineSession(user_id);
  // Session 不存在 (最高風險)
  // AT/RT 有效，但後端 Session 丟失均被視為安全異常。
  if (!session) {
    ERR_CODES.LINE_AUTH.RT_SESSION_MISSING_SECURITY;
    const code = ERR_CODES.LINE_AUTH[`${tokenType}_SESSION_MISSING_SECURITY`];
    const message = `${tokenType}-C JWT 驗證通過，卻查找不到相應的 SESSION。`;
    throw new ServiceLayerProcessError(message, code, { tokenType, user_id });
  }
  // 版本不匹配 (高風險)
  // Token 版本與 Session 內儲存的版本不一致，表示 Token 已廢棄（舊設備/挾持風險）。
  if (session.version !== version) {
    const code = ERR_CODES.LINE_AUTH[`${tokenType}_VERSION_MISMATCH_SECURITY`];
    const message = `${tokenType}-C JWT 驗證通過，但 payload 與 SESSION 的 version 不匹配。`;
    throw new ServiceLayerProcessError(message, code, {
      tokenType,
      user_id,
      version,
    });
  }
  // 返回 Session 供後續流程使用 (例如：無感刷新)
  return session;
}

async function _verifyLineRT(refresh_token) {
  // 取得密鑰
  let payload = undefined;

  try {
    payload = await jwt.asyncVerify(
      refresh_token,
      SECRET_KEY.LINE.COOKIE_TOKEN.RT_KEY
    );
  } catch (verifyErr) {
    // 其他錯誤
    const message = `Line RT 驗簽時，發生錯誤`;
    const code = ERR_CODES.LINE_AUTH.RT_INVALID_SIGNATURE;
    throw new ServiceLayerProcessError(message, code, verifyErr);
  }
  return payload;
}
