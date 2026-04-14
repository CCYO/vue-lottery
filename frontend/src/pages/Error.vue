<template>
    {{ errno }} <br>
    {{ forceLogout }}<br>
    {{ message }}<br>
    {{ requestId }}<br>
</template>

<script setup lang='ts'>

const { state, errno, message, requestId, forceLogout, clearError } = useErrorStore()


onMounted(() => {
    // 如果使用者直接輸入 URL 進到 /error 卻沒有錯誤資訊，導回首頁
    if (!errno && !message) {
        navigateTo('/')
        return
    }
    // 可以在這裡做日誌追蹤，例如發送統計數據
    info(`[Diagnostic] Viewing Error:`, state);
})

// 🚀 關鍵：在組件「卸載」時才清除，確保使用者離開此頁後，下次進來不會看到舊錯誤
onUnmounted(() => {
    clearError();
})
</script>

<style></style>