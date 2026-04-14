<template>
    <header>
        <NuxtLink to="/">Home</NuxtLink>
        <template v-if="authStore.profile.user_id">
            <a href="#" @click.prevent="logout">登出</a>
        </template>
        <NuxtLink to="/auth" v-else>登入</NuxtLink>
        <NuxtLink to="/lottery">參加抽獎</NuxtLink>
    </header>
</template>

<script setup lang='ts'>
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