<script setup lang="ts" generic="T extends Record<string, any>">
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import DescriptionList, { type DescriptionItem } from '#v/components/data/DescriptionList.vue'

defineProps<{
  title?: string
  description?: string
  data?: T | null
  items: DescriptionItem<T>[]
  columns?: 1 | 2
  loading?: boolean
  error?: string
}>()

const open = defineModel<boolean>('open', { required: true })
const { text } = useLibraryLocale()
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="title ?? text('记录详情', 'Record details')"
    :description="description"
    :ui="{ content: 'w-full max-w-lg' }"
  >
    <template #body>
      <UAlert
        v-if="error"
        color="error"
        variant="soft"
        :title="error"
      />
      <DescriptionList
        v-else
        :data="data"
        :items="items"
        :columns="columns"
        :loading="loading"
      >
        <template v-for="(_, slotName) in $slots" :key="slotName" #[slotName]="slotProps">
          <slot :name="slotName" v-bind="slotProps || {}" />
        </template>
      </DescriptionList>
    </template>
    <template v-if="$slots.footer" #footer>
      <slot name="footer" />
    </template>
  </USlideover>
</template>
