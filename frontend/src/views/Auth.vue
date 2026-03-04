<template>
    <div>
        <h1>登入頁</h1>
        <button @click="loginLine()">使用LINE登入</button>
    </div>
</template>

<script setup lang="ts">
// frontend/src/views/Auth.vue

import { onMounted } from 'vue'
import { useLineStore } from '@/stores/line'

const lineStore = useLineStore()

async function loginLine(redirectTo = '/home') {
    // 向後端發出 redirect API 請求
    lineStore.initAuth(redirectTo)
}

onMounted(() => {

})

</script>
<style></style>
