<script setup lang="ts">
import { computed, ref } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { useTableAppearance } from '#v/composables/table/useTableAppearance'

const props = defineProps<{ names: string[] }>()
const emit = defineEmits<{ save: [name: string], cancel: [] }>()
const { text } = useLibraryLocale()
const appearance = useTableAppearance()
const name = ref('')
const trimmedName = computed(() => name.value.trim())
const replacesGroup = computed(() => props.names.includes(trimmedName.value))

function save() {
  if (trimmedName.value) emit('save', trimmedName.value)
}
</script>

<template>
  <form class="min-w-0 space-y-4 rounded-lg border border-default bg-muted/50 p-4" @submit.prevent="save">
    <UFormField
      :label="text('查询名称', 'Query name')"
      :size="appearance.size"
      :hint="replacesGroup ? text('将更新同名查询', 'Updates the query with this name') : undefined"
      :help="text('保存在当前浏览器。', 'Saved in this browser.')"
    >
      <UInput
        v-model="name"
        autofocus
        :size="appearance.size"
        class="w-full"
        :placeholder="text('例如：研发中心的正常用户', 'e.g. Active engineering members')"
      />
    </UFormField>
    <div class="flex justify-end gap-2">
      <UButton
        :size="appearance.size"
        color="neutral"
        variant="ghost"
        :label="text('取消', 'Cancel')"
        @click="emit('cancel')"
      />
      <UButton
        :size="appearance.size"
        type="submit"
        :disabled="!trimmedName"
        :label="replacesGroup ? text('更新', 'Update') : text('保存', 'Save')"
      />
    </div>
  </form>
</template>
