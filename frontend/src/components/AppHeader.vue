<template>
    <header>
        <RouterLink to="/">Home</RouterLink>
        <a href="" @click="logout" v-if="authStore.profile.id">登出</a>
        <RouterLink to="/auth" v-else>登入</RouterLink>
        <RouterLink to="/lottery">參加抽獎</RouterLink>
    </header>
</template>

<script setup lang='ts'>
import { useAuthStore } from '@/stores/auth'
const authStore = useAuthStore()

async function logout(event: any) {
    event.preventDefault()
    await authStore.logout()
}

</script>

<style scoped>
.router-link-exact-active {
    background-color: hsla(200, 100%, 37%, 0.2);
    /* 建議加上平滑過渡，提升 UX */
    transition: background-color 0.3s ease;
    pointer-events: none;
}
</style>