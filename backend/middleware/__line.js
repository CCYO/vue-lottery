// ! [擴充用] ------ 以下是 Line RT / AT 刷新機制 -----------
// 取得使用者資訊 + 確認會話狀態
// [請協助提供註釋]
async function handleProfileAndSessionCheck(ctx) {
  const result_by_AT = S.Auth.verifyAndRefreshSession(ctx.cookies);

  if (result_by_AT.status === "AT_VALID") {
    const { userInfo } = result_by_AT.data;
    ctx.body = new SuccModel({ userInfo });
    return;
  }

  // 進行 **AT 無感刷新**
  if (result_by_AT.status === "RE_ISSUE_AT") {
    const { userInfo, claims } = result_by_AT.data;
    const AT_JWT = await S.OAuth.reIssueAT(claims);
    ctx.cookies.set(AT_JWT.name, AT_JWT.jwt, AT_JWT.options);
    ctx.body = new SuccModel({ userInfo });
    return;
  }

  let result_by_RT;
  // 嘗試 **RT 無感刷新**
  if (result_by_AT.status === "CHECK_RT") {
    result_by_RT = await S.OAuth.retrieveLineProfileByRT(ctx.cookies);
  }

  if (result_by_RT.status === "RETRIEVE_LINE_PROFILE") {
    const { userInfo, line } = result_by_RT.data;
    await S.OAuth.fetchUserProfileFromLine(line.at);
  }

  if (result_by_RT.status === "RETRIEVE_LINE_RT") {
    const { userInfo } = result_by_RT.data;
  }

  switch (status) {
    //
    case "AT_VALID":
      ctx.body = new SuccModel(payload);
      return;
    case "AT_EXPIRED_VALID_SESSION":
      // AT 引導的無感刷新:僅需要單純重簽即可
      const { name, jwt, options } = await S.line_auth.issueAccessToken(
        payload
      );
      ctx.cookies.set(name, jwt, options);
      ctx.body = new SuccModel(payload);
      return;
    case "RT_VALID_FOR_ROTATION":
      // 向 LINE 申請新憑證 (Access Token 和 Refresh Token)
      const newCredential = await S.line_auth.rotateLineCredential(
        payload.user_id
      );

      // 以新的 Line Access Token 取得用戶資料
      const userInfo = await S.line_auth.fetchUserProfileFromLine(
        newCredential.access_token
      );

      // 更新 Line Auth Session (Cache 層 Version Rotation)
      //
      // 將所有相關數據封裝到一個物件中
      const userState = { ...payload, ...userInfo };

      let version = await S.line_auth.updateAccessTokenSession({
        access_token: newCredential.access_token,
        exp: newCredential.access_token_exp,
        user_id: userState.user_id,
      });

      // 持久化儲存 Line 數據 (DB 層 Refresh Token 更新)

      try {
        await S.line_auth.persistUserProfile({
          refresh_token: newCredential.refresh_token,
          user_id: userState.user_id,
          email: userState.email,
          name: userState.name,
          picture: userState.picture,
        });
      } catch (err) {
        // 補償機制：DB 更新失敗，刪除稍早更新的 Line Auth Session
        await S.line_auth.deleteSessionByUserId(userState.user_id);
        // 拋出系統級錯誤，讓 Global Error Middleware 處理
        throw new SystemError(SYSTEM.DB_PERSISTENCE_FAILED, err);
      }

      // 重簽 Access Token 與 Refresh Token
      const AT_JWT = await S.line_auth.issueAccessToken({
        user_id: userState.user_id,
        version,
        email: userState.email,
        name: userState.name,
        picture: userState.picture,
      });
      const RT_JWT = await S.line_auth.issueRefreshToken({
        user_id: userState.user_id,
        version,
      });

      ctx.cookies.set(AT_JWT.name, AT_JWT.jwt, AT_JWT.options);
      ctx.cookies.set(RT_JWT.name, RT_JWT.jwt, RT_JWT.options);

      // 響應用戶資訊
      ctx.body = new SuccModel({
        user_id: userState.user_id,
        name: userState.name,
        picture: userState.picture,
        email: userState.email,
      });
      return;

    // 其他函數內代碼
    case "NO_TOKEN":
    default:
      const {
        httpStatus,
        errno,
        clientMessage: message,
      } = _ERR_CONF[_ERR_CODE.NO_TOKEN];
      ctx.status = httpStatus;
      ctx.body = new ErrModel({
        errno,
        message,
      });
  }
}
