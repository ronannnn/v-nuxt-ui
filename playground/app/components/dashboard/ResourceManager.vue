<script setup lang="ts">
import { h } from 'vue'
import * as z from 'zod'
import type { TableColumn, DropdownMenuItem } from '@nuxt/ui'
import TableCellBadge from '#v/components/table/CellBadge.vue'
import TableCellText from '#v/components/table/CellText.vue'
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
const toast = useToast()
const workspace = useWorkspace()
const source = computed(() => workspace.resource(props.resource))
const auditClient = workspace.client.audit()
const settingsKey = computed(() => `demo-admin:${workspace.identity.value}:${props.resource}`)
const managerRef = useTemplateRef<{ refresh: () => Promise<void>, openHistory: (row: DemoRow) => Promise<void> }>('managerRef')
const grants = ref<ResourcePermission>()
const canManageAccess = ref(false)
const canViewHistory = computed(() => props.resource !== 'audit')

onMounted(async () => {
  if (!['users', 'roles', 'departments'].includes(props.resource)) return
  try {
    canManageAccess.value = (await workspace.resource('policies').permissions()).actions.edit === true
  } catch {
    canManageAccess.value = false
  }
})

const filterChoices = computed(() =>
  Object.fromEntries(
    config.value.fields
      .filter(field => field.options)
      .map(field => [field.key, field.options!.map(option => ({ value: option.value, label: text(...option.label) }))])
  )
)

const defaults = computed<Partial<DemoRow>>(() =>
  Object.fromEntries(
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
)

const formFields = computed<VFormFieldProps[]>(() =>
  config.value.fields
    .filter(f => !f.readOnly)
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
    }) as VFormFieldProps)
)

const detailItems = computed(() => [
  { key: 'id', label: 'ID' },
  ...config.value.fields.map(field => ({
    key: field.key,
    label: text(...field.label),
    format: (val: unknown) => valueLabel(field.key, val)
  })),
  { key: 'version', label: text('版本', 'Version') }
])

const statusFields = ['status', 'effect', 'result']
function statusColor(value: string) {
  if (['active', 'allow', 'success'].includes(value)) return 'success'
  if (['inactive', 'deny', 'denied'].includes(value)) return 'neutral'
  return 'warning'
}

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
  if (!field) return
  if (grants.value && !grants.value.columns[field]?.view) return
  const value = row[field]
  if (value != null && value !== '') return valueLabel(field, value)
}

function formatHistoryValue(field: string, value: unknown) {
  if (field === 'amount' && typeof value === 'number') {
    return number(value, { style: 'currency', currency: 'CNY', maximumFractionDigits: 0 })
  }
  return valueLabel(field, value)
}

function textCell(value: string, className?: string) {
  return h(TableCellText, { text: value, class: className })
}

async function copyUserValue(value: string) {
  try {
    await navigator.clipboard.writeText(value)
    toast.add({ title: text('已复制', 'Copied'), color: 'success', icon: 'i-lucide-check' })
  } catch {
    toast.add({ title: text('无法复制到剪贴板', 'Could not copy to clipboard'), color: 'error' })
  }
}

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
        if (statusFields.includes(field.key)) {
          return h(
            TableCellBadge,
            { color: statusColor(String(value)), variant: 'outline' },
            () => valueLabel(field.key, value)
          )
        }
        if (field.key === 'amount') {
          return textCell(
            number(value, { style: 'currency', currency: 'CNY', maximumFractionDigits: 0 }),
            'font-medium tabular-nums'
          )
        }
        if (field.key.endsWith('At')) {
          return textCell(new Date(value).toLocaleString(locale.value, { timeZone: TIME_ZONE }), 'tabular-nums')
        }
        return textCell(valueLabel(field.key, value))
      }
    })),
  ...(config.value.fields.some(f => f.key === 'createdAt')
    ? []
    : [{
        accessorKey: 'createdAt',
        header: text('创建日期', 'Created'),
        cell: ({ row }: any) => textCell(new Date(row.original.createdAt).toLocaleDateString(locale.value, { timeZone: TIME_ZONE }), 'tabular-nums')
      }])
])
</script>

<template>
  <div :class="embedded ? 'space-y-5' : 'flex min-h-0 flex-1 flex-col overflow-hidden'">
    <ProResourceManager
      ref="managerRef"
      :key="settingsKey"
      :source="source"
      :audit-source="canViewHistory ? auditClient : undefined"
      :resource-name="props.resource"
      :title="text(...config.label)"
      :settings-key="settingsKey"
      :columns="columns"
      :form-fields="formFields"
      :detail-items="detailItems"
      :card-view="cardView"
      :search-fields="config.search"
      :filter-choices="filterChoices"
      :read-only="config.readOnly"
      :fill="!embedded"
      :expandable="!tree"
      :tree="tree"
      row-dblclick-action="detail"
      :history-page-size="5"
      :format-history-value="formatHistoryValue"
      :row-menu-items="rowMenuItems"
      :display-fn-in-delete-modal="deleteRecordLabel"
      :defaults="defaults"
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
          @history="managerRef?.openHistory($event)"
        />
      </template>
    </ProResourceManager>
  </div>
</template>
