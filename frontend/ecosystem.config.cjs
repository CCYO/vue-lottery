// frontend/ecosystem.config.js

const MONO_CONFIG = require("../monorepo.config");

const { resolve } = require("path");
const pkg = require(resolve(__dirname, "./package.json"));
const env = process.env.NODE_ENV ? process.env.NODE_ENV : "production";

const dir = {
  production: "prod",
  staging: "staging",
};

module.exports = {
  apps: [
    {
      name: `${dir[env]}|${pkg.name}`,
      // 這是 Nuxt 打包後的進入點
      script: "./.output/server/index.mjs",
      cwd: resolve(__dirname), // 強制鎖定在 frontend 目錄
      // 透過 PM2 注入環境變數，這會覆蓋所有 .env 檔案
      env: {
        NODE_ENV: env,
        // ✨ 直接從中央配置讀取，不暴露在指令，也不需 .env
        PORT: MONO_CONFIG.ports.prod.frontend,
        HOST: "0.0.0.0",
      },
      // PM2 的管理功能
      instances: "max", // 根據 CPU 核心數開啟多個實例 (Cluster Mode)
      exec_mode: "cluster", // 開啟集群模式
      autorestart: true, // 崩潰自動重啟
      watch: false, // 生產環境不建議開啟 watch
    },
  ],
};
