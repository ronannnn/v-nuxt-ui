<script setup lang="ts">
import { computed, ref } from 'vue'
import { useSubmitting } from '#v/composables/useBoolean'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

const props = withDefaults(defineProps<{
  ids?: (string | number)[]
  models?: any[]
  displayFn?: ((model: any) => string | undefined)
  onDelete?: ((ids: (string | number)[]) => Promise<void> | void)
}>(), {
  ids: () => [],
  models: () => []
})

const emit = defineEmits<{
  close: [boolean]
}>()

const { text } = useLibraryLocale()
const errorMessage = ref('')

const effectiveIds = computed<(string | number)[]>(() => {
  if (props.models && props.models.length > 0) {
    return props.models.map(m => m.id)
  }
  return props.ids ?? []
})

const displayLabels = computed<string[]>(() => {
  if (props.models && props.models.length > 0) {
    if (props.displayFn) {
      return props.models.map(m => props.displayFn!(m) ?? String(m.id))
    }
    return props.models.map(m => String(m.id))
  }
  return (props.ids ?? []).map(id => String(id))
})

const { submitting, startSubmitting, endSubmitting } = useSubmitting()
async function onSubmit(e: MouseEvent) {
  if (!props.onDelete) return
  e.preventDefault()
  errorMessage.value = ''
  try {
    startSubmitting()
    await props.onDelete(effectiveIds.value)
    emit('close', true)
  } catch (cause) {
    errorMessage.value = cause instanceof Error ? cause.message : String(cause)
  } finally {
    endSubmitting()
  }
}
</script>

<template>
  <UModal
    :title="text('确认删除所选数据', 'Confirm deletion')"
    :description="text('删除后数据将无法恢复，请谨慎操作。', 'This action cannot be undone.')"
    :close="{ onClick: () => emit('close', false) }"
    :dismissible="false"
  >
    <template #body>
      <div v-if="effectiveIds.length > 0" class="mb-4">
        <p class="mb-2 text-sm text-muted">
          {{ text('以下数据将被删除：', 'The following records will be deleted:') }}
        </p>
        <ul class="list-inside list-disc space-y-1">
          <li
            v-for="(label, index) in displayLabels"
            :key="effectiveIds[index] ?? index"
            class="text-sm"
          >
            {{ label }}
          </li>
        </ul>
      </div>
      <UAlert
        v-if="errorMessage"
        color="error"
        variant="soft"
        :title="errorMessage"
        class="mb-4"
      />
      <slot />
    </template>
    <template #footer>
      <div class="flex justify-end gap-2">
        <UButton
          :label="text('取消', 'Cancel')"
          color="neutral"
          variant="subtle"
          :disabled="submitting"
          @click="emit('close', false)"
        />
        <UButton
          :label="text(`删除 ${effectiveIds.length} 条数据`, `Delete ${effectiveIds.length} records`)"
          color="error"
          variant="solid"
          icon="i-lucide-trash"
          :loading="submitting"
          @click="onSubmit"
        />
      </div>
    </template>
  </UModal>
</template>
