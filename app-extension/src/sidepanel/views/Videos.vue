<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import ClassroomTopicModal from '@/components/ClassroomTopicModal.vue'
import { ClassroomService } from '@/services/ClassroomService'
import { CurriculumService } from '@/services/CurriculumService'
import { GemsService } from '@/services/GemsService'
import { ProfileService } from '@/services/ProfileService'
import { getGoogleResourceType } from '@/utils/googleResources'
import '@/css/videos.css'
import Evaluacion from './Evaluacion.vue'

const YOUTUBE_LINKS_STORAGE_KEY = 'youtube_links'
const EMPTY_OPTIONS = [{ title: '—', value: '' }]

const props = defineProps({
  active: { type: Boolean, default: false },
})
const emit = defineEmits(['open-settings'])

const gemsService = new GemsService()
const profileService = new ProfileService()
const curriculumService = new CurriculumService()
const classroomService = new ClassroomService()

const profile = ref(null)
const videos = ref([])
const videosCollapsed = ref(false)

const activeTab = ref('gemini')
const tabs = [
  { id: 'gemini', label: 'Gemini' },
  { id: 'classroom', label: 'Classroom' },
  { id: 'form', label: 'Formulario' },
]

// Gemini
const gems = ref([])
const grades = ref([])
const areas = ref([])
const competencies = ref([])
const transversalCompetencies = ref([])
const loadingGems = ref(false)
const loadingContext = ref(false)
const geminiError = ref('')
const geminiForm = ref({
  gem: null,
  grade: null,
  area: null,
  title: '',
  purpose: '',
  duration: '',
  prompt: '',
  competences: [],
  transversalCompetences: [],
})

// Classroom
const courses = ref([])
const topics = ref([])
const courseId = ref(null)
const topicId = ref(null)
const publicationType = ref('material')
const publishState = ref('borrador')
const classroomTitle = ref('')
const classroomDescription = ref('')
const loadingCourses = ref(false)
const loadingTopics = ref(false)
const publishing = ref(false)
const topicModalOpen = ref(false)
const classroomMessage = ref('')
const classroomMessageType = ref('info')
const classroomLink = ref('')

const courseOptions = computed(() =>
  courses.value.length
    ? courses.value.map((course) => ({
        title: [course.name, course.section].filter(Boolean).join(' - '),
        value: course.id,
      }))
    : EMPTY_OPTIONS,
)
const topicOptions = computed(() =>
  topics.value.length
    ? topics.value.map((topic) => ({ title: topic.name, value: topic.id }))
    : EMPTY_OPTIONS,
)

const toastMessage = computed(() => {
  if (activeTab.value === 'classroom') return classroomMessage.value
  return activeTab.value === 'gemini' ? geminiError.value : ''
})
const isSuccessToast = computed(
  () => activeTab.value === 'classroom' && classroomMessageType.value === 'success',
)
const toastColor = computed(() => (isSuccessToast.value ? '#2e7d32' : '#c62828'))
const toastIcon = computed(() =>
  isSuccessToast.value ? 'mdi-check-circle-outline' : 'mdi-alert-outline',
)

const tabLoading = computed(() => ({
  gemini: loadingGems.value || loadingContext.value,
  classroom: loadingCourses.value || loadingTopics.value || publishing.value,
  form: false,
}))

const canPublish = computed(
  () => Boolean(classroomTitle.value.trim()) && Boolean(courseId.value) && getSelectedVideos().length > 0,
)

const canSendToGemini = computed(() => {
  const form = geminiForm.value
  const duration = String(form.duration ?? '').trim()

  return (
    Boolean(form.gem?.link) &&
    Boolean(form.title.trim()) &&
    Boolean(form.purpose.trim()) &&
    hasCurricularContext(form.gem) &&
    Boolean(form.grade?.id) &&
    (!isPrimary(form.gem) || Boolean(form.area?.id)) &&
    /^\d+$/.test(duration) &&
    Number(duration) > 0 &&
    getCompetencyNames().length > 0 &&
    getSelectedVideos().length > 0
  )
})

// --- Utilidades ---

function gemContext(gem) {
  return [gem?.level, gem?.cycle, gem?.area].filter(Boolean).join(' · ')
}

function gemContextKey(gem) {
  return [gem?.level_id, gem?.cycle_id, gem?.area_id].filter(Boolean).join(':')
}

function isPrimary(gem) {
  return String(gem?.level_id ?? gem?.level ?? '')
    .toLowerCase()
    .includes('primaria')
}

function isSecondary(gem) {
  return String(gem?.level_id ?? gem?.level ?? '')
    .toLowerCase()
    .includes('secundaria')
}

function hasCurricularContext(gem) {
  return Boolean(gem?.level && (gem?.cycle || gem?.area))
}

function itemTitle(item) {
  return item?.name ?? item?.title ?? item?.value ?? ''
}

function asArray(value) {
  return Array.isArray(value) ? value : []
}

function isCompetencySelected(item) {
  return asArray(geminiForm.value.competences).includes(item?.value ?? item?.id)
}

function getSelectedVideos() {
  return videos.value.filter((video) => video.selected)
}

function getResourceLabel(resource) {
  const labels = {
    pdf: 'PDF',
    'drive-pdf': 'PDF en Google Drive',
    youtube: 'Video de YouTube',
    'google-doc': 'Documento de Google',
    'google-slide': 'Presentación de Google',
    'google-site': 'Sitio de Google Sites',
  }
  return labels[resource?.type ?? ''] ?? 'Recurso online'
}

function getLinkType(url) {
  return url.includes('youtube.com') || url.includes('youtu.be')
    ? 'youtube'
    : getGoogleResourceType(url) || 'link'
}

function getNames(ids, options) {
  return asArray(ids)
    .map((id) => options.find((option) => option.id === id)?.name ?? id)
    .filter(Boolean)
}

function getCompetencyNames() {
  return getNames(geminiForm.value.competences, competencies.value)
}

function getTransversalNames() {
  return getNames(geminiForm.value.transversalCompetences, transversalCompetencies.value)
}

function openUrl(url) {
  if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
    chrome.tabs.create({ url })
    return
  }

  window.open(url, '_blank', 'noopener')
}

function clearToast() {
  if (activeTab.value === 'classroom') {
    classroomMessage.value = ''
    return
  }

  if (activeTab.value === 'gemini') {
    geminiError.value = ''
  }
}

function showClassroomError(message) {
  classroomMessageType.value = 'error'
  classroomMessage.value = message
}

// --- Duración: solo dígitos ---

function sanitizeDuration() {
  geminiForm.value.duration = String(geminiForm.value.duration ?? '').replace(/\D/g, '')
}

function allowOnlyDigits(event) {
  const allowedKeys = [
    'Backspace',
    'Delete',
    'Tab',
    'Escape',
    'Enter',
    'ArrowLeft',
    'ArrowRight',
    'Home',
    'End',
  ]
  if (allowedKeys.includes(event.key)) return
  if ((event.metaKey || event.ctrlKey) && ['a', 'c', 'v', 'x'].includes(event.key.toLowerCase())) return
  if (!/^\d$/.test(event.key)) event.preventDefault()
}

function allowOnlyDigitsPaste(event) {
  const text = event.clipboardData?.getData('text') ?? ''
  if (!/^\d+$/.test(text)) event.preventDefault()
}

// --- Prompt para Gemini ---

function buildPrompt() {
  const resources = getSelectedVideos()
  const competencyNames = getCompetencyNames()
  const transversalNames = getTransversalNames()
  const { gem, grade } = geminiForm.value
  const area = geminiForm.value.area ?? (gem?.area_id ? { id: gem.area_id, name: gem.area } : null)

  const lines = [
    'Crea una sesion de aprendizaje completa, clara y lista para usar en aula.',
    '',
    'Datos principales:',
    `- Titulo de la sesion: ${geminiForm.value.title.trim()}`,
    `- Proposito de aprendizaje: ${geminiForm.value.purpose.trim()}`,
    `- Duracion: ${geminiForm.value.duration.trim()} minutos`,
    '',
    'Contexto curricular:',
    `- Nivel: ${gem.level}`,
  ]

  if (gem.cycle) {
    lines.push(`- Ciclo: ${gem.cycle}`)
  }

  if (gem.area) {
    lines.push(`- Area curricular: ${gem.area}`)
  } else if (area?.name) {
    lines.push(`- Area curricular: ${area.name}`)
  }

  if (grade?.name) {
    lines.push(`- Grado: ${grade.name}`)
  }

  if (competencyNames.length) {
    lines.push('- Competencias del area curricular:', ...competencyNames.map((name) => `  - ${name}`))
  }

  if (transversalNames.length) {
    lines.push('- Competencias transversales:', ...transversalNames.map((name) => `  - ${name}`))
  }

  lines.push(
    '',
    'Recursos disponibles:',
    'Usa estos recursos online como insumos principales de la sesion. Indica en que momento se usara cada recurso y con que intencion pedagogica:',
    ...resources.map(
      (resource) => `- [${getResourceLabel(resource)}] ${resource.title}\n  ${resource.url}`,
    ),
    '',
    'La sesion debe incluir obligatoriamente:',
    '- Titulo',
    '- Datos curriculares',
    '- Proposito de aprendizaje',
    '- Evidencia de aprendizaje',
    '- Criterios de evaluacion',
    '- Recursos y materiales',
    '- Secuencia didactica organizada en inicio, desarrollo y cierre',
    '- Actividades concretas del docente y de los estudiantes',
    '- Preguntas orientadoras para promover reflexion',
    '- Estrategia de evaluacion formativa',
    '- Producto o desempeno esperado al finalizar la sesion',
    '',
    'Cuida que las actividades sean realistas para el tiempo disponible, esten alineadas al proposito y a las competencias seleccionadas, y no dependan solo de revisar los recursos. Evita respuestas genericas.',
  )

  const extraInstruction = geminiForm.value.prompt.trim()
  if (extraInstruction) {
    lines.push('', 'Instruccion adicional:', extraInstruction)
  }

  return lines.join('\n')
}

// --- Carga de datos ---

async function loadProfile() {
  try {
    profile.value = await profileService.getChromeProfile()
  } catch {
    geminiError.value = 'No se pudo obtener el perfil de Chrome.'
  }
}

async function loadGems() {
  if (!profile.value?.sub) {
    return
  }

  loadingGems.value = true
  const previousGem = geminiForm.value.gem
  const previousKey = gemContextKey(previousGem)
  try {
    gems.value = await gemsService.list(profile.value)
    await syncSelectedGem(previousGem, previousKey)
  } catch {
    geminiError.value = 'No se pudieron cargar las Gemas.'
  } finally {
    loadingGems.value = false
  }
}

/** Mantiene al día la Gema elegida si se editó o eliminó en Configuraciones. */
async function syncSelectedGem(previousGem, previousKey) {
  if (!previousGem?.id) {
    return
  }

  const updatedGem = gems.value.find((gem) => String(gem.id) === String(previousGem.id))
  if (!updatedGem) {
    geminiForm.value.gem = null
    geminiForm.value.competences = []
    competencies.value = []
    return
  }

  geminiForm.value.gem = updatedGem
  if (gemContextKey(updatedGem) !== previousKey) {
    await handleGemChange(updatedGem)
  }
}

async function refreshGems() {
  if (loadingGems.value) {
    return
  }

  if (!profile.value?.sub) {
    await loadProfile()
  }
  await loadGems()
}

function handleTabClick(tabId) {
  if (tabId === 'gemini') {
    refreshGems()
  }
}

async function handleGemChange(gem) {
  geminiForm.value.grade = null
  geminiForm.value.area = null
  geminiForm.value.competences = []
  geminiForm.value.transversalCompetences = []
  grades.value = []
  areas.value = []
  competencies.value = []

  if (!gem?.level_id) {
    return
  }

  loadingContext.value = true
  try {
    const requests = [
      curriculumService.listGrades(gem.level_id, gem.cycle_id),
      curriculumService.listTransversalCompetencies(),
    ]
    if (isPrimary(gem)) {
      requests.push(curriculumService.listAreas(gem.level_id, gem.cycle_id))
    } else if (isSecondary(gem) && gem.area_id) {
      requests.push(curriculumService.listCompetencies(gem.level_id, gem.area_id))
    }

    const [gradeList, transversalList, areaOrCompetencyList] = await Promise.all(requests)
    grades.value = gradeList
    transversalCompetencies.value = transversalList

    if (isPrimary(gem)) {
      areas.value = areaOrCompetencyList ?? []
      return
    }

    competencies.value = areaOrCompetencyList ?? []
  } catch {
    geminiError.value = 'No se pudo cargar el contexto curricular de la Gema.'
  } finally {
    loadingContext.value = false
  }
}

async function handleAreaChange(area) {
  geminiForm.value.competences = []
  competencies.value = []

  const gem = geminiForm.value.gem
  if (!gem?.level_id || !area?.id) {
    return
  }

  loadingContext.value = true
  try {
    competencies.value = await curriculumService.listCompetencies(gem.level_id, area.id, gem.cycle_id)
  } catch {
    geminiError.value = 'No se pudieron cargar las competencias del área.'
  } finally {
    loadingContext.value = false
  }
}

async function loadCourses() {
  if (!profile.value?.sub) {
    return
  }

  loadingCourses.value = true
  classroomMessage.value = ''
  classroomLink.value = ''
  try {
    courses.value = await classroomService.listCourses(profile.value)
  } catch (err) {
    showClassroomError(err.response?.data?.detail ?? 'No se pudieron cargar las clases de Classroom.')
  } finally {
    loadingCourses.value = false
  }
}

async function handleCourseChange() {
  topicId.value = null
  topics.value = []
  topicModalOpen.value = false

  if (!courseId.value || !profile.value?.sub) {
    return
  }

  loadingTopics.value = true
  classroomMessage.value = ''
  try {
    topics.value = await classroomService.listTopics(courseId.value, profile.value)
  } catch (err) {
    showClassroomError(err.response?.data?.detail ?? 'No se pudieron cargar los temas de Classroom.')
  } finally {
    loadingTopics.value = false
  }
}

function openTopicModal() {
  classroomMessage.value = ''
  if (!courseId.value) {
    showClassroomError('Selecciona una clase antes de crear un tema.')
    return
  }

  topicModalOpen.value = true
}

function handleTopicCreated(topic) {
  topics.value = [...topics.value.filter((item) => item.id !== topic.id), topic]
  topicId.value = topic.id
  classroomMessageType.value = 'success'
  classroomMessage.value = 'Tema creado correctamente.'
}

// --- Recursos guardados ---

function normalizeVideos(links) {
  if (!Array.isArray(links)) {
    return []
  }

  return links
    .map((link) =>
      typeof link === 'string'
        ? { url: link, title: link, type: getLinkType(link), selected: true }
        : {
            url: link?.url ?? '',
            title: link?.title || link?.url || '',
            type: link?.type || 'link',
            selected: link?.selected !== false,
          },
    )
    .filter((link) => link.url)
}

async function loadVideos() {
  const stored = await chrome.storage.local.get(YOUTUBE_LINKS_STORAGE_KEY)
  videos.value = normalizeVideos(stored[YOUTUBE_LINKS_STORAGE_KEY])
}

function handleVisibilityChange() {
  if (document.visibilityState === 'visible') {
    loadVideos()
  }
}

function handleStorageChange(changes, areaName) {
  if (areaName !== 'local' || !changes[YOUTUBE_LINKS_STORAGE_KEY]) {
    return
  }

  videos.value = normalizeVideos(changes[YOUTUBE_LINKS_STORAGE_KEY].newValue)
}

async function removeVideo(url) {
  const updated = videos.value.filter((video) => video.url !== url)
  videos.value = updated
  await chrome.storage.local.set({ [YOUTUBE_LINKS_STORAGE_KEY]: updated })
}

async function setVideoSelected(url, selected) {
  const updated = videos.value.map((video) => (video.url === url ? { ...video, selected } : video))
  videos.value = updated
  await chrome.storage.local.set({ [YOUTUBE_LINKS_STORAGE_KEY]: updated })
}

// --- Envíos ---

function getGeminiFormError() {
  const form = geminiForm.value
  if (!form.gem?.link) return 'Selecciona una Gema antes de enviar.'
  if (!hasCurricularContext(form.gem)) return 'Completa el contexto curricular de la Gema.'
  if (!form.grade?.id) return 'Selecciona un grado.'
  if (isPrimary(form.gem) && !form.area?.id) return 'Selecciona un área.'
  if (!form.title.trim()) return 'Ingresa el título de la sesión.'
  if (!form.purpose.trim()) return 'Ingresa el propósito de la sesión.'

  sanitizeDuration()
  const minutes = Number(geminiForm.value.duration)
  if (!Number.isInteger(minutes) || minutes <= 0) return 'Ingresa la duración de la sesión en minutos.'
  if (!getCompetencyNames().length) return 'Selecciona al menos una competencia del área.'
  if (!getSelectedVideos().length) return 'Selecciona al menos un video para enviar a Gemini.'
  return ''
}

async function sendToGemini() {
  geminiError.value = getGeminiFormError()
  if (geminiError.value) {
    return
  }

  // content/gemini.js lee este prompt cuando se abre la Gema y lo escribe en el editor.
  await chrome.storage.local.set({
    pendingPrompt: { text: buildPrompt(), createdAt: Date.now() },
  })
  openUrl(geminiForm.value.gem.link)
}

async function publishToClassroom() {
  classroomMessage.value = ''
  classroomLink.value = ''
  const selectedVideos = getSelectedVideos()
  const title = classroomTitle.value.trim()

  if (!title) {
    showClassroomError('Ingresa un título.')
    return
  }

  if (!courseId.value) {
    showClassroomError('Selecciona una clase.')
    return
  }

  if (!selectedVideos.length) {
    showClassroomError('Selecciona al menos un video.')
    return
  }

  publishing.value = true
  try {
    const course = courses.value.find((item) => item.id === courseId.value)
    const topic = topics.value.find((item) => item.id === topicId.value)
    const result = await classroomService.publish(
      {
        course_id: courseId.value,
        course_name: course?.name || null,
        title,
        description: classroomDescription.value.trim() || null,
        publication_type: publicationType.value === 'tarea' ? 'assignment' : 'material',
        publish_state: publishState.value === 'publicar' ? 'published' : 'draft',
        topic_id: topicId.value || null,
        topic_name: topic?.name || null,
        source_view: 'videos_classroom',
        links: selectedVideos.map((video) => ({ title: video.title || video.url, url: video.url })),
      },
      profile.value,
    )
    const courseworkUrl = course?.alternate_link
      ? `${course.alternate_link.replace('/c/', '/w/')}/t/all`
      : ''

    classroomMessage.value = result.alternate_link
      ? 'Enviado a Classroom correctamente.'
      : 'Guardado en Classroom correctamente.'
    classroomMessageType.value = 'success'
    classroomLink.value = result.alternate_link ?? courseworkUrl
  } catch (err) {
    console.log(err)
    showClassroomError(err.response?.data?.detail ?? 'No se pudo enviar a Classroom.')
  } finally {
    publishing.value = false
  }
}

onMounted(async () => {
  await loadProfile()
  await loadGems()
  await loadCourses()
  loadVideos()
  window.addEventListener('focus', loadVideos)
  document.addEventListener('visibilitychange', handleVisibilityChange)
  chrome.storage.onChanged.addListener(handleStorageChange)
})

watch(
  () => props.active,
  (isActive) => {
    if (isActive) {
      refreshGems()
    }
  },
)

onBeforeUnmount(() => {
  window.removeEventListener('focus', loadVideos)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  chrome.storage.onChanged.removeListener(handleStorageChange)
})
</script>

<template>
  <section class="videos-view">
    <v-snackbar
      :model-value="Boolean(toastMessage)"
      class="videos-toast"
      :color="toastColor"
      location="bottom"
      timeout="5200"
      @update:model-value="!$event && clearToast()"
    >
      <div class="videos-toast__content">
        <v-icon size="18">{{ toastIcon }}</v-icon>
        <strong>{{ toastMessage }}</strong>
        <a
          v-if="activeTab === 'classroom' && classroomLink"
          :href="classroomLink"
          target="_blank"
          rel="noreferrer"
        >
          Abrir
        </a>
      </div>
      <template #actions>
        <v-btn icon="mdi-close" size="small" variant="text" @click="clearToast" />
      </template>
    </v-snackbar>

    <section class="videos-action-tabs videos-action-tabs--nav">
      <div class="videos-action-tabs__nav">
        <v-tabs
          v-model="activeTab"
          class="videos-action-tabs__control"
          density="compact"
          grow
          hide-slider
        >
          <v-tab
            v-for="tab in tabs"
            :key="tab.id"
            class="videos-action-tabs__tab"
            :class="{
              'videos-action-tabs__tab--active': activeTab === tab.id,
              'videos-action-tabs__tab--loading': tabLoading[tab.id],
            }"
            :value="tab.id"
            @click="handleTabClick(tab.id)"
          >
            <v-progress-circular
              v-if="tabLoading[tab.id]"
              indeterminate
              size="13"
              width="2"
              class="me-2"
            />
            {{ tab.label }}
          </v-tab>
        </v-tabs>
        <v-btn
          class="videos-action-tabs__settings"
          icon="mdi-cog"
          size="small"
          variant="text"
          aria-label="Abrir configuraciones"
          title="Configuraciones"
          @click="emit('open-settings')"
        />
      </div>
    </section>

    <section class="videos-gem-selector">
      <v-select
        v-model="geminiForm.gem"
        :items="gems"
        :loading="loadingGems"
        density="compact"
        hide-details
        item-title="name"
        item-value="id"
        label="Gema especializada *"
        persistent-placeholder
        placeholder="Selecciona una Gema"
        variant="outlined"
        return-object
        autocomplete="off"
        @update:model-value="handleGemChange"
      >
        <template #item="{ props: itemProps, item }">
          <v-list-item
            v-bind="itemProps"
            class="videos-list-item--small"
            density="compact"
            :subtitle="gemContext(item)"
            :title="item.name"
          >
            <template #prepend>
              <div class="rounded-xl bg-purple-lighten-4 px-1 py-1 my-1 me-4">
                <v-icon size="large" color="purple-darken-2">mdi-diamond-stone</v-icon>
              </div>
            </template>
          </v-list-item>
        </template>
        <template #selection="{ item }">{{ item.name }}</template>
      </v-select>
      <p v-if="!geminiForm.gem" class="videos-gem-selector__hint">
        Selecciona una Gema para habilitar las opciones de envío.
      </p>
    </section>

    <section
      class="videos-session-accordion"
      :class="{ 'videos-session-accordion--open': !videosCollapsed }"
      aria-labelledby="session-videos-title"
    >
      <button
        class="videos-session-accordion__header"
        type="button"
        :aria-expanded="String(!videosCollapsed)"
        aria-controls="session-videos-panel"
        @click="videosCollapsed = !videosCollapsed"
      >
        <div class="videos-session-accordion__title">
          <h2 id="session-videos-title">Recursos</h2>
        </div>
        <span class="videos-session-accordion__count" :aria-label="`${videos.length} recursos`">{{
          videos.length
        }}</span>
        <v-icon class="videos-session-accordion__chevron" size="18">{{
          videosCollapsed ? 'mdi-chevron-down' : 'mdi-chevron-up'
        }}</v-icon>
      </button>

      <div v-if="!videosCollapsed" id="session-videos-panel" class="videos-session-accordion__body">
        <ul v-if="videos.length" class="videos-list">
          <li v-for="video in videos" :key="video.url" class="videos-list__item">
            <input
              class="videos-list__checkbox"
              type="checkbox"
              :checked="video.selected"
              :aria-label="`Usar ${video.title}`"
              @change="setVideoSelected(video.url, $event.target.checked)"
            />
            <div class="videos-list__content">
              <strong>{{ video.title }}</strong>
              <span>{{ video.url }}</span>
            </div>
            <button
              class="videos-list__remove"
              type="button"
              :aria-label="`Quitar ${video.title}`"
              @click="removeVideo(video.url)"
            >
              ×
            </button>
          </li>
        </ul>
        <div v-else class="videos-placeholder__empty">
          <span aria-hidden="true">▶</span>
          <div>
            <strong>Aún no hay recursos agregados</strong>
            <p>Usa el botón “Guardar para sesión” desde un contenido compatible.</p>
          </div>
        </div>
      </div>
    </section>

    <Transition name="videos-tabs-reveal">
      <section v-if="geminiForm.gem" class="videos-action-tabs videos-action-tabs--panel">
        <v-window v-model="activeTab">
          <v-window-item value="gemini">
            <v-row class="videos-panel-form videos-plain-form" no-gutters>
              <v-col cols="12">
                <v-text-field
                  v-model="geminiForm.title"
                  density="compact"
                  variant="outlined"
                  hide-details
                  label="Título de la sesión *"
                  persistent-placeholder
                  placeholder="Ej: Reconocemos los ecosistemas de nuestra comunidad"
                  autocomplete="off"
                />
              </v-col>
              <v-col cols="12">
                <v-select
                  v-model="geminiForm.grade"
                  :items="grades"
                  density="compact"
                  hide-details
                  item-title="name"
                  item-value="id"
                  variant="outlined"
                  return-object
                  label="Grado *"
                  persistent-placeholder
                  placeholder="Selecciona un grado"
                  autocomplete="off"
                />
              </v-col>
              <v-col v-if="isPrimary(geminiForm.gem)" cols="12">
                <v-select
                  v-model="geminiForm.area"
                  :items="areas"
                  density="compact"
                  hide-details
                  item-title="name"
                  item-value="id"
                  variant="outlined"
                  return-object
                  label="Área curricular *"
                  persistent-placeholder
                  placeholder="Selecciona un área curricular"
                  autocomplete="off"
                  @update:model-value="handleAreaChange"
                />
              </v-col>
              <v-col cols="12">
                <v-select
                  v-model="geminiForm.competences"
                  :items="competencies"
                  density="compact"
                  hide-details
                  item-title="name"
                  item-value="id"
                  variant="outlined"
                  multiple
                  chips
                  closable-chips
                  :chip-props="{ size: 'x-small', class: 'videos-competency-chip' }"
                  clearable
                  autocomplete="off"
                  label="Competencias del área *"
                  persistent-placeholder
                  placeholder="Selecciona competencias del área"
                  :disabled="isPrimary(geminiForm.gem) && !geminiForm.area"
                >
                  <template #item="{ props: itemProps, item }">
                    <v-list-item
                      v-bind="itemProps"
                      class="videos-list-item--small"
                      density="compact"
                      :title="itemTitle(item)"
                    >
                      <template #prepend>
                        <div class="rounded-xl bg-blue-lighten-4 px-1 py-1 my-1 me-4">
                          <v-icon size="large" color="blue-darken-2">mdi-school-outline</v-icon>
                        </div>
                      </template>
                      <template #append>
                        <v-icon
                          size="small"
                          class="videos-competency-check"
                          :class="{ 'videos-competency-check--active': isCompetencySelected(item) }"
                        >
                          mdi-check
                        </v-icon>
                      </template>
                    </v-list-item>
                  </template>
                </v-select>
              </v-col>
              <v-col cols="12">
                <v-select
                  v-model="geminiForm.transversalCompetences"
                  :items="transversalCompetencies"
                  density="compact"
                  hide-details
                  item-title="name"
                  item-value="id"
                  variant="outlined"
                  multiple
                  chips
                  closable-chips
                  :chip-props="{ size: 'x-small', class: 'videos-competency-chip' }"
                  clearable
                  autocomplete="off"
                  label="Competencias transversales"
                  persistent-placeholder
                  placeholder="Selecciona competencias transversales"
                >
                  <template #item="{ props: itemProps, item }">
                    <v-list-item
                      v-bind="itemProps"
                      class="videos-list-item--small"
                      density="compact"
                      :subtitle="item.raw?.code ?? item.code"
                      :title="itemTitle(item)"
                    >
                      <template #prepend>
                        <div class="rounded-xl bg-green-lighten-4 px-1 py-1 my-1 me-4">
                          <v-icon size="large" color="green-darken-2">mdi-axis-arrow</v-icon>
                        </div>
                      </template>
                    </v-list-item>
                  </template>
                </v-select>
              </v-col>
              <v-col cols="12">
                <v-text-field
                  v-model="geminiForm.duration"
                  density="compact"
                  variant="outlined"
                  hide-details
                  label="Duración de la sesión *"
                  persistent-placeholder
                  placeholder="Ej: 90"
                  type="text"
                  inputmode="numeric"
                  pattern="[0-9]*"
                  autocomplete="off"
                  suffix="min"
                  @update:model-value="sanitizeDuration"
                  @keydown="allowOnlyDigits"
                  @paste="allowOnlyDigitsPaste"
                />
              </v-col>
              <v-col cols="12">
                <v-textarea
                  v-model="geminiForm.purpose"
                  density="compact"
                  variant="outlined"
                  hide-details
                  label="Propósito de la sesión *"
                  rows="3"
                  persistent-placeholder
                  placeholder="Describe qué lograrán los estudiantes al finalizar la sesión..."
                />
              </v-col>
              <v-col cols="12">
                <v-textarea
                  v-model="geminiForm.prompt"
                  density="compact"
                  label="Instrucción adicional para la Gema (opcional)"
                  variant="outlined"
                  hide-details
                  rows="5"
                  persistent-placeholder
                  placeholder="Escribe las indicaciones para la Gema..."
                />
              </v-col>
              <v-col cols="12">
                <v-btn
                  block
                  variant="flat"
                  height="40"
                  rounded="lg"
                  class="videos-send-button text-none font-weight-bold"
                  :disabled="loadingContext || !canSendToGemini"
                  @click="sendToGemini"
                >
                  Enviar a Gemini
                </v-btn>
              </v-col>
            </v-row>
          </v-window-item>

          <v-window-item value="classroom">
            <div v-if="loadingCourses" class="videos-loading-state">
              <div class="videos-loading-state__header">
                <v-progress-circular indeterminate size="18" width="2" color="primary" />
                <strong>Cargando clases...</strong>
              </div>
              <v-progress-linear indeterminate color="primary" height="3" rounded />
              <div class="videos-loading-state__skeleton"><span /><span /><span /></div>
            </div>
            <v-row v-else class="videos-panel-form videos-plain-form videos-classroom-form" no-gutters>
              <v-col cols="12">
                <v-text-field
                  v-model="classroomTitle"
                  density="compact"
                  hide-details
                  label="Título *"
                  persistent-placeholder
                  placeholder="Ej: Videos sobre la fotosíntesis"
                  variant="outlined"
                />
              </v-col>
              <v-col cols="12">
                <v-textarea
                  v-model="classroomDescription"
                  density="compact"
                  hide-details
                  label="Instrucciones (opcional)"
                  persistent-placeholder
                  placeholder="Instrucciones breves para el estudiante..."
                  rows="5"
                  variant="outlined"
                />
              </v-col>
              <v-col cols="12">
                <v-select
                  v-model="courseId"
                  :items="courseOptions"
                  :loading="loadingCourses"
                  label="Clase *"
                  density="compact"
                  hide-details
                  item-title="title"
                  item-value="value"
                  persistent-placeholder
                  placeholder="Selecciona una clase"
                  variant="outlined"
                  @update:model-value="handleCourseChange"
                >
                  <template #item="{ props: itemProps, item }">
                    <v-list-item
                      v-bind="itemProps"
                      class="videos-list-item--small"
                      density="compact"
                      :title="item.title"
                    >
                      <template #prepend>
                        <div class="rounded-xl bg-pink-lighten-1 px-1 py-1 my-1 me-4">
                          <v-icon size="large">mdi-file-question-outline</v-icon>
                        </div>
                      </template>
                    </v-list-item>
                  </template>
                </v-select>
              </v-col>
              <v-col v-if="courseId" cols="12">
                <v-select
                  v-model="topicId"
                  :items="topicOptions"
                  :loading="loadingTopics"
                  label="Tema"
                  density="compact"
                  hide-details
                  item-title="title"
                  item-value="value"
                  persistent-placeholder
                  placeholder="Selecciona un tema (opcional)"
                  variant="outlined"
                  clearable
                >
                  <template #item="{ props: itemProps, item }">
                    <v-list-item
                      v-bind="itemProps"
                      class="videos-list-item--small"
                      density="compact"
                      :title="item.title"
                    >
                      <template #prepend>
                        <div class="rounded-xl bg-deep-purple-lighten-1 px-1 py-1 my-1 me-4">
                          <v-icon size="large">mdi-record-circle-outline</v-icon>
                        </div>
                      </template>
                    </v-list-item>
                  </template>
                </v-select>
                <div class="d-flex justify-end mt-1">
                  <v-btn
                    variant="text"
                    density="compact"
                    size="small"
                    class="text-none"
                    prepend-icon="mdi-plus"
                    :disabled="publishing || loadingTopics"
                    @click="openTopicModal"
                  >
                    Agregar tema
                  </v-btn>
                </div>
                <ClassroomTopicModal
                  v-model="topicModalOpen"
                  :course-id="courseId"
                  :profile="profile"
                  @created="handleTopicCreated"
                  @error="showClassroomError"
                />
              </v-col>
              <v-col cols="12" class="classroom-publish-options">
                <v-row dense align="center" justify="space-between">
                  <v-col cols="auto">
                    <v-radio-group
                      v-model="publicationType"
                      inline
                      hide-details
                      density="compact"
                      color="secondary"
                      class="ma-0"
                    >
                      <v-radio label="Material" value="material" />
                      <v-radio label="Tarea" value="tarea" />
                    </v-radio-group>
                  </v-col>
                  <v-col cols="auto">
                    <v-radio-group
                      v-model="publishState"
                      inline
                      hide-details
                      density="compact"
                      color="secondary"
                      class="ma-0"
                    >
                      <v-radio label="Borrador" value="borrador" />
                      <v-radio label="Publicar" value="publicar" />
                    </v-radio-group>
                  </v-col>
                </v-row>
              </v-col>
              <v-col cols="12">
                <div class="videos-classroom-actions">
                  <v-btn
                    block
                    :disabled="publishing || !canPublish"
                    :loading="publishing"
                    variant="flat"
                    height="40"
                    rounded="lg"
                    class="videos-send-button text-none font-weight-bold"
                    @click="publishToClassroom"
                  >
                    {{ publishing ? 'Enviando...' : 'Enviar a Classroom' }}
                  </v-btn>
                </div>
              </v-col>
            </v-row>
          </v-window-item>

          <v-window-item value="form">
            <Evaluacion :selected-videos="getSelectedVideos()" :selected-gem="geminiForm.gem" />
          </v-window-item>
        </v-window>
      </section>
    </Transition>
  </section>
</template>
