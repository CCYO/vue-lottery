// src/router/index.ts

import { createRouter, createWebHistory } from "vue-router";
import LayoutDefault from "@/layout/default.vue";
import Home from "@/views/Home.vue";
import Setting from "@/views/Setting.vue";

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: "/",
      name: "layout",
      component: LayoutDefault,
      meta: {
        checkAuth: false,
      },
      children: [
        {
          path: "",
          name: "home",
          component: Home,
          meta: {
            checkAuth: false,
          },
        },
        {
          path: "setting",
          name: "setting",
          component: Setting,
          meta: {
            checkAuth: true,
          },
        },
        {
          path: "lottery",
          name: "lottery",
          component: () => import("@/views/Lottery.vue"),
          meta: {
            checkAuth: true,
          },
        },
        {
          path: "home",
          redirect: { name: "home" },
        },
        {
          path: "auth",
          name: "auth",
          component: () => import("@/views/Auth.vue"),
          meta: {
            checkAuth: false,
          },
        },
        {
          path: "/error",
          name: "error",
          component: () => import("@/views/Error.vue"),
          meta: {
            checkAuth: false,
          },
        },
        /**
         * 🚀 萬能匹配路由 (Catch-all Route)
         * 必須放在路由表的「最後一項」，因為路由匹配是由上而下執行的。
         */
        {
          /**
           * Vue Router v4 專屬的語法
           * - :pathMatch -> 這是一個「參數名稱」，你可以自訂，通常叫 pathMatch。
           * - (.*)      -> 這是一個正規表示式，代表「匹配任何字元」。
           * - * -> 代表「重複匹配」，可以抓到多層級的路徑（例如 /a/b/c）。
           * [補充] 開頭的 "/" 代表什麼？
           * - path: "child"  (沒斜槓) -> 會接在父層路徑後面 (如 /parent/child)
           * - path: "/child" (有斜槓) -> 強制跳脫父層，直接變成根目錄下的 /child
           */
          path: "/:pathMatch(.*)*", // 匹配所有不在上方定義過的路徑
          name: "notFound",
          component: () => import("@/views/notFound.vue"),
          meta: {
            checkAuth: false,
          },
        },
      ],
    },
  ],
});

export default router;
