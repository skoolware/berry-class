<script setup>
import { defineAsyncComponent, onMounted, ref } from 'vue'
import AvisoPagina from '@/components/AvisoPagina.vue'
import CargaCircular from '@/components/CargaCircular.vue'

const loading = ref(true)
const supported = ref(false)
const viewKey = ref('initial')
const Home = defineAsyncComponent(() => import('./views/Home.vue'))

onMounted(() => {
  loading.value = false
  supported.value = true
})
</script>

<template>
  <v-app>
    <CargaCircular v-if="loading" />
    <Home v-else-if="supported" :key="viewKey" />
    <AvisoPagina v-else :key="viewKey" />
  </v-app>
</template>
