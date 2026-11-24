<script setup lang="ts">
import { computed, ref } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

const props = defineProps<{ names: string[], duplicateName?: string, view?: boolean }>()
const emit = defineEmits<{ save: [name: string], cancel: [] }>()
const { text } = useLibraryLocale()
const name = ref('')
const trimmedName = computed(() => name.value.trim())
const hasDuplicateContent = computed(() => Boolean(props.duplicateName))
const replacesGroup = computed(() => !hasDuplicateContent.value && props.names.includes(trimmedName.value))

function save() {
  if (trimmedName.value && !hasDuplicateContent.value) emit('save', trimmedName.value)
}
</script>

<template>
  <form
    data-save-query-popover
    class="space-y-2.5"
    :class="view ? 'w-full' : 'w-72 max-w-[calc(100vw-24px)] p-3'"
    @submit.prevent="save"
  >
    <div v-if="!view || replacesGroup" class="flex items-center justify-between gap-2">
      <span v-if="!view" class="text-xs font-medium text-highlighted">
        {{ text('保存查询条件', 'Save query') }}
      </span>
      <span v-if="duplicateName" class="max-w-44 truncate text-[11px] font-medium text-warning">
        {{ text(`已存在「${duplicateName}」`, `Same as "${duplicateName}"`) }}
      </span>
      <span v-else-if="replacesGroup" class="text-[11px] font-medium text-warning">
        {{ view ? text('将覆盖同名视图', 'Overwrites existing view') : text('将覆盖同名查询', 'Overwrites existing query') }}
      </span>
    </div>
    <UInput
      v-model="name"
      autofocus
      size="sm"
      class="w-full"
      :aria-label="view ? text('视图名称', 'View name') : text('查询名称', 'Query name')"
      :placeholder="view ? text('输入视图名称', 'Enter a view name') : text('输入查询名称', 'Enter a query name')"
    />
    <slot />
    <div class="flex items-center justify-between gap-2">
      <span class="text-[11px] text-muted">
        {{ text('保存在当前浏览器', 'Saved in browser') }}
      </span>
      <div class="flex shrink-0 items-center gap-1.5">
        <UButton
          size="xs"
          color="neutral"
          variant="ghost"
          :label="text('取消', 'Cancel')"
          @click="emit('cancel')"
        />
        <UButton
          size="xs"
          color="neutral"
          variant="solid"
          type="submit"
          :disabled="!trimmedName || hasDuplicateContent"
          :label="replacesGroup ? text('更新', 'Update') : text('保存', 'Save')"
        />
      </div>
    </div>
  </form>
</template>
