<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import ScrollArea from '#v/components/common/ScrollArea.vue'

export interface ExportColumnOption {
  key: string
  label: string
  defaultSelected?: boolean
}

export type ExportFormat = 'csv' | 'ndjson' | 'json'

const props = withDefaults(defineProps<{
  columns: ExportColumnOption[]
  totalCount?: number
  selectedCount?: number
  formats?: ExportFormat[]
  exporting?: boolean
  progress?: number
  title?: string
}>(), {
  totalCount: undefined,
  selectedCount: 0,
  formats: () => ['csv', 'ndjson', 'json'],
  exporting: false,
  progress: 0,
  title: undefined
})

const emit = defineEmits<{
  export: [payload: { format: ExportFormat, scope: 'all' | 'selected', columns: string[] }]
}>()

const open = defineModel<boolean>('open', { default: false })
const { text, number } = useLibraryLocale()

const format = ref<ExportFormat>(props.formats[0] ?? 'csv')
const scope = ref<'all' | 'selected'>(props.selectedCount > 0 ? 'selected' : 'all')
const chosenKeys = ref<string[]>([])

watch(open, (isOpen) => {
  if (isOpen) {
    format.value = props.formats[0] ?? 'csv'
    scope.value = props.selectedCount > 0 ? 'selected' : 'all'
    chosenKeys.value = props.columns
      .filter(col => col.defaultSelected !== false)
      .map(col => col.key)
  }
})

const allSelected = computed(() =>
  props.columns.length > 0 && chosenKeys.value.length === props.columns.length
)

function toggleColumn(key: string) {
  if (chosenKeys.value.includes(key)) {
    chosenKeys.value = chosenKeys.value.filter(k => k !== key)
  } else {
    chosenKeys.value = [...chosenKeys.value, key]
  }
}

function toggleAll() {
  chosenKeys.value = allSelected.value ? [] : props.columns.map(col => col.key)
}

function submitExport() {
  if (!chosenKeys.value.length || props.exporting) return
  emit('export', {
    format: format.value,
    scope: scope.value,
    columns: chosenKeys.value
  })
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="title ?? text('导出数据', 'Export records')"
    :description="text('选择导出范围、文件格式与需要包含的字段列。', 'Choose export scope, file format, and included columns.')"
    :ui="{ content: 'sm:max-w-lg' }"
  >
    <template #body>
      <div class="space-y-4">
        <div class="space-y-1.5">
          <span class="text-xs font-medium text-highlighted">{{ text('导出范围', 'Scope') }}</span>
          <div class="grid grid-cols-2 gap-2">
            <button
              type="button"
              class="flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors"
              :class="scope === 'all' ? 'border-primary bg-primary/8 font-medium text-primary' : 'border-default text-default'"
              @click="scope = 'all'"
            >
              <span>{{ text('当前列表全部', 'All matching rows') }}</span>
              <span v-if="totalCount !== undefined" class="font-mono tabular-nums text-muted">{{ number(totalCount) }}</span>
            </button>
            <button
              type="button"
              :disabled="!selectedCount"
              class="flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors"
              :class="[
                !selectedCount ? 'cursor-not-allowed opacity-45' : 'cursor-pointer',
                scope === 'selected' ? 'border-primary bg-primary/8 font-medium text-primary' : 'border-default text-default'
              ]"
              @click="selectedCount && (scope = 'selected')"
            >
              <span>{{ text('仅已勾选记录', 'Selected rows only') }}</span>
              <span class="font-mono tabular-nums text-muted">{{ number(selectedCount) }}</span>
            </button>
          </div>
        </div>

        <div class="space-y-1.5">
          <span class="text-xs font-medium text-highlighted">{{ text('文件格式', 'File format') }}</span>
          <UTabs
            v-model="format"
            :items="formats.map(f => ({ label: f.toUpperCase(), value: f }))"
            :content="false"
            size="xs"
            color="neutral"
            :ui="{ list: 'bg-muted/70 p-0.5', trigger: 'font-mono text-xs' }"
          />
        </div>

        <div class="space-y-1.5">
          <div class="flex items-center justify-between">
            <span class="text-xs font-medium text-highlighted">
              {{ text(`导出字段（已选 ${chosenKeys.length}/${columns.length}）`, `Columns (${chosenKeys.length}/${columns.length})`) }}
            </span>
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              :label="allSelected ? text('取消全选', 'Clear all') : text('全选', 'Select all')"
              @click="toggleAll"
            />
          </div>
          <ScrollArea :enable-horizontal="false" class="max-h-52 rounded-lg border border-default p-2">
            <div class="grid grid-cols-2 gap-1.5">
              <button
                v-for="col in columns"
                :key="col.key"
                type="button"
                class="flex cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-muted/60"
                :class="chosenKeys.includes(col.key) ? 'font-medium text-highlighted' : 'text-muted'"
                @click="toggleColumn(col.key)"
              >
                <span class="truncate">{{ col.label }}</span>
                <UIcon
                  :name="chosenKeys.includes(col.key) ? 'i-lucide-square-check' : 'i-lucide-square'"
                  class="size-3.5 shrink-0"
                  :class="chosenKeys.includes(col.key) ? 'text-primary' : 'text-dimmed'"
                />
              </button>
            </div>
          </ScrollArea>
        </div>

        <div v-if="exporting" class="space-y-1.5">
          <div class="flex items-center justify-between text-xs text-muted">
            <span>{{ text('正在生成导出文件...', 'Preparing export file...') }}</span>
            <span class="font-mono tabular-nums">{{ progress }}%</span>
          </div>
          <UProgress :model-value="progress" size="sm" color="primary" />
        </div>
      </div>
    </template>

    <template #footer>
      <div class="flex w-full items-center justify-end gap-2">
        <UButton
          color="neutral"
          variant="outline"
          :disabled="exporting"
          :label="text('取消', 'Cancel')"
          @click="open = false"
        />
        <UButton
          color="primary"
          icon="i-lucide-download"
          :loading="exporting"
          :disabled="!chosenKeys.length"
          :label="text('开始导出', 'Export now')"
          @click="submitExport"
        />
      </div>
    </template>
  </UModal>
</template>
