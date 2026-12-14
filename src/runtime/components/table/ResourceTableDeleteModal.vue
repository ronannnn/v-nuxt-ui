<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import ScrollArea from '#v/components/common/ScrollArea.vue'

const props = defineProps<{
  records: { id: number, label?: string }[]
  busy: boolean
  error?: string
}>()

const emit = defineEmits<{
  confirm: []
}>()

const open = defineModel<boolean>('open', { required: true })
const { text, number } = useLibraryLocale()
const previewLimit = 5
const listId = useId()
const showAll = ref(false)
const count = computed(() => props.records.length)
const remaining = computed(() => Math.max(count.value - previewLimit, 0))
const visibleRecords = computed(() => showAll.value ? props.records : props.records.slice(0, previewLimit))
const listSummary = computed(() => showAll.value
  ? text(`共 ${number(count.value)} 条`, `${number(count.value)} total`)
  : text(`另有 ${number(remaining.value)} 条`, `${number(remaining.value)} more`))
const title = computed(() => count.value === 1
  ? text('删除记录', 'Delete record')
  : text(`删除 ${number(count.value)} 条记录`, `Delete ${number(count.value)} records`))

watch(open, (value) => {
  if (value) showAll.value = false
})
</script>

<template>
  <UModal
    v-model:open="open"
    :title="title"
    :description="text('删除后无法恢复。', 'This action cannot be undone.')"
    :dismissible="!busy"
    :close="!busy"
    :ui="{ overlay: 'bg-elevated/50', footer: 'justify-end' }"
  >
    <template #body>
      <div v-if="count" class="overflow-hidden rounded-lg border border-default bg-muted/40">
        <ScrollArea viewport-class="max-h-56 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary/50">
          <ul
            :id="listId"
            :aria-label="text('待删除记录', 'Records to delete')"
            class="divide-y divide-default"
          >
            <li v-for="record in visibleRecords" :key="record.id" class="flex min-h-9 items-baseline justify-between gap-3 px-3 py-2 text-sm">
              <span class="min-w-0 wrap-anywhere font-medium text-highlighted">{{ record.label || `ID ${record.id}` }}</span>
              <span v-if="record.label" class="shrink-0 text-xs text-muted tabular-nums">ID {{ record.id }}</span>
            </li>
          </ul>
        </ScrollArea>
        <div v-if="remaining" class="flex min-h-9 items-center justify-between gap-2 border-t border-default px-3 text-xs text-muted">
          <span>{{ listSummary }}</span>
          <UButton
            size="xs"
            variant="link"
            :label="showAll ? text('收起列表', 'Collapse list') : text('查看全部', 'Show all')"
            :aria-controls="listId"
            :aria-expanded="showAll"
            @click="showAll = !showAll"
          />
        </div>
      </div>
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
        :disabled="busy"
        :label="text('取消', 'Cancel')"
        @click="open = false"
      />
      <UButton
        color="error"
        :loading="busy"
        :disabled="!count"
        :label="text('确认删除', 'Delete records')"
        @click="emit('confirm')"
      />
    </template>
  </UModal>
</template>
