<template>
    <div>
        <h1>加入好友頁/授權緩衝頁</h1>
        <button>請登入LINE，並加入好友</button>

    </div>
</template>

<script setup lang="ts">
// frontend/src/views/LineAddFriend.vue

import { onMounted } from 'vue'
import { useLineStore } from '@/stores/line'

const lineStore = useLineStore()


onMounted(() => {
    // 確認 line 授權狀態
    console.log('omLount') // <--- 設斷點
    if (lineStore.userInfo.user_id) {
        console.log(789456)
    }
})

</script>
<style></style>
