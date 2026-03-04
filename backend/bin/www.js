#!/usr/bin/env node
/**
 * Module dependencies.
 */

//  NODEJS
const http = require("http");
const fs = require("fs");
const { resolve } = require("path");

// _Module
const Task = require("../task");
const app = require("../app");
const { logger } = require("../utils");
// Constant
const { State: T_State } = Task;

// NPM
const dotenv = require("dotenv");

//* 設定環境變量

// 載入共用配置
dotenv.config({ path: resolve(__dirname, `../_config/.env`) });

// 當前模式的配置檔路徑
const path_mode_config = resolve(
  __dirname,
  `../_config/.env.${process.env.NODE_ENV}`,
);

// 載入當前模式的配置
if (fs.existsSync(path_mode_config)) {
  dotenv.config({
    path: path_mode_config,
    override: true,
  });
}

/**
 * Create HTTP server.
 */

let server = http.createServer(app.callback());

/**
 * Listen on provided port, on all network interfaces.
 */
const port = normalizePort(process.env.NODE_PORT);

server.listen(port);
server.on("error", onError);
server.on("listening", onListening);

/**
 * Normalize a port into a number, string, or false.
 */

function normalizePort(val) {
  let port = parseInt(val, 10);

  if (isNaN(port)) {
    // named pipe
    return val;
  }

  if (port >= 0) {
    // port number
    return port;
  }

  return false;
}

/**
 * Event listener for HTTP server "error" event.
 */

function onError(error) {
  if (error.syscall !== "listen") {
    throw error;
  }

  let bind = typeof port === "string" ? "Pipe " + port : "Port " + port;
  const error_code = error.code;
  // handle specific listen errors with friendly messages
  switch (error_code) {
    case "EACCES":
      logger.fatal(
        { component_name, event: "CRASH", error_code, bind },
        "Requires elevated privileges",
      );
      process.exit(1);
    case "EADDRINUSE":
      logger.fatal(
        { component_name, event: "CRASH", error_code, bind },
        "Port is already in use",
      );
      process.exit(1);
    default:
      throw error;
  }
}

/**
 * Event listener for HTTP server "listening" event.
 */

async function onListening() {
  const component_name = "bin.www.onListening";
  let addr = server.address();
  let bind = typeof addr === "string" ? "pipe " + addr : "PORT: " + addr.port;
  const version = process.version;
  const env = process.env.NODE_ENV;
  logger.info(
    { component_name, event: "START", version, env, bind },
    "NODE.JS Server instance is now online",
  );

  const oauthStateCleaner = T_State.createOAuthStateCleaner();
  const stopClear = oauthStateCleaner.start();

  function shutdown() {
    logger.info(
      { component_name, event: "SHUTDOWN" },
      "Received termination signal",
    );
    stopClear();
    process.exit(0);
  }

  // 多數容器環境（如 Docker, Kubernetes）或 PaaS 服務（如 Heroku, Google Cloud）
  // 關閉伺服器時會發送 SIGTERM 而非 SIGINT。
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
