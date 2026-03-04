<template>
    <div>
        <h1>This is an LINE TEST page</h1>
        <button>LOTTERY</button>
    </div>
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { useLineStore } from '@/stores/line'


const lineStore = useLineStore()

onMounted(() => {
    console.log(123456)
})

</script>

<style></style>
