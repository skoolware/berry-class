<script setup>
import { onMounted, ref } from 'vue'
import { ProfileService } from '@/services/ProfileService'
import { UserApiKeyService } from '@/services/UserApiKeyService'

const emit = defineEmits(['setup-updated'])

const profileService = new ProfileService()
const apiKeyService = new UserApiKeyService()

const profile = ref(null)
const configured = ref(false)
const apiKey = ref('')
const maskedApiKey = ref('')
const loading = ref(false)
const saving = ref(false)
const removing = ref(false)
const error = ref('')
const success = ref('')

async function loadProfile() {
  profile.value = await profileService.getChromeProfile()
}

async function loadApiKey() {
  if (!profile.value?.sub) {
    return
  }

  loading.value = true
  error.value = ''
  try {
    const data = await apiKeyService.get(profile.value)
    configured.value = data.configured ?? false
    maskedApiKey.value = data.masked_api_key ?? ''
  } catch {
    error.value = 'No se pudo cargar la clave guardada.'
  } finally {
    loading.value = false
  }
}

async function saveApiKey() {
  const value = apiKey.value.trim()
  error.value = ''
  success.value = ''

  if (!value) {
    error.value = 'Ingresa una clave antes de guardar.'
    return
  }

  saving.value = true
  try {
    const data = await apiKeyService.save({ api_key: value }, profile.value)
    maskedApiKey.value = data.masked_api_key ?? ''
    apiKey.value = ''
    success.value = 'Clave guardada correctamente.'
    await loadApiKey()
    emit('setup-updated')
  } catch (err) {
    error.value =
      err.response?.data?.detail?.[0]?.msg ?? err.response?.data?.detail ?? 'No se pudo guardar la clave.'
  } finally {
    saving.value = false
  }
}

async function removeApiKey() {
  error.value = ''
  success.value = ''
  removing.value = true
  try {
    await apiKeyService.remove(profile.value)
    maskedApiKey.value = ''
    apiKey.value = ''
    success.value = 'Clave eliminada.'
    await loadApiKey()
    emit('setup-updated')
  } catch {
    error.value = 'No se pudo eliminar la clave.'
  } finally {
    removing.value = false
  }
}

onMounted(async () => {
  try {
    await loadProfile()
    await loadApiKey()
  } catch {
    error.value = 'No se pudo obtener el perfil de Chrome.'
  }
})
</script>

<template>
  <section class="settings-view api-key-view">
    <section class="settings-section api-key-section" aria-labelledby="gemini-key-title">
      <div v-if="configured" class="api-key-panel">
        <v-text-field
          v-model="maskedApiKey"
          density="compact"
          variant="outlined"
          label="API Key Gemini guardada"
          hide-details
          readonly
        />
        <v-btn
          v-if="maskedApiKey"
          type="button"
          :disabled="loading || saving || removing"
          color="error"
          block
          elevation="0"
          @click="removeApiKey"
        >
          {{ removing ? 'Eliminando...' : 'Eliminar API Key' }}
        </v-btn>
      </div>

      <form v-else class="api-key-panel" @submit.prevent="saveApiKey">
        <v-text-field
          v-model="apiKey"
          type="password"
          label="API Key Gemini"
          placeholder="Pega aquí tu clave de Google AI Studio"
          persistent-placeholder
          autocomplete="off"
          density="compact"
          variant="outlined"
          hide-details
          :disabled="loading || saving"
        />
        <v-btn
          type="submit"
          :disabled="loading || saving || removing"
          color="primary"
          block
          elevation="0"
        >
          {{ saving ? 'Guardando...' : 'Guardar' }}
        </v-btn>
      </form>

      <p v-if="success" class="settings-section__success">{{ success }}</p>
      <p v-if="error" class="settings-section__error">{{ error }}</p>
      <p class="settings-section__help">
        Si aún no tienes una clave, haz clic aquí para crearla:
        <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
          Crear mi API Key de Gemini </a
        >. Luego pega la clave en este espacio y presiona Guardar.
      </p>
    </section>
  </section>
</template>
