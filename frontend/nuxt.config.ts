/** frontend/nuxt.config.ts
 *
 */
import MONO_CONFIG from "../monorepo.config";
import { fileURLToPath } from "node:url";

export default defineNuxtConfig({
  /** 開發期草稿
   * - 用途：執行 `nuxt dev` 時，Nuxt 會在此生成臨時檔案（如自動導入類型、Vue 快取）。
   * - 特性：為了開發效率存在，體積大且雜亂，不適合部署。
   */
  // buildDir: '.nuxt',

  nitro: {
    /** 正式打包產物
     * - 用途：執行 `nuxt build` 時，Nitro 引擎會將整站打包成可獨立運行的資料夾。
     * - 特性：這是「最終成品」。部署時僅需此資料夾，執行 `node .output/server/index.mjs` 即可。
     * - Turbo 關聯：對應 turbo.json 內 outputs 的 ".output/**"。
     */
    //   output: { dir: '.output' }
    // 靜態資源壓縮優化：Nitro 在 Vite 完成工作後，會去掃描整個 .output/public/ 資料夾
    // （包含根目錄的 public/** 以及 Vite 產出的 _nuxt/**），並為它們逐一生成 .gz。
    compressPublicAssets: true,
  },

  // [時間戳記]：告訴 Nuxt 使用哪一天的預設規範。這不是專案日期，而是為了防止未來 Nuxt 版本更新時行為跑掉。
  compatibilityDate: "2025-07-15",

  // [開發者工具]：啟用 Nuxt 強大的瀏覽器除錯面板。
  devtools: { enabled: true },

  // [目錄映射]：核心配置(Nuxt4 默認是 "app/")。強制 Nuxt 去 src/ 找你的程式碼，對齊原本 Monorepo 的結構。
  srcDir: "src/",

  /**
   * [前瞻性配置]：橋樑作用。
   * 確保你的專案雖然跑在目前版本，但行為規範（如目錄掃描、路由邏輯）全面對齊 Nuxt 4 最新標準。
   */
  future: {
    compatibilityVersion: 4,
  },

  // [路徑別名]：讓你繼續在程式碼中使用 @/ 指向 src 目錄，開發手感跟原本 Vue 3 一模一樣。
  alias: {
    "@": fileURLToPath(new URL("./src", import.meta.url)),
  },

  css: ["@/assets/base.css", "@/assets/main.css"],

  devServer: {
    port: MONO_CONFIG.ports.dev.frontend,
    host: MONO_CONFIG.hosts.frontend,
  },
  sourcemap: {
    server: true,
    client: true,
  },

  // components/** --> 蒐集所有 vue --> 全專案引入 --> vue 組件
  // composables/ --> 蒐集 1st ts, js --> 全專案引入 --> 組合是函數
  // utils/ --> 蒐集 1st ts, js --> 全專案引入 --> 工具函數

  // imports: {
  //   dirs: ["utils/**", "stores/**"], // 預設只抓 1st，手動配置要求深層目錄也進行自動蒐集
  // },

  /**
   * [模組註冊]：放入需要「跟 Nuxt 靈魂綁定」的套件。
   * 不是所有 npm 包都要放這。例如 axios 只要在程式碼中 import 即可；
   * 但 @pinia/nuxt 必須放這，因為它要處理伺服器(SSR)與瀏覽器數據同步的艱難工作。
   */
  modules: [
    "@pinia/nuxt", // stores/ --> @pinia/nuxt 協助收集 --> 全專案引入 --> 使用 store
    "@pinia-plugin-persistedstate/nuxt",
  ],

  // middleware/ Nuxt 負責蒐集 --> pages/ 路由系統自動引入 --> 供路由跳轉時調用
  // plugins/    Nuxt 負責蒐集 --> Nuxt 生命週期 --> App 初始化時自動執行。
  vite: {
    server: {
      // 允許透過域名訪問開發伺服器
      allowedHosts: [MONO_CONFIG.domain, "localhost"],
      hmr: {
        host: MONO_CONFIG.domain,
        path: "/vite-hmr",
        port: MONO_CONFIG.ports.dev.frontendHmr,
      },
    },
  },

  runtimeConfig: {
    // 只有伺服器端看得到 (SSR)
    backendPort: MONO_CONFIG.ports.prod.backend,
    backendHost: MONO_CONFIG.hosts.backend,
    public: {
      // 瀏覽器與伺服器都看得到 (CSR)
      apiBase: "/api",
    },
  },
});
