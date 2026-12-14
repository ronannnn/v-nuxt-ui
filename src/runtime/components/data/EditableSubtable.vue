<script setup lang="ts">
import { computed } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import ScrollArea from '#v/components/common/ScrollArea.vue'

export interface EditableSubtableOption {
  label: string
  value: string | number
}

export interface EditableSubtableColumn {
  key: string
  label: string
  type?: 'text' | 'number' | 'select' | 'readonly'
  width?: string
  align?: 'left' | 'right' | 'center'
  placeholder?: string
  required?: boolean
  min?: number
  max?: number
  step?: number
  options?: EditableSubtableOption[]
  sum?: boolean
  format?: (value: unknown, row: Record<string, any>, index: number) => string
}

const props = withDefaults(defineProps<{
  columns: EditableSubtableColumn[]
  title?: string
  addLabel?: string
  createRow?: () => Record<string, any>
  minRows?: number
  readonly?: boolean
  showSummary?: boolean
  emptyText?: string
  reorderable?: boolean
}>(), {
  title: undefined,
  addLabel: undefined,
  createRow: undefined,
  minRows: 0,
  readonly: false,
  showSummary: true,
  emptyText: undefined,
  reorderable: true
})

const rows = defineModel<Record<string, any>[]>({ required: true })
const { text, number } = useLibraryLocale()

const hasSummaryRow = computed(() => props.showSummary && props.columns.some(col => col.sum))

const columnSums = computed<Record<string, number>>(() => {
  const result: Record<string, number> = {}
  for (const col of props.columns) {
    if (!col.sum) continue
    result[col.key] = rows.value.reduce((acc, row) => {
      const val = Number(row[col.key])
      return acc + (Number.isFinite(val) ? val : 0)
    }, 0)
  }
  return result
})

function makeEmptyRow(): Record<string, any> {
  if (props.createRow) return props.createRow()
  const blank: Record<string, any> = {}
  for (const col of props.columns) {
    blank[col.key] = col.type === 'number' ? 0 : ''
  }
  return blank
}

function addRow() {
  if (props.readonly) return
  rows.value = [...rows.value, makeEmptyRow()]
}

function removeRow(index: number) {
  if (props.readonly || rows.value.length <= props.minRows) return
  rows.value = rows.value.filter((_, i) => i !== index)
}

function moveRow(index: number, delta: -1 | 1) {
  if (props.readonly) return
  const target = index + delta
  if (target < 0 || target >= rows.value.length) return
  const next = [...rows.value]
  const current = next[index]!
  next[index] = next[target]!
  next[target] = current
  rows.value = next
}

function updateCell(rowIndex: number, key: string, value: unknown, type?: EditableSubtableColumn['type']) {
  const next = [...rows.value]
  const row = { ...(next[rowIndex] ?? {}) }
  if (type === 'number') {
    row[key] = value === '' || value === null || value === undefined ? '' : Number(value)
  } else {
    row[key] = value
  }
  next[rowIndex] = row
  rows.value = next
}

function onCellEnter(rowIndex: number) {
  if (!props.readonly && rowIndex === rows.value.length - 1) {
    addRow()
  }
}

function isMissingRequired(col: EditableSubtableColumn, val: unknown): boolean {
  if (!col.required) return false
  return val === undefined || val === null || val === ''
}

function alignClass(align?: EditableSubtableColumn['align']) {
  if (align === 'right') return 'text-right'
  if (align === 'center') return 'text-center'
  return 'text-left'
}
</script>

<template>
  <div class="overflow-hidden rounded-xl border border-default bg-default">
    <div
      v-if="title || !readonly || $slots.actions"
      class="flex flex-wrap items-center justify-between gap-2 border-b border-default bg-muted/25 px-3.5 py-2"
    >
      <div class="flex items-center gap-2">
        <span
          v-if="title"
          class="text-xs font-semibold text-highlighted"
        >
          {{ title }}
        </span>
        <UBadge
          :label="text(`${rows.length} 行`, `${rows.length} rows`)"
          color="neutral"
          variant="subtle"
          size="xs"
          class="tabular-nums"
        />
      </div>
      <div class="flex items-center gap-1.5">
        <slot name="actions" />
        <UButton
          v-if="!readonly"
          size="xs"
          color="primary"
          variant="soft"
          icon="i-lucide-plus"
          :label="addLabel ?? text('添加明细行', 'Add row')"
          @click="addRow"
        />
      </div>
    </div>

    <ScrollArea :enable-horizontal="true">
      <table class="w-full border-collapse text-xs">
        <thead>
          <tr class="border-b border-default bg-muted/35 text-[11px] font-medium text-muted">
            <th class="w-10 px-2.5 py-2 text-center whitespace-nowrap">
              #
            </th>
            <th
              v-for="col in columns"
              :key="col.key"
              class="px-2 py-2 whitespace-nowrap"
              :class="alignClass(col.align)"
              :style="col.width ? { width: col.width, minWidth: col.width } : undefined"
            >
              <span>{{ col.label }}</span>
              <span v-if="col.required" class="ms-0.5 text-error">*</span>
            </th>
            <th
              v-if="!readonly"
              class="w-20 px-2 py-2 text-center whitespace-nowrap"
            >
              {{ text('操作', 'Actions') }}
            </th>
          </tr>
        </thead>

        <tbody class="divide-y divide-default/80">
          <tr v-if="!rows.length">
            <td
              :colspan="columns.length + (readonly ? 1 : 2)"
              class="px-4 py-8 text-center text-xs text-muted"
            >
              {{ emptyText ?? text('暂无明细行，点击右上角「添加明细行」开始录入。', 'No rows yet. Click Add row to get started.') }}
            </td>
          </tr>

          <tr
            v-for="(row, rowIndex) in rows"
            v-else
            :key="rowIndex"
            class="transition-colors hover:bg-muted/20"
          >
            <td class="px-2.5 py-1.5 text-center font-mono text-[11px] tabular-nums text-dimmed">
              {{ rowIndex + 1 }}
            </td>

            <td
              v-for="col in columns"
              :key="col.key"
              class="px-1.5 py-1.5"
              :class="alignClass(col.align)"
            >
              <slot
                :name="`cell-${col.key}`"
                :row="row"
                :index="rowIndex"
                :value="row[col.key]"
                :update="(val: unknown) => updateCell(rowIndex, col.key, val, col.type)"
              >
                <div
                  v-if="readonly || col.type === 'readonly'"
                  class="px-1.5 py-1 text-default"
                  :class="col.type === 'number' || col.align === 'right' ? 'font-mono tabular-nums' : ''"
                >
                  {{ col.format ? col.format(row[col.key], row, rowIndex) : (row[col.key] ?? '—') }}
                </div>

                <USelect
                  v-else-if="col.type === 'select'"
                  :model-value="row[col.key]"
                  :items="col.options ?? []"
                  :placeholder="col.placeholder ?? text('请选择', 'Select')"
                  size="xs"
                  class="w-full"
                  :ui="isMissingRequired(col, row[col.key]) ? { base: 'ring-error/60' } : undefined"
                  @update:model-value="val => updateCell(rowIndex, col.key, val, col.type)"
                />

                <UInput
                  v-else-if="col.type === 'number'"
                  :model-value="row[col.key]"
                  type="number"
                  size="xs"
                  :min="col.min"
                  :max="col.max"
                  :step="col.step ?? 'any'"
                  :placeholder="col.placeholder"
                  class="w-full min-w-16"
                  :ui="{
                    base: [
                      'font-mono tabular-nums',
                      col.align === 'right' ? 'text-right' : '',
                      isMissingRequired(col, row[col.key]) ? 'ring-error/60' : ''
                    ].join(' ')
                  }"
                  @update:model-value="val => updateCell(rowIndex, col.key, val, 'number')"
                  @keydown.enter.prevent="onCellEnter(rowIndex)"
                />

                <UInput
                  v-else
                  :model-value="row[col.key] ?? ''"
                  size="xs"
                  :placeholder="col.placeholder"
                  class="w-full"
                  :ui="isMissingRequired(col, row[col.key]) ? { base: 'ring-error/60' } : undefined"
                  @update:model-value="val => updateCell(rowIndex, col.key, val, 'text')"
                  @keydown.enter.prevent="onCellEnter(rowIndex)"
                />
              </slot>
            </td>

            <td v-if="!readonly" class="px-1.5 py-1.5 text-center">
              <div class="inline-flex items-center gap-0.5">
                <UButton
                  v-if="reorderable"
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  square
                  icon="i-lucide-chevron-up"
                  :disabled="rowIndex === 0"
                  :aria-label="text('上移一行', 'Move up')"
                  @click="moveRow(rowIndex, -1)"
                />
                <UButton
                  v-if="reorderable"
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  square
                  icon="i-lucide-chevron-down"
                  :disabled="rowIndex === rows.length - 1"
                  :aria-label="text('下移一行', 'Move down')"
                  @click="moveRow(rowIndex, 1)"
                />
                <UButton
                  size="xs"
                  color="error"
                  variant="ghost"
                  square
                  icon="i-lucide-trash-2"
                  :disabled="rows.length <= minRows"
                  :aria-label="text('删除此行', 'Remove row')"
                  @click="removeRow(rowIndex)"
                />
              </div>
            </td>
          </tr>
        </tbody>

        <tfoot v-if="hasSummaryRow && rows.length">
          <tr class="border-t border-default bg-muted/25 font-semibold text-highlighted">
            <td class="px-2.5 py-2 text-center text-[11px] whitespace-nowrap text-muted">
              {{ text('合计', 'Sum') }}
            </td>
            <td
              v-for="col in columns"
              :key="`sum-${col.key}`"
              class="px-2 py-2 font-mono tabular-nums"
              :class="alignClass(col.align)"
            >
              <template v-if="col.sum">
                {{ number(columnSums[col.key] ?? 0, { maximumFractionDigits: 2 }) }}
              </template>
            </td>
            <td v-if="!readonly" />
          </tr>
        </tfoot>
      </table>
    </ScrollArea>

    <div
      v-if="!readonly && rows.length"
      class="border-t border-default/70 bg-muted/10 px-3.5 py-1.5 text-[11px] text-dimmed"
    >
      {{ text('提示：在最后一行按 Enter 可快速新增一行。', 'Tip: press Enter on the last row to append a new row.') }}
    </div>
  </div>
</template>
