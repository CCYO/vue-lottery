// ! [擴充用] ------ 以下是 Line RT / AT 刷新機制 -----------

// 驗證與刷新會話狀態
// [請協助提供註釋]
async function verifyAndRefreshSession(cookies) {
  try {
    const { status, payload } = await S_Auth_LineAdapter.checkLineAT(cookies);
    let userInfo = undefined;
    let newToken = {};

    switch (status) {
      case "AT_VALID":
        const { user_id, name, email, picture } = payload;
        userInfo = { user_id, name, email, picture };
        break;
      case "SOFT_ISSUE_AT":
        newToken.AT = await S_Auth_LineAdapter.softIssueLineAT(payload);
        break;
      case "HARD_ISSUE_AT":
        const { AT, userInfo } = await S_Auth_LineAdapter.hardIssueLineAT(
          payload
        );
        break;
      case "CHECK_RT":
        await S_Auth_LineAdapter.verifyRTAndrefreshTokens(cookies);
    }

    // ...待設計
  } catch (err) {
    // 錯誤處理
  }
}
