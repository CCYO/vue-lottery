import { fileURLToPath, URL } from "node:url";

import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import vueJsx from "@vitejs/plugin-vue-jsx";
import vueDevTools from "vite-plugin-vue-devtools";

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue(), vueJsx(), vueDevTools()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  // 通常適用範圍是開發環境
  server: {
    // 允許響應的主機名
    // 默認值: ["localhost" , ".localhost"]
    // allowedHosts: ["dev-vue-monorepo.ccyo.work"],
    allowedHosts: ["dev-vue-shop.ccyo.work"],
    port: 8080,
    hmr: {
      // HMR 連線路徑
      path: "/vite-hmr",
    },
    // --------------------------------
    // 若無 NGINX，需要以下配置
    // --------------------------------
    // 向後端伺服器發送請求的代理設定
    // proxy: {
    //   "/api": "http://localhost:8082",
    // },
    // devServer 監聽位置（默認值'localhost'), true 與 0.0.0.0 代表所有地址。
    // host: "xxxx.ccyo.work",
  },
});
