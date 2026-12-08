<script setup lang="ts">
import { h } from 'vue'
import * as z from 'zod'
import type { TableColumn, DropdownMenuItem } from '@nuxt/ui'
import TableCellBadge from '#v/components/table/CellBadge.vue'
import TableCellText from '#v/components/table/CellText.vue'
import { InfraError } from '#v/infra/client'
import { createDirtyPatch } from '#v/infra/query'
import { TIME_ZONE } from '#v/constants/time'
import type { ResourcePermission } from '#v/infra/contracts'
import type { ResourceCardView, VFormFieldProps } from '#v/types'
import { adminResources, type DemoRow } from '../../../shared/resources'

const props = defineProps<{ resource: string, embedded?: boolean }>()
const config = computed(() => adminResources[props.resource]!)
const tree = computed(() => props.resource === 'departments')
const cardViews: Record<string, ResourceCardView> = {
  users: { columns: 3, titleField: 'nickname', fields: ['username', 'department', 'email'], fullWidthFields: ['email'] },
  orders: { columns: 3, defaultLayout: 'auto', titleField: 'title', statusField: 'status', fields: ['customer', 'amount', 'region'] },
  audit: { titleField: 'actor', statusField: 'result', fields: ['action', 'resource', 'createdAt'] }
}
const cardView = computed<ResourceCardView | undefined>(() => tree.value
  ? undefined
  : {
      ...cardViews[props.resource],
      statusColor: ({ key, value }) => statusFields.includes(key) ? statusColor(String(value)) : 'neutral'
    })
const { text, number, locale } = useLibraryLocale()
const filterChoices = computed(() => Object.fromEntries(config.value.fields.filter(field => field.options).map(field => [field.key, field.options!.map(option => ({ value: option.value, label: text(...option.label) }))])))
const workspace = useWorkspace()
const source = workspace.resource(props.resource)
const settingsKey = computed(() => `demo-admin:${workspace.identity.value}:${props.resource}`)
const canManageAccess = ref(false)
onMounted(async () => {
  if (!['users', 'roles', 'departments'].includes(props.resource)) return
  try {
    canManageAccess.value = (await workspace.resource('policies').permissions()).actions.edit === true
  } catch {
    canManageAccess.value = false
  }
})
function rowMenuItems(row: DemoRow): DropdownMenuItem[] {
  if (props.resource === 'roles' && canManageAccess.value) {
    return [{ label: text('角色成员与权限', 'Members & access'), icon: 'i-lucide-users', to: `/examples/manage/grants?role=${row.id}` }]
  }
  if (props.resource === 'departments' && canManageAccess.value) {
    return [{ label: text('部门共享角色', 'Department shared roles'), icon: 'i-lucide-building-2', to: `/examples/manage/grants?department=${row.id}` }]
  }
  if (props.resource !== 'users') return []
  const copyItems: DropdownMenuItem[] = [
    { label: text('用户 ID', 'User ID'), icon: 'i-lucide-hash', onSelect: () => copyUserValue(String(row.id)) }
  ]
  if (row.username) copyItems.push({ label: text('用户名', 'Username'), icon: 'i-lucide-user', onSelect: () => copyUserValue(row.username) })
  if (row.email) copyItems.push({ label: text('邮箱', 'Email'), icon: 'i-lucide-mail', onSelect: () => copyUserValue(row.email) })
  return [
    { type: 'label', label: text('用户工具', 'User tools') },
    ...(canManageAccess.value ? [{ label: text('角色与权限', 'Roles & access'), icon: 'i-lucide-shield-check', to: `/examples/manage/grants?user=${row.id}` }] : []),
    { label: text('复制信息', 'Copy information'), icon: 'i-lucide-copy', children: copyItems }
  ]
}
async function copyUserValue(value: string) {
  try {
    await navigator.clipboard.writeText(value)
    toast.add({ title: text('已复制', 'Copied'), color: 'success', icon: 'i-lucide-check' })
  } catch {
    toast.add({ title: text('无法复制到剪贴板', 'Could not copy to clipboard'), color: 'error' })
  }
}
const table = useTemplateRef<{ refresh: () => Promise<void> }>('table')
const form = useTemplateRef('form')
const editorOpen = ref(false)
const detailOpen = ref(false)
const saving = ref(false)
const error = ref('')
const original = ref<DemoRow>()
const draft = ref<Record<string, any>>({})
const detail = ref<DemoRow>()
const detailLoading = ref(false)
const detailError = ref('')
const grants = ref<ResourcePermission>()
const toast = useToast()
const fields = computed<VFormFieldProps[]>(() =>
  config.value.fields
    .filter(
      f =>
        !f.readOnly
        && grants.value?.columns[f.key]?.[original.value ? 'edit' : 'create']
        === true
    )
    .map(
      f =>
        ({
          name: f.key,
          label: text(...f.label),
          type:
            f.type === 'number'
              ? 'input-number'
              : f.type === 'boolean'
                ? 'switch'
                : f.type === 'select'
                  ? 'select'
                  : f.type === 'textarea'
                    ? 'textarea'
                    : 'input',
          required: f.required,
          ...(f.options && {
            items: f.options.map(o => ({
              value: o.value,
              label: text(...o.label)
            }))
          }),
          ...(f.type === 'email' && {
            zodType: z.email(text('请输入有效邮箱', 'Enter a valid email'))
          }),
          colSpan: f.type === 'textarea' ? '24' : '24 md:12'
        }) as VFormFieldProps
    )
)
function valueLabel(key: string, value: unknown) {
  const option = config.value.fields
    .find(f => f.key === key)
    ?.options?.find(o => o.value === value)
  return option
    ? text(...option.label)
    : value == null || value === ''
      ? '—'
      : String(value)
}
function deleteRecordLabel(row: DemoRow) {
  const field = config.value.search[0]
  if (!field || !grants.value?.columns[field]?.view) return
  const value = row[field]
  if (value != null && value !== '') return valueLabel(field, value)
}
function textCell(value: string, className?: string) {
  return h(TableCellText, { text: value, class: className })
}
const statusFields = ['status', 'effect', 'result']
function statusColor(value: string) {
  if (['active', 'allow', 'success'].includes(value)) return 'success'
  if (['inactive', 'deny', 'denied'].includes(value)) return 'neutral'
  return 'warning'
}
const columns = computed<TableColumn<DemoRow>[]>(() => [
  {
    accessorKey: 'id',
    header: 'ID',
    cell: ({ row }) => textCell(`#${String(row.original.id).padStart(4, '0')}`, 'tabular-nums')
  },
  ...config.value.fields
    .filter(f => f.type !== 'textarea')
    .map(field => ({
      accessorKey: field.key,
      header: text(...field.label),
      cell: ({ row }: any) => {
        const value = row.original[field.key]
        if (statusFields.includes(field.key))
          return h(
            TableCellBadge,
            {
              color: statusColor(String(value)),
              variant: 'outline'
            },
            () => valueLabel(field.key, value)
          )
        if (field.key === 'amount')
          return textCell(
            number(value, {
              style: 'currency',
              currency: 'CNY',
              maximumFractionDigits: 0
            }),
            'font-medium tabular-nums'
          )
        if (field.key.endsWith('At'))
          return textCell(new Date(value).toLocaleString(locale.value, { timeZone: TIME_ZONE }), 'tabular-nums')
        return textCell(valueLabel(field.key, value))
      }
    })),
  ...(config.value.fields.some(f => f.key === 'createdAt')
    ? []
    : [
        {
          accessorKey: 'createdAt',
          header: text('创建日期', 'Created'),
          cell: ({ row }: any) =>
            textCell(new Date(row.original.createdAt).toLocaleDateString(locale.value, { timeZone: TIME_ZONE }), 'tabular-nums')
        }
      ])
])
function edit(row?: DemoRow) {
  error.value = ''
  original.value = row ? JSON.parse(JSON.stringify(row)) : undefined
  draft.value = row
    ? JSON.parse(JSON.stringify(row))
    : Object.fromEntries(
        config.value.fields
          .filter(f => !f.readOnly)
          .map(f => [
            f.key,
            f.type === 'number'
              ? 0
              : f.type === 'boolean'
                ? false
                : (f.options?.[0]?.value ?? '')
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
      : Object.fromEntries(
          editable
            .filter(key => Object.hasOwn(draft.value, key))
            .map(key => [key, draft.value[key]])
        )
    if (original.value && !Object.keys(patch).length) {
      editorOpen.value = false
      return
    }
    if (original.value)
      await source.update({
        ...patch,
        id: original.value.id,
        version: original.value.version
      })
    else await source.create(patch)
    editorOpen.value = false
    toast.add({
      title: text('保存成功', 'Changes saved'),
      color: 'success',
      icon: 'i-lucide-circle-check'
    })
    await table.value?.refresh()
  } catch (cause) {
    error.value = (cause as Error).message
    if (cause instanceof InfraError)
      form.value?.setErrors(
        cause.fields.map(f => ({ name: f.field, message: f.message }))
      )
  } finally {
    saving.value = false
  }
}
let detailGeneration = 0
async function showDetail(row: DemoRow) {
  const current = ++detailGeneration
  detailOpen.value = true
  detailLoading.value = true
  detailError.value = ''
  detail.value = undefined
  try {
    const result = await source.detail(row.id)
    if (current === detailGeneration && detailOpen.value) detail.value = result
  } catch (cause) {
    if (current === detailGeneration)
      detailError.value = (cause as Error).message
  } finally {
    if (current === detailGeneration) detailLoading.value = false
  }
}
const canViewHistory = computed(() => props.resource !== 'audit')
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
  resource: () => props.resource,
  canView: canViewHistory,
  pageSize: 5
})
const fieldLabels = computed<Record<string, string>>(() =>
  Object.fromEntries(config.value.fields.map(field => [field.key, text(...field.label)]))
)

function formatHistoryValue(field: string, value: unknown) {
  if (field === 'amount' && typeof value === 'number') {
    return number(value, { style: 'currency', currency: 'CNY', maximumFractionDigits: 0 })
  }
  return valueLabel(field, value)
}
</script>

<template>
  <div :class="embedded ? 'space-y-5' : 'flex min-h-0 flex-1 flex-col overflow-hidden'">
    <ProResourceTable
      ref="table"
      :key="settingsKey"
      :source="source"
      :fill="!embedded"
      :columns="columns"
      :title="text(...config.label)"
      :settings-key="settingsKey"
      :search-fields="config.search"
      :card-view="cardView"
      :filter-choices="filterChoices"
      :read-only="config.readOnly"
      :row-menu-items="rowMenuItems"
      :display-fn-in-delete-modal="deleteRecordLabel"
      :expandable="!tree"
      :tree="tree"
      :show-history="canViewHistory"
      row-dblclick-action="detail"
      @create="edit()"
      @edit="edit"
      @detail="showDetail"
      @history="openHistory"
      @loaded="grants = $event"
    >
      <template v-if="resource === 'orders'" #card-field="{ field, value }">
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
          :show-history-button="canViewHistory"
          @history="openHistory"
        />
      </template>
    </ProResourceTable>
    <UModal
      v-model:open="editorOpen"
      :title="`${original ? text('编辑', 'Edit') : text('新建', 'Create')} · ${text(...config.label)}`"
      :description="
        text(
          '填写资料后保存，必填字段已标记。',
          'Complete the fields below. Required fields are marked.'
        )
      "
      :dismissible="false"
      :ui="{ content: 'sm:max-w-2xl' }"
    >
      <template #body>
        <UAlert
          v-if="error"
          color="error"
          variant="soft"
          :title="error"
          class="mb-5"
        /><ProForm
          ref="form"
          v-model="draft"
          :fields="fields"
          :form-props="{ id: 'resource-editor' }"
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
        /><UButton
          type="submit"
          form="resource-editor"
          :loading="saving"
          :label="text('保存', 'Save changes')"
        />
      </template>
    </UModal>
    <ProDetailDrawer
      v-model:open="detailOpen"
      :title="text('记录详情', 'Record details')"
      :description="
        text(
          '详情从独立读取接口获取。',
          'Details are retrieved through the protected detail endpoint.'
        )
      "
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
      <template v-if="canViewHistory && detail" #footer>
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
      v-if="canViewHistory"
      v-model:open="historyOpen"
      server-side
      :page-size="historyPageSize"
      :record-label="historyRow ? `#${String(historyRow.id).padStart(4, '0')} · ${deleteRecordLabel(historyRow) ?? text(...config.label)}` : undefined"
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
  </div>
</template>
