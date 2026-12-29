<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { GemsService } from '@/services/GemsService'
import { ProfileService } from '@/services/ProfileService'
import { UserApiKeyService } from '@/services/UserApiKeyService'
import Ajustes from './Ajustes.vue'
import Videos from './Videos.vue'
import '@/css/home.css'

const activeView = ref('resources')
const profileService = new ProfileService()
const gemsService = new GemsService()
const apiKeyService = new UserApiKeyService()

const views = [
  { id: 'resources', label: 'Recursos', component: Videos },
  { id: 'ajustes', label: 'Configuraciones', component: Ajustes },
]

const setup = reactive({
  loading: true,
  hasApiKey: false,
  hasGems: false,
  error: '',
})

const currentView = computed(() => views.find((view) => view.id === activeView.value) ?? views[0])
const isReady = computed(() => setup.hasApiKey && setup.hasGems)
const initialSettingsTab = computed(() => {
  if (!setup.hasGems) return 'gemas'
  return setup.hasApiKey ? 'gemas' : 'api-key'
})
const viewProps = computed(() =>
  activeView.value === 'resources' ? { active: true } : { initialTab: initialSettingsTab.value },
)

async function checkSetup() {
  setup.loading = true
  setup.error = ''
  try {
    const profile = await profileService.getChromeProfile()
    const [apiKey, gems] = await Promise.all([apiKeyService.get(profile), gemsService.list(profile)])
    setup.hasApiKey = Boolean(apiKey.configured)
    setup.hasGems = Array.isArray(gems) && gems.length > 0
    if (!isReady.value) {
      activeView.value = 'ajustes'
    }
  } catch {
    setup.error = 'No se pudo validar tu configuración.'
    activeView.value = 'ajustes'
  } finally {
    setup.loading = false
  }
}

function goToResources() {
  if (!isReady.value) {
    activeView.value = 'ajustes'
    return
  }

  activeView.value = 'resources'
}

onMounted(checkSetup)
</script>

<template>
  <main class="home">
    <header v-if="activeView === 'ajustes'" class="home-settings-header">
      <v-btn
        class="home-settings-back"
        :class="{ 'home-settings-back--ready': isReady }"
        :icon="isReady ? 'mdi-arrow-left' : 'mdi-lock-outline'"
        size="small"
        variant="text"
        :aria-disabled="String(!isReady)"
        :aria-label="
          isReady ? 'Ver funciones de la extensión' : 'Completa Gemas y API Key para ver funciones'
        "
        :title="isReady ? 'Volver a recursos' : 'Completa Gemas y API Key para volver'"
        @click="goToResources"
      />
      <div>
        <strong>Configuraciones</strong>
        <p v-if="setup.error" class="home-settings-header__required">
          <strong>{{ setup.error }}</strong>
        </p>
      </div>
    </header>

    <component
      :is="currentView.component"
      v-bind="viewProps"
      @open-settings="activeView = 'ajustes'"
      @setup-updated="checkSetup"
    />

    <footer class="home-footer" aria-label="BerryLabs">
      <span>by</span>
      <img src="/logo-footer.png" alt="BerryLabs" />
      <strong>BerryLabs</strong>
    </footer>
  </main>
</template>
