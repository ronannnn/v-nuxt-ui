<script setup lang="ts" generic="T extends Record<string, any>">
import { computed, ref, shallowRef } from 'vue'
import type { TableColumn } from '@nuxt/ui'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { parseCsvRows } from '#v/utils/csv'

export interface ImportColumnDef {
  key: string
  label: string
  required?: boolean
  transform?: (raw: string) => unknown
}

const props = defineProps<{
  title?: string
  description?: string
  columns: ImportColumnDef[]
  onImport: (rows: T[]) => Promise<void>
}>()

const open = defineModel<boolean>('open', { required: true })
const { text } = useLibraryLocale()

const rawText = ref('')
const parsedRows = shallowRef<T[]>([])
const parseError = ref('')
const importing = ref(false)

function parseCsvText(csv: string): { rows: T[], error: string } {
  const matrix = parseCsvRows(csv)
  if (matrix.length < 2) {
    return {
      rows: [],
      error: text('未解析到有效数据行，请检查 CSV 表头与内容。', 'No valid rows found. Check the CSV headers and rows.')
    }
  }
  const headers = matrix[0]!
  const colIndex = new Map<string, number>()
  for (const col of props.columns) {
    const idx = headers.findIndex(h => h === col.key || h === col.label)
    if (col.required && idx < 0) {
      return {
        rows: [],
        error: text(`缺少必填列：${col.label}`, `Missing required column: ${col.label}`)
      }
    }
    colIndex.set(col.key, idx)
  }

  const rows: T[] = []
  for (let r = 1; r < matrix.length; r++) {
    const cells = matrix[r]!
    const record: Record<string, unknown> = {}
    for (const col of props.columns) {
      const idx = colIndex.get(col.key) ?? -1
      const raw = idx >= 0 ? (cells[idx] ?? '') : ''
      if (col.required && raw === '') {
        return {
          rows: [],
          error: text(`第 ${r} 行缺少必填字段「${col.label}」`, `Row ${r} is missing required field "${col.label}"`)
        }
      }
      record[col.key] = col.transform ? col.transform(raw) : raw
    }
    rows.push(record as T)
  }
  return { rows, error: '' }
}

async function onFileSelected(files: File | File[] | null | undefined) {
  parseError.value = ''
  const file = Array.isArray(files) ? files[0] : files
  if (!file) {
    parsedRows.value = []
    return
  }
  try {
    rawText.value = await file.text()
    const result = parseCsvText(rawText.value)
    parsedRows.value = result.rows
    parseError.value = result.error
  } catch (e) {
    parsedRows.value = []
    parseError.value = (e as Error).message
  }
}

const previewColumns = computed<TableColumn<T>[]>(() =>
  props.columns.map(col => ({
    accessorKey: col.key,
    header: col.label
  }))
)

async function submitImport() {
  if (!parsedRows.value.length || importing.value) return
  importing.value = true
  parseError.value = ''
  try {
    await props.onImport(parsedRows.value)
    parsedRows.value = []
    rawText.value = ''
    open.value = false
  } catch (e) {
    parseError.value = (e as Error).message
  } finally {
    importing.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="title ?? text('批量导入数据', 'Batch import')"
    :description="description ?? text('上传 CSV 文件并预览解析结果后批量提交。', 'Upload a CSV file, preview the parsed rows, and import in bulk.')"
    :ui="{ content: 'sm:max-w-2xl' }"
  >
    <template #body>
      <div class="space-y-4">
        <UFileUpload
          accept=".csv,text/csv"
          :label="text('拖拽或点击选择 CSV 文件', 'Drop or click to select a CSV file')"
          :description="`${text('支持字段', 'Supported fields')}: ${columns.map(c => c.label).join(', ')}`"
          @update:model-value="onFileSelected"
        />
        <UAlert
          v-if="parseError"
          color="error"
          variant="soft"
          :title="parseError"
        />
        <div v-if="parsedRows.length" class="space-y-2">
          <div class="flex items-center justify-between text-xs text-muted">
            <span>{{ text(`已解析 ${parsedRows.length} 条记录（预览前 10 条）`, `Parsed ${parsedRows.length} rows (showing first 10)`) }}</span>
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              :label="text('清空', 'Clear')"
              @click="parsedRows = []"
            />
          </div>
          <div class="max-h-60 overflow-auto rounded-lg border border-default">
            <UTable
              :data="parsedRows.slice(0, 10)"
              :columns="previewColumns"
            />
          </div>
        </div>
      </div>
    </template>
    <template #footer>
      <UButton
        color="neutral"
        variant="outline"
        :disabled="importing"
        :label="text('取消', 'Cancel')"
        @click="open = false"
      />
      <UButton
        color="primary"
        :loading="importing"
        :disabled="!parsedRows.length"
        icon="i-lucide-upload"
        :label="text(`导入 ${parsedRows.length} 条记录`, `Import ${parsedRows.length} rows`)"
        @click="submitImport"
      />
    </template>
  </UModal>
</template>
