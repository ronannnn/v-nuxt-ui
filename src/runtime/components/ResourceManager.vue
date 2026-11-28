<script setup lang="ts" generic="T extends Record<string, any>">
import { computed, onBeforeUnmount, ref, shallowRef, useTemplateRef, type ComputedRef } from 'vue'
import type { DropdownMenuItem, TableColumn } from '@nuxt/ui'
import type {
  MutationReceipt,
  QueryRequest,
  ResourcePermission,
  RowHistoryEntry,
  RowHistoryInput,
  QueryResult
} from '#v/infra/contracts'
import type { QuerySource } from '#v/infra/useResourceQuery'
import { useInfraForm } from '#v/infra/useInfraForm'
import type { ResourceCardSlots, ResourceCardView, ResourceTableLayout, VFormFieldProps } from '#v/types'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { useToast } from '#imports'
import ResourceTable from './table/ResourceTable.vue'
import Form from './form/index.vue'
import DetailDrawer from './DetailDrawer.vue'
import type { DescriptionItem } from './DescriptionList.vue'
import RowHistoryDrawer from './RowHistoryDrawer.vue'
import VersionConflictDialog from './VersionConflictDialog.vue'
import ImportModal, { type ImportColumnDef } from './ImportModal.vue'

defineSlots<ResourceCardSlots<T>>()

const props = defineProps<{
  source: QuerySource<T> & {
    detail?: (id: number, signal?: AbortSignal) => Promise<T>
    create?: (input: Partial<T>) => Promise<MutationReceipt>
    update?: (input: Partial<T> & MutationReceipt) => Promise<MutationReceipt>
    delete?: (id: number) => Promise<void>
    batchDelete?: (ids: number[]) => Promise<void>
    batchCreate?: (items: Partial<T>[]) => Promise<MutationReceipt[]>
    exportAll?: (query: QueryRequest, onItem: (item: T) => void, signal?: AbortSignal) => Promise<number>
  }
  auditSource?: {
    rowHistory: (input: RowHistoryInput, signal?: AbortSignal) => Promise<QueryResult<RowHistoryEntry>>
  }
  resourceName?: string
  rowKey?: string
  layout?: ResourceTableLayout
  cardView?: ResourceCardView
  title: string
  settingsKey: string
  columns: TableColumn<T>[]
  formFields?: VFormFieldProps[]
  detailItems?: DescriptionItem<T>[]
  importColumns?: ImportColumnDef[]
  searchFields?: string[]
  filterChoices?: Record<string, { label: string, value: string | number | boolean }[]>
  readOnly?: boolean
  fill?: boolean
  expandable?: boolean
  bulkExpand?: boolean
  tree?: boolean
  paginationMode?: 'offset' | 'cursor'
  showQuickSearch?: boolean
  rowMenuItems?: (row: T) => DropdownMenuItem[] | DropdownMenuItem[][]
  bulkMenuItems?: (rows: T[]) => DropdownMenuItem[] | DropdownMenuItem[][]
  displayFnInDeleteModal?: (row: T) => string | undefined
  defaults?: Partial<T>
}>()

const { text } = useLibraryLocale()
const toast = useToast()
const table = useTemplateRef<{ refresh: () => Promise<void> }>('table')
const formRef = useTemplateRef<{ setErrors: (errors: { name: string, message: string }[]) => void }>('formRef')
const grants = ref<ResourcePermission>()
const editorOpen = ref(false)
const detailOpen = ref(false)
const detailRow = shallowRef<T | null>(null)
const detailLoading = ref(false)
const detailError = ref('')
const historyOpen = ref(false)
const historyEntries = ref<RowHistoryEntry[]>([])
const historyLoading = ref(false)
const historyError = ref('')
const importOpen = ref(false)

const fieldLabels = computed<Record<string, string>>(() =>
  Object.fromEntries(
    (props.formFields ?? [])
      .filter((f): f is VFormFieldProps & { name: string, label: string } => Boolean(f.name && f.label))
      .map(f => [f.name, f.label])
  )
)

const infraForm = useInfraForm<T>(() => props.source, {
  rowKey: props.rowKey,
  editableFields: () => permittedFormFields.value.flatMap(f => (f.name ? [f.name] : [])),
  defaults: props.defaults,
  onSaved: async () => {
    editorOpen.value = false
    toast.add({
      title: text('保存成功', 'Changes saved'),
      color: 'success',
      icon: 'i-lucide-circle-check'
    })
    await table.value?.refresh()
  }
})

const permittedFormFields: ComputedRef<VFormFieldProps[]> = computed(() => {
  const fields = props.formFields ?? []
  if (!grants.value) return fields
  const action: 'edit' | 'create' = infraForm.isEdit.value ? 'edit' : 'create'
  return fields.filter(field => !field.name || grants.value?.columns[field.name]?.[action] === true)
})

function openCreate() {
  infraForm.openCreate()
  editorOpen.value = true
}

function openEdit(row: T) {
  infraForm.openEdit(row)
  editorOpen.value = true
}

async function handleSave() {
  const receipt = await infraForm.submit()
  if (!receipt && infraForm.fieldIssues.value.length) {
    formRef.value?.setErrors(
      infraForm.fieldIssues.value.map(issue => ({ name: issue.field, message: issue.message }))
    )
  }
}

let detailGeneration = 0
let detailController: AbortController | undefined
async function openDetail(row: T) {
  const current = ++detailGeneration
  detailController?.abort()
  detailOpen.value = true
  detailError.value = ''
  if (!props.source.detail) {
    detailRow.value = row
    return
  }
  const controller = new AbortController()
  detailController = controller
  detailLoading.value = true
  detailRow.value = null
  try {
    const id = Number(row[props.rowKey ?? 'id'])
    const result = await props.source.detail(id, controller.signal)
    if (current === detailGeneration && detailOpen.value) detailRow.value = result
  } catch (e) {
    if (current === detailGeneration && !controller.signal.aborted) {
      detailError.value = (e as Error).message
    }
  } finally {
    if (current === detailGeneration) detailLoading.value = false
  }
}

let historyGeneration = 0
let historyController: AbortController | undefined
async function openHistory(row: T) {
  if (!props.auditSource || !props.resourceName) return
  const current = ++historyGeneration
  historyController?.abort()
  const controller = new AbortController()
  historyController = controller
  historyOpen.value = true
  historyLoading.value = true
  historyError.value = ''
  historyEntries.value = []
  try {
    const id = Number(row[props.rowKey ?? 'id'])
    const res = await props.auditSource.rowHistory({
      tableName: props.resourceName,
      rowId: id,
      page: { mode: 'offset', number: 1, size: 20 }
    }, controller.signal)
    if (current === historyGeneration && historyOpen.value) historyEntries.value = res.items
  } catch (e) {
    if (current === historyGeneration && !controller.signal.aborted) {
      historyError.value = (e as Error).message
    }
  } finally {
    if (current === historyGeneration) historyLoading.value = false
  }
}

onBeforeUnmount(() => {
  detailController?.abort()
  historyController?.abort()
})

function mergedRowMenuItems(row: T): DropdownMenuItem[] | DropdownMenuItem[][] {
  const custom = props.rowMenuItems?.(row) ?? []
  const baseGroup: DropdownMenuItem[] = []
  if (props.auditSource && props.resourceName) {
    baseGroup.push({
      label: text('变更历史', 'Change history'),
      icon: 'i-lucide-history',
      onSelect: () => openHistory(row)
    })
  }
  if (!baseGroup.length) return custom
  if (!custom.length) return [baseGroup]
  return Array.isArray(custom[0])
    ? [...(custom as DropdownMenuItem[][]), baseGroup]
    : [custom as DropdownMenuItem[], baseGroup]
}

async function handleBatchImport(rows: T[]) {
  if (props.source.batchCreate) {
    await props.source.batchCreate(rows)
  } else if (props.source.create) {
    for (const row of rows) await props.source.create(row)
  }
  toast.add({
    title: text(`成功导入 ${rows.length} 条记录`, `Imported ${rows.length} rows`),
    color: 'success'
  })
  await table.value?.refresh()
}

defineExpose({
  refresh: () => table.value?.refresh(),
  openCreate,
  openEdit,
  openDetail,
  openHistory,
  openImport: () => {
    importOpen.value = true
  }
})
</script>

<template>
  <div :class="fill ? 'flex min-h-0 flex-1 flex-col overflow-hidden' : 'space-y-4'">
    <ResourceTable
      ref="table"
      :source="source"
      :columns="columns"
      :title="title"
      :settings-key="settingsKey"
      :row-key="rowKey"
      :layout="layout"
      :card-view="cardView"
      :search-fields="searchFields"
      :filter-choices="filterChoices"
      :read-only="readOnly"
      :fill="fill"
      :expandable="expandable"
      :bulk-expand="bulkExpand"
      :tree="tree"
      :pagination-mode="paginationMode"
      :show-quick-search="showQuickSearch"
      :row-menu-items="mergedRowMenuItems"
      :bulk-menu-items="bulkMenuItems"
      :display-fn-in-delete-modal="displayFnInDeleteModal"
      @create="openCreate"
      @edit="openEdit"
      @detail="openDetail"
      @loaded="grants = $event"
    >
      <template
        v-for="name in Object.keys($slots).filter(name => !['expanded', 'toolbar-start', 'toolbar-end'].includes(name))"
        :key="name"
        #[name]="slotProps"
      >
        <slot :name="name" v-bind="slotProps || {}" />
      </template>
      <template v-if="$slots['toolbar-start']" #toolbar-start>
        <slot name="toolbar-start" />
      </template>
      <template v-if="$slots['toolbar-end']" #toolbar-end="slotProps">
        <slot name="toolbar-end" v-bind="slotProps || {}" />
      </template>
      <template v-if="$slots.expanded" #expanded="{ row }">
        <slot name="expanded" :row="row" />
      </template>
    </ResourceTable>

    <UModal
      v-if="permittedFormFields.length"
      v-model:open="editorOpen"
      :title="`${infraForm.isEdit.value ? text('编辑', 'Edit') : text('新建', 'Create')} · ${title}`"
      :dismissible="false"
      :ui="{ content: 'sm:max-w-2xl' }"
    >
      <template #body>
        <UAlert
          v-if="infraForm.error.value"
          color="error"
          variant="soft"
          :title="infraForm.error.value"
          class="mb-4"
        />
        <Form
          ref="formRef"
          v-model="infraForm.draft.value"
          :fields="permittedFormFields"
          :form-props="{ id: `resource-manager-form-${settingsKey}` }"
          @submit="handleSave"
        />
      </template>
      <template #footer>
        <UButton
          color="neutral"
          variant="outline"
          :disabled="infraForm.saving.value"
          :label="text('取消', 'Cancel')"
          @click="editorOpen = false"
        />
        <UButton
          type="submit"
          :form="`resource-manager-form-${settingsKey}`"
          :loading="infraForm.saving.value"
          :label="text('保存', 'Save changes')"
        />
      </template>
    </UModal>

    <VersionConflictDialog
      v-model:open="infraForm.conflictOpen.value"
      :local-draft="infraForm.draft.value"
      :remote-row="infraForm.conflictRemote.value ?? {}"
      :field-labels="fieldLabels"
      @use-remote="infraForm.resolveConflictWithRemote"
      @overwrite-remote="async () => { infraForm.resolveConflictOverwriteVersion(); await handleSave() }"
    />

    <DetailDrawer
      v-if="detailItems?.length"
      v-model:open="detailOpen"
      :title="`${title} · ${text('详情', 'Details')}`"
      :data="detailRow"
      :items="detailItems"
      :loading="detailLoading"
      :error="detailError"
    />

    <RowHistoryDrawer
      v-if="auditSource"
      v-model:open="historyOpen"
      :entries="historyEntries"
      :loading="historyLoading"
      :error="historyError"
      :field-labels="fieldLabels"
    />

    <ImportModal
      v-if="importColumns?.length"
      v-model:open="importOpen"
      :columns="importColumns"
      :on-import="handleBatchImport"
    />
  </div>
</template>
