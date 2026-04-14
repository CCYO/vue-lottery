<template>
    <div>
        <h1 v-if="isLogin">{{ AuthStore.profile.nickname }}</h1>
        <h1 v-else>Guest</h1>
    </div>
    <div>
        <p>{{ PERMISSION }}</p>
        <p>測試用6996</p>
        <button @click="handleTestPanic">測試 API: Panic </button>X<br />
        <button @click="handleTestNotFound">測試 API: NotFound</button>
    </div>
</template>
<script setup lang="ts">
// frontend/pages/views/index.vue

import { ERR_RES } from '@vue-monorepo/share'
const PERMISSION = ERR_RES.PERMISSION
const AuthStore = useAuthStore()
const TestStore = useTestStore()

async function handleTestPanic() {
    try {
        const [responseData, apiError] = await runSafe(TestStore.panic())
        warn(apiError)
    } catch (error) {
        warn("Test Panic", error);
    }
}

async function handleTestNotFound() {
    try {
        await TestStore.notFound()
    } catch (error) {
        warn("Test NotFound", error);
    }
}

const isLogin = computed(() => !!AuthStore.profile.user_id)

// 注意：document.title 在 SSR 階段（伺服器端）會報錯，建議包裹在 client 判斷中
watch(() => AuthStore.profile.nickname, (nickname) => {
    if (import.meta.client) { // 伺服器端執行
        document.title = nickname ? `${nickname}的首頁` : "首頁"
    }
}, { immediate: true })

onMounted(async () => {
    info(1244336)
})
</script>

<style></style>
