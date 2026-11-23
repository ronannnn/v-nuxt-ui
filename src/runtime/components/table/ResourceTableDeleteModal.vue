<script setup lang="ts">
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

defineProps<{
  count: number
  busy: boolean
  error?: string
}>()

const emit = defineEmits<{
  confirm: []
}>()

const open = defineModel<boolean>('open', { required: true })
const { text } = useLibraryLocale()
</script>

<template>
  <UModal
    v-model:open="open"
    :title="text('确认删除', 'Confirm deletion')"
    :description="
      text(
        '删除后无法恢复，请确认所选记录。',
        'This action cannot be undone. Review the selected records.'
      )
    "
  >
    <template #body>
      <p>
        {{ text("将删除", "Delete") }} {{ count }}
        {{ text("条记录。", "records.") }}
      </p>
      <UAlert
        v-if="error"
        color="error"
        :title="error"
        class="mt-4"
      />
    </template>
    <template #footer>
      <UButton
        color="neutral"
        variant="outline"
        :label="text('取消', 'Cancel')"
        @click="open = false"
      />
      <UButton
        color="error"
        :loading="busy"
        :label="text('确认删除', 'Delete records')"
        @click="emit('confirm')"
      />
    </template>
  </UModal>
</template>
