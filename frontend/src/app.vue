<!-- src/app.vue -->
<template>
  <div>
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </div>
</template>

<script setup lang='ts'>
const authStore = useAuthStore()
watch(() => authStore.isLogin, (isLogin) => {
  if (!isLogin) {
    alert("登入逾時，請重新登入");
    navigateTo('/Auth');
  }
})
</script>