<script setup>
import { ref, watch } from 'vue'
import '@/css/settings.css'
import Gema from '@/components/Gema.vue'
import ApiKey from '@/components/ApiKey.vue'

const props = defineProps({
  initialTab: { type: String, default: 'gemas' },
})
const emit = defineEmits(['setup-updated'])

const activeTab = ref('gemas')
const tabs = [
  { id: 'gemas', label: 'Gemas', component: Gema },
  { id: 'api-key', label: 'API Key', component: ApiKey },
]

watch(
  () => props.initialTab,
  (tabId) => {
    if (tabs.some((tab) => tab.id === tabId)) {
      activeTab.value = tabId
    }
  },
  { immediate: true },
)
</script>

<template>
  <section class="mt-3">
    <v-sheet class="mx-2 mb-3 pa-1 border" color="#f8f9fb" rounded="lg">
      <v-tabs
        v-model="activeTab"
        class="settings-tabs"
        density="compact"
        grow
        hide-slider
        selected-class="bg-white text-blue-darken-3"
      >
        <v-tab
          v-for="tab in tabs"
          :key="tab.id"
          class="settings-tabs__tab text-none font-weight-bold rounded py-0"
          :value="tab.id"
        >
          <v-icon v-if="activeTab === tab.id" class="settings-tabs__check" size="15"> mdi-check </v-icon>
          {{ tab.label }}
        </v-tab>
      </v-tabs>
    </v-sheet>

    <div class="settings-notice mx-2">
      Para empezar a usar la aplicación, deberás ingresar al menos
      <strong>1 Gema de Google Gemini</strong> y una <strong>API Key</strong>.
    </div>

    <v-tabs-window v-model="activeTab">
      <v-tabs-window-item v-for="tab in tabs" :key="tab.id" :value="tab.id">
        <component :is="tab.component" @setup-updated="emit('setup-updated')" />
      </v-tabs-window-item>
    </v-tabs-window>
  </section>
</template>
