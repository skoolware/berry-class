<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import '@/css/gema.css'
import { CurriculumService } from '@/services/CurriculumService'
import { GemsService } from '@/services/GemsService'
import { ProfileService } from '@/services/ProfileService'

const emit = defineEmits(['setup-updated'])

const curriculumService = new CurriculumService()
const gemsService = new GemsService()
const profileService = new ProfileService()

const gems = ref([])
const levels = ref([])
const cycles = ref([])
const areas = ref([])
const loading = ref(false)
const loadingLevels = ref(false)
const saving = ref(false)
const error = ref('')
const editingId = ref(null)
const confirmingId = ref(null)
const profile = ref(null)

const form = reactive({
  name: '',
  link: '',
  level_id: null,
  level: '',
  cycle_id: null,
  cycle: '',
  area_id: null,
  area: '',
})

const isEditing = computed(() => Boolean(editingId.value))
const submitLabel = computed(() => (isEditing.value ? 'Actualizar Gema' : 'Agregar Gema'))
const selectedLevel = computed(() =>
  levels.value.find((level) => String(level.id) === String(form.level_id)),
)
const levelKey = computed(() =>
  String(selectedLevel.value?.id ?? form.level_id ?? '')
    .toLowerCase()
    .replace('educación', 'educacion'),
)
const isPrimary = computed(() => levelKey.value.includes('primaria'))
const isSecondary = computed(() => levelKey.value.includes('secundaria'))

async function loadGems() {
  loading.value = true
  error.value = ''
  try {
    gems.value = await gemsService.list(profile.value)
  } catch (err) {
    error.value = err.response?.data?.detail ?? 'No se pudieron cargar las Gemas.'
  } finally {
    loading.value = false
  }
}

async function loadProfile() {
  try {
    profile.value = await profileService.getChromeProfile()
  } catch {
    error.value = 'No se pudo obtener el perfil de Chrome.'
  }
}

async function loadLevels() {
  loadingLevels.value = true
  try {
    levels.value = await curriculumService.listLevels()
  } catch {
    error.value = 'No se pudieron cargar los niveles.'
  } finally {
    loadingLevels.value = false
  }
}

async function handleLevelChange() {
  cycles.value = []
  areas.value = []
  form.cycle_id = null
  form.cycle = ''
  form.area_id = null
  form.area = ''

  if (!form.level_id) {
    return
  }

  syncName('level')

  if (isPrimary.value) {
    await loadCycles()
    return
  }

  if (isSecondary.value) {
    await loadAreas()
  }
}

async function loadCycles() {
  cycles.value = []
  form.cycle_id = null
  form.cycle = ''

  if (!form.level_id) {
    return
  }

  try {
    cycles.value = await curriculumService.listCycles(form.level_id)
  } catch {
    error.value = 'No se pudieron cargar los ciclos.'
  }
}

async function loadAreas() {
  areas.value = []
  form.area_id = null
  form.area = ''

  if (!form.level_id || (isPrimary.value && !form.cycle_id)) {
    return
  }

  if (isPrimary.value) {
    syncName('cycle')
  }

  try {
    areas.value = await curriculumService.listAreas(form.level_id, form.cycle_id)
  } catch {
    error.value = 'No se pudieron cargar las áreas.'
  }
}

/** Copia al formulario el nombre de la opción elegida (level, cycle o area). */
function syncName(field) {
  const options = { level: levels.value, cycle: cycles.value, area: areas.value }[field]
  const selected = options.find((option) => String(option.id) === String(form[`${field}_id`]))
  form[field] = selected?.name ?? ''
}

function gemBadge(gem) {
  return [gem.level?.charAt(0) ?? '', gem.cycle || gem.area || ''].filter(Boolean).join(' · ').toUpperCase()
}

function gemContext(gem) {
  return [gem.level, gem.cycle, gem.area].filter(Boolean).join(' · ')
}

async function saveGem() {
  if (saving.value) {
    return
  }

  saving.value = true
  error.value = ''
  syncName('level')
  if (isPrimary.value) syncName('cycle')
  if (isSecondary.value) syncName('area')

  const payload = {
    name: form.name,
    link: form.link,
    level_id: form.level_id,
    level: form.level,
    cycle_id: isPrimary.value ? form.cycle_id : null,
    cycle: isPrimary.value ? form.cycle : '',
    grade_id: null,
    grade: '',
    area_id: isSecondary.value ? form.area_id : null,
    area: isSecondary.value ? form.area : '',
  }

  try {
    if (editingId.value) {
      const updated = await gemsService.update(editingId.value, payload, profile.value)
      gems.value = gems.value.map((gem) => (gem.id === updated.id ? updated : gem))
    } else {
      const created = await gemsService.create(payload, profile.value)
      gems.value = [...gems.value, created]
    }

    resetForm()
    emit('setup-updated')
  } catch (err) {
    error.value =
      err.response?.data?.detail ?? 'No se pudo guardar la Gema. Revisa los datos e intenta otra vez.'
  } finally {
    saving.value = false
  }
}

async function editGem(gem) {
  editingId.value = gem.id
  form.name = gem.name
  form.link = gem.link
  form.level_id = gem.level_id ?? null
  form.level = gem.level
  cycles.value = []
  areas.value = []
  form.cycle_id = gem.cycle_id ?? null
  form.cycle = gem.cycle ?? ''
  form.area_id = gem.area_id ?? null
  form.area = gem.area ?? ''

  if (gem.cycle_id || gem.cycle) {
    await loadCyclesFor(gem)
    return
  }

  if (gem.area_id || gem.area) {
    await loadAreas()
    // loadAreas() limpia el área elegida: se restaura la de la Gema.
    form.area_id = gem.area_id ?? null
    form.area = gem.area ?? ''
  }
}

async function loadCyclesFor(gem) {
  try {
    cycles.value = await curriculumService.listCycles(gem.level_id)
  } catch {
    error.value = 'No se pudieron cargar los ciclos.'
  }
}

async function removeGem(gem) {
  error.value = ''
  try {
    await gemsService.remove(gem.id, profile.value)
    gems.value = gems.value.filter((item) => item.id !== gem.id)
    emit('setup-updated')
    if (editingId.value === gem.id) {
      resetForm()
    }
  } catch {
    error.value = 'No se pudo eliminar la Gema.'
  }
}

function askRemove(gem) {
  confirmingId.value = gem.id
}

function cancelRemove() {
  confirmingId.value = null
}

function resetForm() {
  editingId.value = null
  form.name = ''
  form.link = ''
  form.level_id = null
  form.level = ''
  form.cycle_id = null
  form.cycle = ''
  form.area_id = null
  form.area = ''
  cycles.value = []
  areas.value = []
  confirmingId.value = null
}

onMounted(async () => {
  await loadProfile()
  loadLevels()
  if (profile.value?.sub) {
    loadGems()
  }
})
</script>

<template>
  <section class="gema-view">
    <form class="gema-form" @submit.prevent="saveGem">
      <div>
        <v-text-field
          id="gem-name"
          v-model.trim="form.name"
          autocomplete="off"
          density="compact"
          hide-details
          label="Nombre de la Gema"
          placeholder="Ej: Diseñador de sesiones - Comunicación"
          persistent-placeholder
          required
          variant="outlined"
        />
      </div>
      <div>
        <v-text-field
          id="gem-link"
          v-model.trim="form.link"
          autocomplete="off"
          density="compact"
          hide-details
          label="Enlace de la Gema"
          placeholder="https://gemini.google.com/gem/xxxxxxxx"
          persistent-placeholder
          required
          type="url"
          variant="outlined"
        />
      </div>
      <div class="gema-form__row">
        <div>
          <v-select
            id="gem-level"
            v-model="form.level_id"
            density="compact"
            :disabled="loadingLevels"
            hide-details
            item-title="name"
            item-value="id"
            :items="levels"
            label="Nivel"
            persistent-placeholder
            placeholder="Selecciona un nivel"
            required
            variant="outlined"
            @update:model-value="handleLevelChange"
          />
        </div>
        <div v-if="isPrimary">
          <v-select
            id="gem-cycle"
            v-model="form.cycle_id"
            density="compact"
            :disabled="!form.level_id || !cycles.length"
            hide-details
            item-title="name"
            item-value="id"
            :items="cycles"
            label="Ciclo"
            persistent-placeholder
            placeholder="Selecciona un ciclo"
            required
            variant="outlined"
            @update:model-value="syncName('cycle')"
          />
        </div>
        <div v-if="isSecondary">
          <v-select
            id="gem-area"
            v-model="form.area_id"
            density="compact"
            :disabled="!form.level_id || !areas.length"
            hide-details
            item-title="name"
            item-value="id"
            :items="areas"
            label="Área"
            persistent-placeholder
            placeholder="Selecciona un área"
            required
            variant="outlined"
            @update:model-value="syncName('area')"
          />
        </div>
      </div>

      <p v-if="error" class="gema-form__error">{{ error }}</p>

      <div class="gema-form__actions">
        <v-btn
          type="submit"
          :disabled="saving"
          :loading="saving"
          block
          variant="flat"
          color="primary"
          class="mt-3"
        >
          {{ saving ? 'Guardando...' : submitLabel }}
        </v-btn>
        <v-btn
          v-if="isEditing"
          type="button"
          :disabled="saving"
          block
          class="text-none"
          variant="text"
          @click="resetForm"
        >
          Cancelar
        </v-btn>
      </div>
    </form>

    <div class="gema-list-tools">
      <strong>{{ gems.length }} Gemas</strong>
    </div>

    <div class="gema-view__list" aria-live="polite">
      <p v-if="loading" class="gema-view__state">Cargando Gemas...</p>
      <p v-else-if="!gems.length" class="gema-view__state">Aún no hay Gemas registradas.</p>

      <article v-for="gem in gems" :key="gem.id" class="gema-item">
        <div class="gema-item__content">
          <strong :title="gem.name">{{ gem.name }}</strong>
          <span :title="gemContext(gem)">
            <b>{{ gemBadge(gem) }}</b> {{ gem.area }}
          </span>
        </div>

        <div v-if="confirmingId === gem.id" class="gema-item__confirm">
          <span>Eliminar?</span>
          <v-btn density="compact" size="x-small" color="error" variant="tonal" @click="removeGem(gem)">
            Sí
          </v-btn>
          <v-btn density="compact" size="x-small" variant="text" @click="cancelRemove">No</v-btn>
        </div>
        <div v-else class="gema-item__actions">
          <v-btn
            :href="gem.link"
            icon="mdi-open-in-new"
            size="x-small"
            target="_blank"
            variant="text"
            rel="noreferrer"
            :title="`Abrir Gema (${gem.area})`"
            aria-label="Abrir Gema"
          />
          <v-btn
            icon="mdi-pencil-outline"
            size="x-small"
            title="Editar"
            aria-label="Editar"
            :disabled="saving"
            variant="text"
            @click="editGem(gem)"
          />
          <v-btn
            color="error"
            icon="mdi-close"
            size="x-small"
            title="Eliminar"
            aria-label="Eliminar"
            :disabled="saving"
            variant="text"
            @click="askRemove(gem)"
          />
        </div>
      </article>
    </div>
  </section>
</template>
