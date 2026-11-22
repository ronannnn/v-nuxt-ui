<script setup lang="ts">
import { useTemplateRef, defineAsyncComponent } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

defineProps<{
  disabled?: boolean
}>()

const SqlEditor = defineAsyncComponent(() => import('#v-code-editor'))
const { text } = useLibraryLocale()

const modelValue = defineModel<string | null | undefined>('modelValue', { required: true })

const editorRef = useTemplateRef('editor')
const formatSQL = () => {
  editorRef.value?.formatSQL()
}
</script>

<template>
  <div class="flex flex-col divide-y divide-accented">
    <div class="rounded-t-md border border-b-0 border-accented p-3">
      <UButton
        icon="i-lucide-wand-sparkles"
        :label="text('美化', 'Format')"
        size="xs"
        variant="subtle"
        :disabled="disabled"
        @click="formatSQL"
      />
    </div>
    <SqlEditor
      ref="editor"
      v-model="modelValue"
      :disabled="disabled"
      class="rounded-b-md border border-t-0 border-accented p-3"
    />
  </div>
</template>
