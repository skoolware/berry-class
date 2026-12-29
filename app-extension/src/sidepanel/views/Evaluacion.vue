<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import draggable from 'vuedraggable'
import ClassroomTopicModal from '@/components/ClassroomTopicModal.vue'
import { ClassroomService } from '@/services/ClassroomService'
import { FormsService } from '@/services/FormsService'
import { ProfileService } from '@/services/ProfileService'
import { getGoogleResourceType } from '@/utils/googleResources'
import '@/css/evaluation.css'

const YOUTUBE_LINKS_STORAGE_KEY = 'youtube_links'

const props = defineProps({
  selectedVideos: { type: Array, default: () => [] },
  selectedGem: { type: Object, default: null },
})

const classroomService = new ClassroomService()
const formsService = new FormsService()
const profileService = new ProfileService()

const profile = ref(null)
const courses = ref([])
const topics = ref([])
const questions = ref([])
const storedLinks = ref([])
const activeTab = ref(1)
const loadingSetup = ref(false)
const loadingCourses = ref(false)
const loadingTopics = ref(false)
const topicModalOpen = ref(false)
const generating = ref(false)
const saving = ref(false)
const success = ref('')
const error = ref('')
const createdQuiz = ref(null)
const modelUsed = ref(null)

const form = reactive({
  title: '',
  description: '',
  source_text: '',
  num_questions: 5,
  course_id: null,
  topic_id: null,
  publication_type: 'assignment',
  publish_state: 'draft',
})

const questionTypes = [
  { tipo: 'pregunta', nombre: 'Respuesta corta' },
  { tipo: 'alternativas', nombre: 'Opción múltiple' },
]

const busy = computed(() => saving.value || generating.value)
const totalScore = computed(() =>
  questions.value.reduce((total, question) => total + Number(question.puntaje || 0), 0),
)
const selectedCourse = computed(() => courses.value.find((course) => course.id === form.course_id))
const allExpanded = computed(
  () => questions.value.length > 0 && questions.value.every((question) => question.is_open === 1),
)
const dataTabLoading = computed(() => loadingCourses.value || loadingTopics.value || saving.value)
const formUrl = computed(
  () =>
    createdQuiz.value?.form?.edit_url ||
    createdQuiz.value?.form?.preview_url ||
    createdQuiz.value?.form?.published_url ||
    '',
)
const canSubmit = computed(
  () =>
    form.title.trim().length >= 3 &&
    Boolean(form.course_id) &&
    questions.value.length > 0 &&
    questions.value.every(isQuestionComplete),
)
const gemContext = computed(() => getGemContext(props.selectedGem))

const activeVideos = computed(() =>
  props.selectedVideos.length ? props.selectedVideos : storedLinks.value.filter((link) => link.selected),
)
const resources = computed(() =>
  activeVideos.value
    .map((video) => ({
      title: video?.title || video?.url || '',
      url: video?.url || '',
      resource_type: video?.type || 'link',
    }))
    .filter((resource) => resource.url),
)

// --- Utilidades ---

function unwrapItem(item) {
  return item?.raw ?? item ?? {}
}

function itemTitle(item) {
  const raw = unwrapItem(item)
  return raw.name ?? raw.title ?? item?.title ?? ''
}

function itemSubtitle(item) {
  const raw = unwrapItem(item)
  return raw.section ?? raw.subtitle ?? ''
}

function hasText(value) {
  return String(value ?? '').trim().length > 0
}

function getGemContext(gem) {
  if (!gem?.level) {
    return null
  }

  const isPrimary = String(gem.level).toLowerCase().includes('primaria')
  return isPrimary
    ? { level: gem.level, cycle: gem.cycle || null }
    : { level: gem.level, area: gem.area || null }
}

function isQuestionComplete(question) {
  if (!hasText(question?.pregunta) || Number(question?.puntaje || 0) <= 0) {
    return false
  }

  if (question.tipo === 'alternativas') {
    const alternatives = Array.isArray(question.alternativas) ? question.alternativas : []
    return (
      alternatives.length >= 2 &&
      alternatives.every((alternative) => hasText(alternative.alternativa)) &&
      hasText(question.correcta)
    )
  }

  return hasText(question?.respuesta)
}

function getErrorMessage(err, fallback) {
  const detail = err?.response?.data?.detail
  if (typeof detail === 'string') {
    return detail
  }

  if (Array.isArray(detail)) {
    const messages = detail.map((item) => getValidationMessage(item))
    return [...new Set(messages)].join(' ')
  }

  if (detail && typeof detail === 'object') {
    return detail.message ?? detail.error ?? JSON.stringify(detail)
  }

  return fallback
}

function getValidationMessage(item) {
  const location = Array.isArray(item?.loc) ? item.loc : []
  const field = location[location.length - 1]
  if (field === 'title') return 'Ingresa un título de al menos 3 caracteres.'
  if (field === 'course_id') return 'Selecciona una clase.'
  if (field === 'questions') return 'Agrega al menos una pregunta.'
  return item?.msg ?? JSON.stringify(item)
}

// --- Preguntas ---

function createAlternative(text = '') {
  return { id: crypto.randomUUID(), alternativa: text }
}

function createAlternatives() {
  return Array.from({ length: 4 }, () => createAlternative())
}

function createShortQuestion() {
  return {
    id: crypto.randomUUID(),
    tipo: 'pregunta',
    is_open: 1,
    pregunta: '',
    respuesta: '',
    puntaje: 1,
  }
}

function createMultipleChoiceQuestion() {
  return {
    id: crypto.randomUUID(),
    tipo: 'alternativas',
    is_open: 1,
    pregunta: '',
    alternativas: createAlternatives(),
    correcta: '',
    puntaje: 1,
  }
}

function fromGenerated(question) {
  const base = {
    ...question,
    id: crypto.randomUUID(),
    is_ai: true,
    is_open: 1,
    puntaje: Number(question.puntaje || 1),
  }

  if (question.tipo !== 'alternativas') {
    return base
  }

  return {
    ...base,
    alternativas: (question.alternativas ?? []).map((item) =>
      createAlternative(typeof item === 'string' ? item : item.alternativa),
    ),
  }
}

function addQuestion(type = 'pregunta') {
  questions.value.push(type === 'alternativas' ? createMultipleChoiceQuestion() : createShortQuestion())
}

function toggleAll() {
  const isOpen = allExpanded.value ? null : 1
  questions.value.forEach((question) => {
    question.is_open = isOpen
  })
}

function removeQuestion(index) {
  questions.value.splice(index, 1)
}

function canDrag() {
  return questions.value.length > 1 && !busy.value
}

function resetAnswer(question) {
  question.respuesta = ''
  question.correcta = ''
  question.alternativas = question.tipo === 'alternativas' ? createAlternatives() : []
}

function questionTitle(question) {
  return String(question?.pregunta ?? '').trim()
}

function addAlternative(question) {
  question.alternativas.push(createAlternative())
}

function removeAlternative(question, alternative) {
  if (question.alternativas.length <= 2) {
    return
  }

  if (question.correcta === alternative.alternativa) {
    question.correcta = ''
  }
  question.alternativas = question.alternativas.filter((item) => item.id !== alternative.id)
}

function serializeQuestions() {
  return questions.value.map((question) =>
    question.tipo === 'alternativas'
      ? {
          tipo: question.tipo,
          pregunta: question.pregunta,
          alternativas: question.alternativas.map((item) => ({ alternativa: item.alternativa })),
          correcta: question.correcta,
          puntaje: Number(question.puntaje || 1),
        }
      : {
          tipo: question.tipo,
          pregunta: question.pregunta,
          respuesta: question.respuesta,
          puntaje: Number(question.puntaje || 1),
        },
  )
}

// --- Recursos guardados ---

function getLinkType(url) {
  return url.includes('youtube.com') || url.includes('youtu.be')
    ? 'youtube'
    : getGoogleResourceType(url) || 'link'
}

function normalizeLinks(links) {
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
            type: link?.type || link?.resource_type || 'link',
            selected: link?.selected !== false,
          },
    )
    .filter((link) => link.url)
}

async function loadStoredLinks() {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) {
    return
  }

  const stored = await chrome.storage.local.get(YOUTUBE_LINKS_STORAGE_KEY)
  storedLinks.value = normalizeLinks(stored[YOUTUBE_LINKS_STORAGE_KEY])
}

function handleStorageChange(changes, areaName) {
  if (areaName !== 'local' || !changes[YOUTUBE_LINKS_STORAGE_KEY]) {
    return
  }

  storedLinks.value = normalizeLinks(changes[YOUTUBE_LINKS_STORAGE_KEY].newValue)
}

// --- Classroom ---

async function loadProfile() {
  profile.value = await profileService.getChromeProfile()
}

async function loadCourses() {
  loadingCourses.value = true
  error.value = ''
  try {
    courses.value = await classroomService.listCourses(profile.value)
  } catch {
    error.value = 'No se pudieron cargar las clases de Classroom.'
  } finally {
    loadingCourses.value = false
  }
}

async function handleCourseChange() {
  topics.value = []
  form.topic_id = null
  topicModalOpen.value = false

  if (!form.course_id) {
    return
  }

  loadingTopics.value = true
  try {
    topics.value = await classroomService.listTopics(form.course_id, profile.value)
  } catch {
    error.value = 'No se pudieron cargar los temas de la clase.'
  } finally {
    loadingTopics.value = false
  }
}

function openTopicModal() {
  clearMessages()
  if (!form.course_id) {
    error.value = 'Selecciona una clase antes de crear un tema.'
    return
  }

  topicModalOpen.value = true
}

function handleTopicCreated(topic) {
  topics.value = [...topics.value.filter((item) => item.id !== topic.id), topic]
  form.topic_id = topic.id
  success.value = 'Tema creado correctamente.'
}

function clearMessages() {
  success.value = ''
  error.value = ''
}

// --- Generación y envío ---

async function generateQuestions() {
  clearMessages()
  createdQuiz.value = null

  if (!form.source_text.trim() && !resources.value.length) {
    error.value = 'Agrega contenido base o selecciona recursos para generar preguntas.'
    return
  }

  generating.value = true
  try {
    const data = await formsService.generateQuestions(
      {
        title: form.title.trim() || 'Cuestionario',
        source_text: form.source_text,
        num_questions: form.num_questions,
        youtube_links: resources.value,
        gem_context: gemContext.value,
      },
      profile.value,
    )
    questions.value = [...questions.value, ...data.questions.map(fromGenerated)]
    modelUsed.value = data.model_used || modelUsed.value
    success.value = 'Preguntas generadas correctamente.'
  } catch (err) {
    error.value = getErrorMessage(err, 'No se pudieron generar las preguntas.')
  } finally {
    generating.value = false
  }
}

function getFormError() {
  if (form.title.trim().length < 3) return 'Ingresa un título de al menos 3 caracteres.'
  if (!form.course_id) return 'Selecciona una clase.'
  if (!questions.value.length) return 'Agrega al menos una pregunta.'
  if (!questions.value.every(isQuestionComplete)) {
    return 'Completa los campos obligatorios de cada pregunta.'
  }
  return ''
}

async function submitQuiz() {
  clearMessages()
  createdQuiz.value = null
  error.value = getFormError()
  if (error.value) {
    return
  }

  saving.value = true
  try {
    createdQuiz.value = await formsService.createQuiz(
      {
        title: form.title.trim(),
        description: form.description.trim() || null,
        course_id: form.course_id,
        topic_id: form.topic_id || null,
        publication_type: form.publication_type,
        publish_state: form.publish_state,
        questions: serializeQuestions(),
        model_used: modelUsed.value,
        source_text: form.source_text.trim() || null,
        youtube_links: resources.value,
      },
      profile.value,
    )
    success.value = 'Evaluación creada correctamente.'
  } catch (err) {
    error.value = getErrorMessage(err, 'No se pudo crear la evaluación.')
  } finally {
    saving.value = false
  }
}

onMounted(async () => {
  loadingSetup.value = true
  try {
    await loadProfile()
    await loadCourses()
    await loadStoredLinks()
    if (typeof chrome !== 'undefined') {
      chrome.storage?.onChanged?.addListener(handleStorageChange)
    }
  } catch {
    error.value = 'No se pudo obtener el perfil de Chrome.'
  } finally {
    loadingSetup.value = false
  }
})

onBeforeUnmount(() => {
  if (typeof chrome !== 'undefined') {
    chrome.storage?.onChanged?.removeListener(handleStorageChange)
  }
})
</script>

<template>
  <div class="evaluation-origin">
    <v-card elevation="0" density="compact">
      <v-card-text class="pa-0">
        <v-snackbar
          :model-value="Boolean(success || error)"
          class="evaluation-toast"
          :color="success ? '#2e7d32' : '#c62828'"
          location="bottom"
          timeout="5200"
          @update:model-value="!$event && clearMessages()"
        >
          <div class="d-flex align-center ga-2 text-caption">
            <v-icon size="18">{{ success ? 'mdi-check-circle-outline' : 'mdi-alert-outline' }}</v-icon>
            <strong class="text-truncate">{{ success || error }}</strong>
            <a
              v-if="success && formUrl"
              :href="formUrl"
              target="_blank"
              rel="noreferrer"
              class="text-white font-weight-bold text-decoration-underline flex-shrink-0"
            >
              Ver formulario
            </a>
            <a
              v-if="success && createdQuiz?.classroom?.alternate_link"
              :href="createdQuiz.classroom.alternate_link"
              target="_blank"
              rel="noreferrer"
              class="text-white font-weight-bold text-decoration-underline flex-shrink-0"
            >
              Ver publicación
            </a>
          </div>
          <template #actions>
            <v-btn icon="mdi-close" size="small" variant="text" @click="clearMessages" />
          </template>
        </v-snackbar>

        <div v-if="loadingSetup" class="evaluation-loading-state">
          <div class="evaluation-loading-state__header">
            <v-progress-circular indeterminate size="18" width="2" color="primary" />
            <strong>Cargando configuración...</strong>
          </div>
          <v-progress-linear indeterminate color="primary" height="3" rounded />
          <div class="evaluation-loading-state__skeleton"><span /><span /><span /></div>
        </div>

        <form v-else @submit.prevent="submitQuiz">
          <div>
            <div class="mb-1 pa-0 border rounded bg-grey-lighten-5">
              <v-tabs
                v-model="activeTab"
                class="evaluation-tabs"
                selected-class="bg-white border-y-0 border-e-0 text-blue-darken-3"
                density="compact"
                grow
                hide-slider
              >
                <v-tab
                  :value="1"
                  class="evaluation-tabs__tab py-0 evaluation-tab-loader"
                  :class="{ 'evaluation-tab-loader--active': dataTabLoading }"
                  density="compact"
                >
                  <v-progress-circular
                    v-if="dataTabLoading"
                    indeterminate
                    size="13"
                    width="2"
                    class="me-2"
                  />
                  <v-icon v-else-if="activeTab === 1" class="evaluation-tabs__check" size="15"
                    >mdi-check</v-icon
                  >
                  Datos Generales
                </v-tab>
                <v-tab
                  :value="2"
                  class="evaluation-tabs__tab py-0 evaluation-tab-loader"
                  :class="{ 'evaluation-tab-loader--active': busy }"
                  density="compact"
                >
                  <v-progress-circular v-if="busy" indeterminate size="13" width="2" class="me-2" />
                  <v-icon v-else-if="activeTab === 2" class="evaluation-tabs__check" size="15"
                    >mdi-check</v-icon
                  >
                  Preguntas
                </v-tab>
              </v-tabs>
            </div>

            <v-tabs-window v-model="activeTab">
              <v-tabs-window-item :value="1">
                <div class="evaluation-data-panel py-4 mb-2">
                  <v-row dense>
                    <v-col cols="12">
                      <v-text-field
                        v-model="form.title"
                        density="compact"
                        variant="outlined"
                        hide-details="auto"
                        label="Título *"
                        persistent-placeholder
                        placeholder="Ingresa el título"
                        :title="form.title"
                        :loading="loadingCourses"
                        :disabled="busy"
                        rounded="large"
                        autocomplete="off"
                      />
                    </v-col>
                    <v-col cols="12">
                      <v-textarea
                        v-model="form.description"
                        density="compact"
                        variant="outlined"
                        hide-details="auto"
                        label="Instrucciones (opcional)"
                        rows="6"
                        persistent-placeholder
                        placeholder="Escribe las indicaciones para tus estudiantes..."
                        :disabled="busy"
                      />
                    </v-col>
                    <v-col cols="12">
                      <v-select
                        v-model="form.course_id"
                        item-value="id"
                        item-title="name"
                        :items="courses"
                        variant="outlined"
                        density="compact"
                        hide-details="auto"
                        clearable
                        :loading="loadingCourses"
                        label="Clase *"
                        :disabled="busy"
                        rounded="md"
                        persistent-placeholder
                        placeholder="Selecciona una clase"
                        autocomplete="off"
                        @update:model-value="handleCourseChange"
                      >
                        <template #item="{ props: itemProps, item }">
                          <v-list-item
                            v-bind="itemProps"
                            :title="itemTitle(item)"
                            :subtitle="itemSubtitle(item)"
                            class="py-1 border-thin border-x-0 border-t border-b-0"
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
                    <v-col v-if="selectedCourse" cols="12">
                      <v-select
                        v-model="form.topic_id"
                        item-value="id"
                        item-title="name"
                        :items="topics"
                        variant="outlined"
                        density="compact"
                        hide-details="auto"
                        label="Tema"
                        persistent-placeholder
                        placeholder="Selecciona un tema (Opcional)"
                        clearable
                        :loading="loadingTopics"
                        :disabled="busy"
                        rounded="md"
                        autocomplete="off"
                      >
                        <template #item="{ props: itemProps, item }">
                          <v-list-item
                            v-bind="itemProps"
                            :title="itemTitle(item)"
                            class="py-1 border-thin border-x-0 border-t border-b-0"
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
                          text="Agregar tema"
                          :disabled="busy"
                          @click="openTopicModal"
                        />
                      </div>
                      <ClassroomTopicModal
                        v-model="topicModalOpen"
                        :course-id="form.course_id"
                        :profile="profile"
                        @created="handleTopicCreated"
                        @error="error = $event"
                      />
                    </v-col>
                  </v-row>
                </div>
                <v-row
                  dense
                  align="center"
                  justify="space-between"
                  class="classroom-publish-options px-4 pt-1 pb-6"
                >
                  <v-col cols="auto">
                    <v-radio-group
                      v-model="form.publication_type"
                      inline
                      hide-details
                      density="compact"
                      color="secondary"
                      class="ma-0"
                    >
                      <v-radio label="Tarea" value="assignment" />
                      <v-radio label="Material" value="material" />
                    </v-radio-group>
                  </v-col>
                  <v-col cols="auto">
                    <v-radio-group
                      v-model="form.publish_state"
                      inline
                      hide-details
                      density="compact"
                      color="secondary"
                      class="ma-0"
                    >
                      <v-radio label="Borrador" value="draft" />
                      <v-radio label="Publicar" value="published" />
                    </v-radio-group>
                  </v-col>
                </v-row>
              </v-tabs-window-item>

              <v-tabs-window-item :value="2">
                <div class="evaluation-questions-panel">
                  <v-row dense>
                    <v-col cols="12">
                      <div class="evaluation-questions-panel__generator pt-2 pb-4">
                        <label
                          class="d-block mb-1 text-center text-caption font-weight-bold text-grey-darken-3"
                        >
                          Genera preguntas con Gemini
                        </label>
                        <div
                          v-if="resources.length"
                          class="text-grey-darken-2 text-caption text-center text-label-small"
                        >
                          {{ resources.length }} recurso(s) seleccionado(s) como contexto para Gemini
                        </div>
                        <v-textarea
                          v-model="form.source_text"
                          density="compact"
                          variant="outlined"
                          hide-details="auto"
                          label="Instrucciones adicionales para personalizar formulario (opcional)"
                          rows="2"
                          class="mb-2"
                          persistent-placeholder
                          placeholder="Nivel de complejidad, temas a priorizar, tipo de preguntas, etc."
                          :disabled="busy"
                        />
                        <v-row class="evaluation-question-toolbar" dense>
                          <v-col cols="4" class="evaluation-question-toolbar__count">
                            <v-number-input
                              v-model="form.num_questions"
                              control-variant="split"
                              inset
                              density="compact"
                              variant="outlined"
                              :min="1"
                              :max="20"
                              :loading="generating"
                              label="Cantidad"
                              :disabled="busy"
                              hide-details="auto"
                              class="d-flex align-center py-0"
                            />
                          </v-col>
                          <v-col class="evaluation-question-toolbar__generate">
                            <v-btn
                              prepend-icon="mdi-creation"
                              rounded="lg"
                              elevation="0"
                              :loading="generating"
                              :disabled="busy"
                              class="evaluation-generate-button w-100"
                              @click="generateQuestions"
                            >
                              Generar
                            </v-btn>
                          </v-col>
                          <v-col cols="auto" class="evaluation-question-toolbar__toggle-col">
                            <div class="evaluation-question-toolbar__toggle-wrap">
                              <v-tooltip
                                location="top"
                                :text="allExpanded ? 'Contraer preguntas' : 'Expandir preguntas'"
                              >
                                <template #activator="{ props: tooltipProps }">
                                  <v-btn
                                    v-bind="tooltipProps"
                                    variant="text"
                                    density="comfortable"
                                    :icon="allExpanded ? 'mdi-arrow-collapse-all' : 'mdi-arrow-expand-all'"
                                    class="evaluation-question-toolbar__toggle"
                                    :aria-label="allExpanded ? 'Contraer preguntas' : 'Expandir preguntas'"
                                    :disabled="!questions.length"
                                    @click="toggleAll"
                                  />
                                </template>
                              </v-tooltip>
                            </div>
                          </v-col>
                        </v-row>
                      </div>

                      <div class="questions-scroll overflow-y-auto border-t border-b">
                        <draggable
                          :list="questions"
                          item-key="id"
                          handle=".cursor-move"
                          ghost-class="opacity-50"
                          chosen-class="elevation-4"
                          drag-class="opacity-75"
                          :animation="200"
                          :disabled="!canDrag()"
                        >
                          <template #item="{ element: question, index }">
                            <div class="mb-1">
                              <v-expansion-panels
                                v-model="question.is_open"
                                variant="accordion"
                                class="question-fields border rounded-lg mb-4"
                              >
                                <v-expansion-panel
                                  rounded="lg"
                                  elevation="0"
                                  :value="1"
                                  class="overflow-hidden"
                                  :class="{ 'ai-border': question.is_ai }"
                                >
                                  <v-expansion-panel-title
                                    class="px-0 py-0 bg-blue-grey-darken-2 text-white"
                                  >
                                    <v-row dense align="center" class="question-title-row">
                                      <v-col
                                        cols="auto"
                                        class="question-drag-col d-flex justify-center text-white"
                                        :class="canDrag() ? 'cursor-move' : 'cursor-default opacity-50'"
                                        @click.stop
                                      >
                                        <v-icon>mdi-drag-vertical</v-icon>
                                      </v-col>
                                      <v-col class="question-header-main">
                                        <v-row
                                          no-gutters
                                          align="center"
                                          class="question-header-content"
                                        >
                                          <v-col
                                            class="question-title-col d-flex align-center text-white"
                                          >
                                            <div
                                              class="question-title-text font-weight-bold text-truncate"
                                            >
                                              <span class="question-index px-1 me-2 bg-white">{{
                                                index + 1
                                              }}</span>
                                              <span
                                                v-if="questionTitle(question)"
                                                class="question-name text-truncate"
                                                >{{ questionTitle(question) }}</span
                                              >
                                              <span v-else class="question-name text-truncate"
                                                ><i>PREGUNTA INCOMPLETA</i></span
                                              >
                                            </div>
                                          </v-col>
                                          <v-col
                                            cols="auto"
                                            class="question-actions-col d-flex align-center justify-end"
                                          >
                                            <v-chip
                                              v-if="question.is_ai"
                                              size="x-small"
                                              variant="tonal"
                                              color="white"
                                              class="me-1"
                                            >
                                              <v-icon size="small">mdi-creation</v-icon>
                                            </v-chip>
                                            <v-btn
                                              density="compact"
                                              variant="plain"
                                              color="white"
                                              icon="mdi-close"
                                              class="question-remove-button"
                                              :loading="saving"
                                              @click.stop="removeQuestion(index)"
                                            />
                                          </v-col>
                                        </v-row>
                                      </v-col>
                                    </v-row>
                                  </v-expansion-panel-title>

                                  <v-expansion-panel-text class="question-fields mt-1 rounded-lg">
                                    <v-row dense>
                                      <v-col cols="7">
                                        <v-text-field
                                          v-model="question.pregunta"
                                          variant="outlined"
                                          density="compact"
                                          label="Pregunta *"
                                          placeholder="Pregunta"
                                          :title="question.pregunta"
                                          hide-details="auto"
                                          :disabled="busy"
                                          autocomplete="off"
                                        />
                                      </v-col>
                                      <v-col cols="5">
                                        <v-select
                                          v-model="question.tipo"
                                          variant="outlined"
                                          density="compact"
                                          :items="questionTypes"
                                          item-title="nombre"
                                          item-value="tipo"
                                          label="Tipo *"
                                          hide-details="auto"
                                          :disabled="busy"
                                          persistent-placeholder
                                          placeholder="Selecciona el tipo"
                                          @update:model-value="resetAnswer(question)"
                                        />
                                      </v-col>
                                      <v-col :cols="question.tipo === 'pregunta' ? 8 : 12" class="py-0">
                                        <div v-if="question.tipo === 'pregunta'">
                                          <v-text-field
                                            v-model="question.respuesta"
                                            variant="outlined"
                                            label="Respuesta *"
                                            density="compact"
                                            hide-details="auto"
                                            placeholder="Respuesta"
                                            class="mb-2"
                                            :disabled="busy"
                                            autocomplete="off"
                                          />
                                        </div>
                                        <div v-else>
                                          <v-radio-group
                                            v-model="question.correcta"
                                            placeholder="Alternativas"
                                            :disabled="busy"
                                            hide-details="auto"
                                          >
                                            <v-radio
                                              v-for="(alternative, position) in question.alternativas"
                                              :key="alternative.id"
                                              :value="alternative.alternativa"
                                              class="question-alternative-radio mb-1"
                                            >
                                              <template #label>
                                                <v-text-field
                                                  v-model="alternative.alternativa"
                                                  variant="plain"
                                                  density="compact"
                                                  class="question-alternative-field ms-3"
                                                  hide-details="auto"
                                                  :placeholder="`Alternativa ${position + 1}`"
                                                  :disabled="busy"
                                                >
                                                  <template #append>
                                                    <v-btn
                                                      density="compact"
                                                      variant="plain"
                                                      icon="mdi-close"
                                                      :disabled="busy"
                                                      @click.stop="
                                                        removeAlternative(question, alternative)
                                                      "
                                                    />
                                                  </template>
                                                </v-text-field>
                                              </template>
                                            </v-radio>
                                          </v-radio-group>
                                        </div>
                                      </v-col>
                                      <v-col
                                        v-if="question.tipo === 'alternativas'"
                                        cols="8"
                                        class="py-0"
                                      >
                                        <v-btn
                                          variant="plain"
                                          color="grey-darken-3"
                                          text="Otra opción"
                                          prepend-icon="mdi-plus"
                                          density="compact"
                                          class="mt-0"
                                          :disabled="busy"
                                          @click="addAlternative(question)"
                                        />
                                      </v-col>
                                      <v-col cols="4" class="py-0">
                                        <v-text-field
                                          v-model="question.puntaje"
                                          type="number"
                                          inputmode="numeric"
                                          min="1"
                                          label="Puntaje *"
                                          variant="outlined"
                                          density="compact"
                                          hide-details="auto"
                                          placeholder="Puntaje"
                                          class="question-score-field mb-2"
                                          :disabled="busy"
                                          autocomplete="off"
                                        />
                                      </v-col>
                                    </v-row>
                                  </v-expansion-panel-text>
                                </v-expansion-panel>
                              </v-expansion-panels>
                            </div>
                          </template>
                        </draggable>

                        <div v-if="questions.length === 0" class="pa-3">
                          <v-sheet
                            rounded="lg"
                            class="d-flex align-center justify-center text-center text-grey-darken-1 text-caption font-weight-bold border"
                            min-height="72"
                          >
                            <v-icon class="me-1" size="small">mdi-help-circle-outline</v-icon>
                            Aún no has agregado preguntas.
                          </v-sheet>
                        </div>
                      </div>
                    </v-col>

                    <v-col
                      cols="12"
                      class="evaluation-question-summary d-flex align-center justify-space-between ga-2 px-4"
                    >
                      <span
                        class="flex-grow-1 text-center text-caption font-weight-bold text-blue-grey-darken-2"
                      >
                        {{ questions.length }} {{ questions.length === 1 ? 'Pregunta' : 'Preguntas' }}
                      </span>
                      <v-btn
                        variant="flat"
                        icon="mdi-plus"
                        size="small"
                        color="secondary"
                        class="mx-2"
                        title="Agregar pregunta"
                        aria-label="Agregar pregunta"
                        :disabled="busy"
                        @click="addQuestion('pregunta')"
                      />
                      <span
                        class="flex-grow-1 text-center text-caption font-weight-bold"
                        :class="totalScore > 20 ? 'text-red-darken-3' : 'text-blue-grey-darken-2'"
                      >
                        {{ totalScore }} {{ totalScore === 1 ? 'punto' : 'puntos' }}
                      </span>
                    </v-col>
                  </v-row>
                </div>
              </v-tabs-window-item>
            </v-tabs-window>
          </div>

          <v-row density="comfortable" no-gutters class="evaluation-submit-row">
            <v-col cols="12" class="evaluation-submit-row__button px-4 pb-2">
              <v-btn
                variant="flat"
                block
                height="40"
                rounded="lg"
                :loading="saving"
                :disabled="busy || !canSubmit"
                type="submit"
                class="evaluation-send-button text-none font-weight-bold"
              >
                Enviar a Classroom
              </v-btn>
            </v-col>
            <v-col
              v-if="createdQuiz?.classroom?.alternate_link"
              cols="12"
              class="d-flex justify-center ga-2 px-4 pb-3"
            >
              <v-btn
                :href="createdQuiz.classroom.alternate_link"
                target="_blank"
                rel="noreferrer"
                variant="outlined"
                size="small"
                color="primary"
                class="text-none"
              >
                Abrir en Classroom
              </v-btn>
            </v-col>
          </v-row>
        </form>
      </v-card-text>
    </v-card>
  </div>
</template>
