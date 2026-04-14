/** src/plugins/error-handler.ts
 *  處理「未被處理的崩潰型錯誤」
 */

export default defineNuxtPlugin((nuxtApp) => {
  // 「基本上」僅作用於 CSR 的 Vue 層級，包含以下未捕獲的同步/非同步錯誤
  // - 捕獲 Vue 生命週期（mounted）
  // - 監聽器（watch）
  // - 事件回調（click）

  // SSR 也可能觸發此處，但僅限「組件渲染期間」，該過程 Nuxt 會呼叫 Vue 的 renderToString，執行組件的以下
  // - setup()
  // - computed
  // - 生命週期的 beforeCreate 與 created
  // 如果以上過程的代碼報錯，Nitro 會捕獲它、丟來 config.errorHandler

  nuxtApp.vueApp.config.errorHandler = (
    error, // 錯誤物件（如 TypeError）
    instance, // 出錯的組件實例（可用於定位是哪個頁面，如 instance.$.type.__name 可抓到組件檔名）。
    info, // 錯誤來源字串（如 setup function、mounted hook、v-on handler）
  ) => {
    console.error(`[Vue Error] 發生於 ${info}:`, error);

    // SSR 階段的 setup 報錯也會進入此處，但 navigation 錯誤通常會被 Nuxt 接管。
    // 雖然 CSR 不常遇到 __nuxt_redirect，但若在 setup 中調用 navigateTo，仍建議保留排除邏輯，避免 Sentry 紀錄正常跳轉。

    // 針對上面的解釋，以下我的理解是否正確
    // SSR 時，setup 過程若發生 navigateTo，因為原理是 Nuxt 內部會發出錯誤，但 Nuxt 會在到達這裡之前便進行處理、以便讓 302 成功發出，所以此處的判斷 --> 不是為了 SSR 的 navigateTo ----> 但有看過一個說法「
    // SSR 時：當 setup 執行 MapsTo，Nuxt 會拋出 RedirectError。雖然 Nuxt 核心會嘗試攔截，但在某些複雜的異步場景下，這個錯誤有可能先被 Vue 的 errorHandler 捕獲。
    // 」---> 如果是這樣說，我們還在此處 return，導致 RedirectError 被吃掉，不就無法順利 302 了?????
    // 流程 setup --> await useAsyncData --> 響應 401 --> navigateTo --> RedirectError --> 在錯誤來到此處 errorHandler 之前，Nuxt 核心應該就會「先遇到」並處理轉址了吧？難道會經過這裡之後，才再由 Nuxt 核心接手？
    // ! 另一個說法
    // Vue 的 errorHandler 是一個 「觀察者」，它不是 try...catch 的 catch 塊。Vue 捕獲錯誤並執行 errorHandler 後，並不會阻止錯誤繼續向上冒泡給環境（Nitro 或 瀏覽器）。

    // CSR 時，setup 過程若發生 navigateTo，實際上就是進行 route 跳轉，並沒有如 Nuxt 內部拋出錯誤，所以此處的判斷 --> 不是為了 CSR 的 navigateTo
    // 結論，下列這行不應該寫 ---> 若「不應該寫」的推論正確，此行其實是你前一次回應中建議要寫上的，請分析為何當時會有這樣「危險」的判斷
    if (error && (error as any).__nuxt_redirect) return;

    // 避免 SSR 階段執行 DOM 操作
    if (import.meta.client) {
      // 全域彈窗提示
      // const toast = useToast();
      // toast.error("應用程式發生非預期錯誤，技術團隊已收到通知。");
    }

    // 處理: 如顯示全域 Toast 提示、發送到日誌系統 (如 Sentry)
    // Toast()
    // Sentry.captureException(error);
  };

  // 作用於「Nuxt 封裝的生命週期」，指的是 Nuxt 在 Vue 之上額外建立的運作流程，包含：
  // - Middleware 執行
  // - Plugins 初始化
  // - useAsyncData 的獲取過程
  // - SSR 產出 HTML 的過程
  // 以上範圍中拋出的錯誤（不需要一定是 createError）未被處理，便會被此 hook 捕獲。

  // 何謂「Nuxt 封裝的生命週期」?
  // - Vue 負責的是「把數據變成 HTML 標籤」，而 Nuxt 負責的是「把整個應用跑起來」。
  // - Server Engine (Nitro)：從接收 HTTP 請求到準備進入 Vue 渲染前。
  // - Middleware：在頁面組件載入前的權限判斷。
  // - Plugins：例如當前 error-handler.ts 的初始化。
  // - Payload Injection：將 SSR 數據序列化到 HTML 的過程。

  // - 是否還有其他常用、類似以字符(如當前 "app:error") 標示的 hook?
  nuxtApp.hook("app:error", (error) => {
    console.error("Nuxt 全域崩潰:", error);
    // 處理: 發送日誌紀錄、發送到日誌系統 (如 Sentry 的 @sentry/nuxt，已封裝 CSR、SSR 處理)
    // Sentry.captureException(error);
  });

  // vue:error：這是 Nuxt 對 Vue 的 config.errorHandler 的一層封裝。如果你寫了 nuxtApp.hook('vue:error', ...)，效果等同於你寫在 config.errorHandler 裡，但更符合 Nuxt 的寫法。
  // 處理 Vue 組件內的錯誤（渲染、事件、生命週期）
  // nuxtApp.hook("vue:error", (error, instance, info) => {
  //   /* 排除 Nuxt 內部正常的重定向錯誤，避免觸發 Toast 或 Sentry */
  //   if (error instanceof Error && (error as any).__nuxt_redirect) {
  //     return;
  //   }

  //   console.error(`[Vue Error Handled]`, error);

  //   /* 僅在客戶端顯示 UI 提示 */
  //   if (import.meta.client) {
  //     useToast().error("系統發生非預期錯誤");
  //   }

  //   /* 上傳日誌 */
  //   Sentry.captureException(error);
  // });
});
