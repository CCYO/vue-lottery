<template>
    {{ errno }} <br>
    {{ forceLogout }}<br>
    {{ message }}<br>
    {{ requestId }}<br>
</template>

<script setup lang='ts'>
import { info } from '@/utils'
import { useErrorStore } from '@/stores'
import { onMounted, onUnmounted } from 'vue'

const { state, errno, message, requestId, forceLogout, clearError } = useErrorStore()


onMounted(() => {
    // 可以在這裡做日誌追蹤，例如發送統計數據
    info(`[Diagnostic] Viewing Error:`, state);
})

// 🚀 關鍵：在組件「卸載」時才清除，確保使用者離開此頁後，下次進來不會看到舊錯誤
onUnmounted(() => {
    clearError();
})
</script>

<style></style>