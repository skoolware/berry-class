<script setup>
import { ref, watch } from 'vue'
import { ClassroomService } from '@/services/ClassroomService'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  courseId: { type: String, default: '' },
  profile: { type: Object, default: null },
})
const emit = defineEmits(['update:modelValue', 'created', 'error'])

const classroomService = new ClassroomService()
const name = ref('')
const saving = ref(false)
const error = ref('')

watch(
  () => props.modelValue,
  (isOpen) => {
    if (isOpen) {
      name.value = ''
      error.value = ''
    }
  },
)

function close() {
  if (!saving.value) {
    emit('update:modelValue', false)
  }
}

async function createTopic() {
  error.value = ''
  const topicName = name.value.trim()

  if (!props.courseId) {
    error.value = 'Selecciona una clase antes de crear un tema.'
    return
  }

  if (topicName.length < 3) {
    error.value = 'El tema debe tener al menos 3 caracteres.'
    return
  }

  saving.value = true
  try {
    const topic = await classroomService.createTopic(props.courseId, { name: topicName }, props.profile)
    emit('created', topic)
    emit('update:modelValue', false)
  } catch (err) {
    error.value = getErrorMessage(err)
    emit('error', error.value)
  } finally {
    saving.value = false
  }
}

function getErrorMessage(err) {
  const detail = err?.response?.data?.detail
  if (typeof detail === 'string') {
    return detail
  }

  if (Array.isArray(detail)) {
    return detail.map((item) => item?.msg ?? JSON.stringify(item)).join(' ')
  }

  return 'No se pudo crear el tema.'
}
</script>

<template>
  <v-dialog
    :model-value="modelValue"
    max-width="360"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <v-card class="classroom-topic-modal" elevation="8">
      <v-card-title class="classroom-topic-modal__title"> Crear tema </v-card-title>
      <v-card-text class="classroom-topic-modal__body">
        <v-snackbar
          :model-value="Boolean(error)"
          color="#c62828"
          location="bottom"
          timeout="3600"
          @update:model-value="!$event && (error = '')"
        >
          {{ error }}
          <template #actions>
            <v-btn icon="mdi-close" size="small" variant="text" @click="error = ''" />
          </template>
        </v-snackbar>
        <v-text-field
          v-model="name"
          autofocus
          autocomplete="off"
          density="compact"
          hide-details="auto"
          label="Nombre"
          persistent-placeholder
          placeholder="Ej: Semana 4"
          variant="outlined"
          :disabled="saving"
          @keydown.enter.prevent="createTopic"
        />
      </v-card-text>
      <v-card-actions class="classroom-topic-modal__actions">
        <v-btn variant="text" :disabled="saving" @click="close"> Cancelar </v-btn>
        <v-btn
          color="primary"
          prepend-icon="mdi-check"
          variant="flat"
          :disabled="!name.trim()"
          :loading="saving"
          @click="createTopic"
        >
          Guardar
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.classroom-topic-modal {
  border-radius: 8px;
}
.classroom-topic-modal__title {
  color: #20242c;
  min-height: 38px;
  padding: 12px 16px 4px;
  font-size: 16px;
  font-weight: 700;
  line-height: 1.2;
}
.classroom-topic-modal__body {
  padding: 14px 16px 10px;
}
.classroom-topic-modal__actions {
  gap: 6px;
  padding: 8px 16px 14px;
}
.classroom-topic-modal__actions :deep(.v-btn) {
  text-transform: none;
  min-height: 32px;
  font-size: 12px;
}
</style>
