// task/state.js

// _Modules
const { logger, Diagnostics } = require("../utils");
const S = require("../service");

// Constant
const { tracer } = Diagnostics;
const { State: S_Auth_State } = S.Auth;

const provider = "Task";
const CLEAN_STATE_INTERVAL_MSEC = 10 * 60 * 1000; // 10 分鐘

// Public

function createOAuthStateCleaner() {
  const component_name = "task.auth.state_cleaner";
  let flow_stage = "TASK_CLEANUP_EXPIRED_STATES";
  let timer = null;

  return {
    start: (interval_ms = CLEAN_STATE_INTERVAL_MSEC) => {
      if (timer) {
        logger.warn(
          {
            event: "REDUNDANT",
            component_name,
            interval_ms,
          },
          "[Task Warn] State Cleaner 偵測到重複啟動，重置計時器。",
        );
        clearInterval(timer);
      }

      async function runner() {
        try {
          const count = await S_Auth_State.cleanExpired();
          if (count > 0) {
            logger.info(
              {
                event: "SUCCESS",
                component_name,
                affected_rows: count, // 這是之後追蹤資料庫負擔的重要指標
              },
              `[Task] Cleaned ${count} OAuthState records`,
            );
          }
        } catch (error) {
          tracer.emitTrace(error, "Task 定時清理 Oauth State 發生異常", {
            provider,
            component_name,
            flow_stage,
            user_id: "SYSTEM",
          });
        }
      }

      logger.info(
        {
          component_name,
          event: "START",
          interval_ms,
        },
        `[Task Start] State Cleaner 啟動 (週期: ${interval_ms}ms)`,
      );

      //   馬上執行一次
      runner();

      //   定時器調用
      timer = setInterval(runner, interval_ms);

      //   返回定時器取消機制
      return () => {
        clearInterval(timer);
        timer = null;
        logger.info(
          {
            component_name,
            event: "SHUTDOWN",
          },
          `[Task Stop] State Cleaner 已停止`,
        );
      };
    },
  };
}

module.exports = {
  createOAuthStateCleaner,
};
