<template>
    <div>
        <h1 v-if="isLogin">{{ AuthStore.profile.nickname }}</h1>
        <h1 v-else>Guest</h1>
    </div>
    <div>
        <button @click="handleTestPanic">測試 API: Panic </button>X<br />
        <button @click="handleTestNotFound">測試 API: NotFound</button>
    </div>
</template>
<script setup lang="ts">
// frontend/src/views/Home.vue
import { onMounted, watch, computed } from 'vue'
import { useAuthStore, useTestStore } from '@/stores'

const AuthStore = useAuthStore()
const TestStore = useTestStore()

async function handleTestPanic() {
    await TestStore.panic()
}

async function handleTestNotFound() {
    await TestStore.notFound()
}

const isLogin = computed(() => !!AuthStore.profile.id)
let n = 0
watch(() => AuthStore.profile.nickname, (nickname) => {
    console.log(n++)
    document.title = nickname ? `${nickname}的首頁` : "首頁"
}, { immediate: true })

onMounted(async () => {

})
</script>

<style></style>
