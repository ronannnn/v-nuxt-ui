<script setup lang="ts">
import { h } from 'vue'
import type { DropdownMenuItem, TableColumn } from '@nuxt/ui'
import TableCellBadge from '#v/components/table/CellBadge.vue'
import TableCellText from '#v/components/table/CellText.vue'
import { InfraError } from '#v/infra/client'
import { createDirtyPatch } from '#v/infra/query'
import { TIME_ZONE } from '#v/constants/time'
import type { ResourcePermission } from '#v/infra/contracts'
import type { ResourceCardView, VFormFieldProps } from '#v/types'
import { adminResources, type DemoRow } from '../../../shared/resources'

const config = adminResources.orders!
const { text, number, locale } = useLibraryLocale()
const workspace = useWorkspace()
const source = workspace.resource('orders')
const toast = useToast()

const table = useTemplateRef<{ refresh: () => Promise<void> }>('table')
const form = useTemplateRef('form')
const settingsKey = computed(() => `showcase:orders:${workspace.identity.value}`)

const editorOpen = ref(false)
const detailOpen = ref(false)
const importModalOpen = ref(false)
const conflictOpen = ref(false)
const saving = ref(false)
const error = ref('')
const original = ref<DemoRow>()
const draft = ref<Record<string, any>>({})
const detail = ref<DemoRow>()
const detailLoading = ref(false)
const detailError = ref('')
const grants = ref<ResourcePermission>()

const filterChoices = computed(() =>
  Object.fromEntries(
    config.fields
      .filter(f => f.options)
      .map(f => [f.key, f.options!.map(o => ({ value: o.value, label: text(...o.label) }))])
  )
)

function statusColor(value: string) {
  if (value === 'active') return 'success'
  if (value === 'inactive') return 'neutral'
  return 'warning'
}

function valueLabel(key: string, value: unknown) {
  const opt = config.fields.find(f => f.key === key)?.options?.find(o => o.value === value)
  return opt ? text(...opt.label) : value == null || value === '' ? '—' : String(value)
}

const cardView = computed<ResourceCardView>(() => ({
  columns: 3,
  defaultLayout: 'auto',
  titleField: 'title',
  statusField: 'status',
  fields: ['customer', 'amount', 'region'],
  statusColor: ({ key, value }) => (key === 'status' ? statusColor(String(value)) : 'neutral')
}))

const columns = computed<TableColumn<DemoRow>[]>(() => [
  {
    accessorKey: 'id',
    header: 'ID',
    cell: ({ row }) => h(TableCellText, { text: `#${String(row.original.id).padStart(4, '0')}`, class: 'tabular-nums' })
  },
  {
    accessorKey: 'title',
    header: text('订单名称', 'Order title'),
    cell: ({ row }) => h(TableCellText, { text: String(row.original.title ?? '—'), class: 'font-medium text-highlighted' })
  },
  {
    accessorKey: 'customer',
    header: text('客户名称', 'Customer'),
    cell: ({ row }) => h(TableCellText, { text: String(row.original.customer ?? '—') })
  },
  {
    accessorKey: 'amount',
    header: text('订单金额', 'Amount'),
    cell: ({ row }) => h(TableCellText, {
      text: number(row.original.amount, { style: 'currency', currency: 'CNY', maximumFractionDigits: 0 }),
      class: 'font-medium tabular-nums'
    })
  },
  {
    accessorKey: 'quantity',
    header: text('数量', 'Qty'),
    cell: ({ row }) => h(TableCellText, { text: String(row.original.quantity ?? 0), class: 'tabular-nums' })
  },
  {
    accessorKey: 'region',
    header: text('区域', 'Region'),
    cell: ({ row }) => h(TableCellBadge, { color: 'neutral', variant: 'subtle' }, () => valueLabel('region', row.original.region))
  },
  {
    accessorKey: 'status',
    header: text('状态', 'Status'),
    cell: ({ row }) => h(TableCellBadge, { color: statusColor(String(row.original.status)), variant: 'outline' }, () => valueLabel('status', row.original.status))
  },
  {
    accessorKey: 'createdAt',
    header: text('创建时间', 'Created'),
    cell: ({ row }) => h(TableCellText, {
      text: new Date(row.original.createdAt).toLocaleDateString(locale.value, { timeZone: TIME_ZONE }),
      class: 'tabular-nums'
    })
  }
])

const fields = computed<VFormFieldProps[]>(() =>
  config.fields
    .filter(f => !f.readOnly && grants.value?.columns[f.key]?.[original.value ? 'edit' : 'create'] === true)
    .map(f => ({
      name: f.key,
      label: text(...f.label),
      type: f.type === 'number'
        ? 'input-number'
        : f.type === 'boolean'
          ? 'switch'
          : f.type === 'select'
            ? 'select'
            : f.type === 'textarea'
              ? 'textarea'
              : 'input',
      required: f.required,
      ...(f.options && { items: f.options.map(o => ({ value: o.value, label: text(...o.label) })) }),
      colSpan: f.type === 'textarea' ? '24' : '24 md:12'
    }) as VFormFieldProps)
)

const {
  open: historyOpen,
  row: historyRow,
  entries: historyEntries,
  loading: historyLoading,
  loadingMore: historyLoadingMore,
  hasMore: historyHasMore,
  total: historyTotal,
  error: historyError,
  pageSize: historyPageSize,
  openHistory,
  loadMoreHistory,
  onQueryChange: onHistoryQueryChange,
  refreshHistory
} = useWorkspaceRowHistory({
  resource: 'orders',
  pageSize: 5
})
const fieldLabels = computed<Record<string, string>>(() =>
  Object.fromEntries(config.fields.map(f => [f.key, text(...f.label)]))
)

function formatHistoryValue(field: string, value: unknown) {
  if (field === 'amount' && typeof value === 'number') {
    return number(value, { style: 'currency', currency: 'CNY', maximumFractionDigits: 0 })
  }
  return valueLabel(field, value)
}

function rowMenuItems(row: DemoRow): DropdownMenuItem[] {
  return [
    {
      label: text('模拟 409 冲突', 'Simulate 409 conflict'),
      icon: 'i-lucide-git-compare',
      onSelect: () => {
        historyRow.value = row
        conflictOpen.value = true
      }
    }
  ]
}

function edit(row?: DemoRow) {
  error.value = ''
  original.value = row ? JSON.parse(JSON.stringify(row)) : undefined
  draft.value = row
    ? JSON.parse(JSON.stringify(row))
    : Object.fromEntries(
        config.fields.filter(f => !f.readOnly).map(f => [
          f.key,
          f.type === 'number' ? 0 : f.type === 'boolean' ? false : (f.options?.[0]?.value ?? '')
        ])
      )
  editorOpen.value = true
}

async function save() {
  if (saving.value) return
  saving.value = true
  error.value = ''
  try {
    const editable = fields.value.flatMap(f => (f.name ? [f.name] : []))
    const patch = original.value
      ? createDirtyPatch(original.value, draft.value, editable)
      : Object.fromEntries(editable.filter(k => Object.hasOwn(draft.value, k)).map(k => [k, draft.value[k]]))
    if (original.value && !Object.keys(patch).length) {
      editorOpen.value = false
      return
    }
    if (original.value) await source.update({ ...patch, id: original.value.id, version: original.value.version })
    else await source.create(patch)
    editorOpen.value = false
    toast.add({ title: text('保存成功', 'Changes saved'), icon: 'i-lucide-circle-check', color: 'success' })
    await table.value?.refresh()
  } catch (cause) {
    error.value = (cause as Error).message
    if (cause instanceof InfraError) {
      form.value?.setErrors(cause.fields.map(f => ({ name: f.field, message: f.message })))
    }
  } finally {
    saving.value = false
  }
}

async function showDetail(row: DemoRow) {
  detailOpen.value = true
  detailLoading.value = true
  detailError.value = ''
  detail.value = undefined
  try {
    detail.value = await source.detail(row.id)
  } catch (cause) {
    detailError.value = (cause as Error).message
  } finally {
    detailLoading.value = false
  }
}

async function handleImport(rows: Record<string, any>[]) {
  toast.add({
    title: text(`CSV 校验通过，共 ${rows.length} 条示例记录`, `Validated ${rows.length} imported row(s)`),
    icon: 'i-lucide-circle-check',
    color: 'success'
  })
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden bg-default">
    <ProResourceTable
      ref="table"
      :key="settingsKey"
      :source="source"
      :fill="true"
      :columns="columns"
      :title="text('订单与交易台账（完整表格模板）', 'Orders & transactions showcase')"
      :settings-key="settingsKey"
      :search-fields="config.search"
      :card-view="cardView"
      :filter-choices="filterChoices"
      :row-menu-items="rowMenuItems"
      :expandable="true"
      :show-history="true"
      row-dblclick-action="detail"
      @create="edit()"
      @edit="edit"
      @detail="showDetail"
      @history="openHistory"
      @loaded="grants = $event"
    >
      <template #toolbar-start>
        <UButton
          size="xs"
          color="neutral"
          variant="outline"
          icon="i-lucide-upload"
          :label="text('CSV 导入', 'Import CSV')"
          @click="importModalOpen = true"
        />
        <UButton
          size="xs"
          color="warning"
          variant="soft"
          icon="i-lucide-git-compare"
          :label="text('409 冲突', '409 Diff')"
          @click="conflictOpen = true"
        />
      </template>

      <template #card-field="{ field, value }">
        <span v-if="field.key === 'amount' && typeof value === 'number'" class="font-medium tabular-nums">
          {{ number(value, { style: 'currency', currency: 'CNY', maximumFractionDigits: 0 }) }}
        </span>
        <span v-else>{{ valueLabel(field.key, value) }}</span>
      </template>

      <template #expanded="{ row }">
        <DashboardResourceExpansion
          :row="row.original"
          :config="config"
          :value-label="valueLabel"
          :show-history-button="true"
          @history="openHistory"
        />
      </template>
    </ProResourceTable>

    <UModal
      v-model:open="editorOpen"
      :title="`${original ? text('编辑订单', 'Edit order') : text('新建订单', 'Create order')}`"
      :description="text('支持脏字段增量提交与服务端并发版本校验。', 'Supports dirty-patch submission and optimistic locking.')"
      :dismissible="false"
      :ui="{ content: 'sm:max-w-2xl' }"
    >
      <template #body>
        <UAlert
          v-if="error"
          color="error"
          variant="soft"
          :title="error"
          class="mb-4"
        />
        <ProForm
          ref="form"
          v-model="draft"
          :fields="fields"
          :form-props="{ id: 'showcase-table-editor' }"
          @submit="save"
        />
      </template>
      <template #footer>
        <UButton
          color="neutral"
          variant="outline"
          :disabled="saving"
          :label="text('取消', 'Cancel')"
          @click="editorOpen = false"
        />
        <UButton
          type="submit"
          form="showcase-table-editor"
          :loading="saving"
          :label="text('保存', 'Save changes')"
        />
      </template>
    </UModal>

    <ProDetailDrawer
      v-model:open="detailOpen"
      :title="text('订单详情', 'Order details')"
      :data="detail"
      :loading="detailLoading"
      :error="detailError"
      :items="[
        { key: 'id', label: 'ID' },
        ...config.fields.map(field => ({
          key: field.key,
          label: text(...field.label),
          format: (val: unknown) => valueLabel(field.key, val)
        })),
        { key: 'version', label: text('版本', 'Version') }
      ]"
    >
      <template v-if="detail" #footer>
        <div class="flex w-full justify-end">
          <UButton
            size="sm"
            color="neutral"
            variant="outline"
            icon="i-lucide-history"
            :label="text('查看变更历史', 'Change history')"
            @click="() => { if (detail) { detailOpen = false; void openHistory(detail) } }"
          />
        </div>
      </template>
    </ProDetailDrawer>

    <ProRowHistoryDrawer
      v-model:open="historyOpen"
      server-side
      :page-size="historyPageSize"
      :record-label="historyRow ? `#${String(historyRow.id).padStart(4, '0')} · ${historyRow.title}` : undefined"
      :entries="historyEntries"
      :loading="historyLoading"
      :loading-more="historyLoadingMore"
      :has-more="historyHasMore"
      :total="historyTotal"
      :error="historyError"
      :field-labels="fieldLabels"
      :format-value="formatHistoryValue"
      @load-more="loadMoreHistory"
      @query-change="onHistoryQueryChange"
      @refresh="refreshHistory"
    />

    <ProImportModal
      v-model:open="importModalOpen"
      :columns="[
        { key: 'title', label: text('订单名称', 'Order title'), required: true },
        { key: 'customer', label: text('客户', 'Customer'), required: true },
        { key: 'amount', label: text('金额', 'Amount') }
      ]"
      :on-import="handleImport"
    />

    <ProVersionConflictDialog
      v-model:open="conflictOpen"
      :local-draft="{ version: 1, title: historyRow?.title ?? '企业协作平台 · 001', status: 'active', amount: 16800 }"
      :remote-row="{ version: 2, title: historyRow?.title ?? '企业协作平台 · 001', status: 'inactive', amount: 15000 }"
      :field-labels="{ title: text('订单名称', 'Title'), status: text('状态', 'Status'), amount: text('金额', 'Amount') }"
      @use-remote="() => { conflictOpen = false; toast.add({ title: text('已采纳服务端最新版本', 'Accepted remote version'), color: 'neutral' }) }"
      @overwrite-remote="() => { conflictOpen = false; toast.add({ title: text('已覆盖提交本地草稿', 'Overwrote with local draft'), color: 'warning' }) }"
    />
  </div>
</template>
