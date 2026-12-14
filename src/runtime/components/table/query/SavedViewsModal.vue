<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import type { ResourceTableLayout } from '#v/types'
import type { SavedTableView } from '#v/composables/table/useResourceTableQueryPreferences'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { querySidebarItemActive, querySidebarItemIdle } from '#v/constants/table'
import ScrollArea from '#v/components/common/ScrollArea.vue'
import type { FilterChoice } from './filter/filterConditions'
import SavedViewPreview from './SavedViewPreview.vue'

export interface PendingSavedView {
  snapshot: Omit<SavedTableView, 'name'>
  labels: { key: string, label: string }[]
  widths: Record<string, number>
}

const props = defineProps<{
  views: SavedTableView[]
  initialMode?: 'create' | 'manage'
  initialViewName?: string
  pendingView?: PendingSavedView
  fieldLabels: Record<string, string>
  filterChoices?: Record<string, FilterChoice[]>
  layoutEnabled?: boolean
  layoutLabel: (layout?: ResourceTableLayout) => string
  loading?: boolean
}>()

const emit = defineEmits<{
  save: [payload: { name: string, snapshot: Omit<SavedTableView, 'name'>, previousName?: string }]
  apply: [view: SavedTableView]
  remove: [name: string]
}>()

const open = defineModel<boolean>('open', { required: true })
const { text } = useLibraryLocale()

const NEW_KEY = '__new__'
const selectedKey = ref<string>(NEW_KEY)
const editingMode = ref<'none' | 'create' | 'rename'>('create')
const nameInput = ref('')
const nameInputRef = useTemplateRef<{ inputRef?: HTMLInputElement | null }>('nameInputRef')

const trimmedName = computed(() => nameInput.value.trim())
const selectedView = computed(() =>
  selectedKey.value === NEW_KEY
    ? undefined
    : props.views.find(view => view.name === selectedKey.value)
)

const isEditing = computed(() => editingMode.value !== 'none')
const willOverwrite = computed(() => {
  if (!isEditing.value || !trimmedName.value) return false
  if (editingMode.value === 'rename' && trimmedName.value === selectedView.value?.name) return false
  return props.views.some(view => view.name === trimmedName.value)
})

const activeSnapshot = computed<Omit<SavedTableView, 'name'> | undefined>(() => {
  if (selectedView.value) {
    const { name: _name, ...snapshot } = selectedView.value
    return snapshot
  }
  return props.pendingView?.snapshot
})

const isSelectedSameAsPending = computed(() => {
  if (!selectedView.value || !props.pendingView) return false
  const { name: _name, ...savedSnapshot } = selectedView.value
  return JSON.stringify(savedSnapshot) === JSON.stringify(props.pendingView.snapshot)
})

async function focusNameInput() {
  await nextTick()
  const input = nameInputRef.value?.inputRef
  if (!input) return
  input.focus()
  if (editingMode.value === 'rename') input.select()
}

function selectCreateMode() {
  selectedKey.value = NEW_KEY
  editingMode.value = 'create'
  nameInput.value = ''
  void focusNameInput()
}

function selectView(name: string) {
  selectedKey.value = name
  editingMode.value = 'none'
  nameInput.value = ''
}

function startRename() {
  if (!selectedView.value) return
  editingMode.value = 'rename'
  nameInput.value = selectedView.value.name
  void focusNameInput()
}

function cancelEdit() {
  if (editingMode.value === 'rename' && selectedView.value) {
    editingMode.value = 'none'
    nameInput.value = ''
    return
  }
  if (props.initialMode === 'manage' && props.views.length) {
    selectView(props.views[0]!.name)
    return
  }
  open.value = false
}

function submitName() {
  const name = trimmedName.value
  if (!name) return
  if (editingMode.value === 'create' && props.pendingView) {
    emit('save', { name, snapshot: props.pendingView.snapshot })
    if (props.initialMode === 'create') {
      open.value = false
    } else {
      selectedKey.value = name
      editingMode.value = 'none'
      nameInput.value = ''
    }
    return
  }
  if (editingMode.value === 'rename' && selectedView.value) {
    const { name: previousName, ...snapshot } = selectedView.value
    emit('save', { name, snapshot, previousName })
    selectedKey.value = name
    editingMode.value = 'none'
    nameInput.value = ''
  }
}

function updateSelectedWithCurrent() {
  if (!selectedView.value || !props.pendingView || isSelectedSameAsPending.value) return
  emit('save', { name: selectedView.value.name, snapshot: props.pendingView.snapshot })
}

function removeSelected() {
  if (!selectedView.value) return
  const index = props.views.findIndex(view => view.name === selectedView.value?.name)
  const targetName = selectedView.value.name
  const fallback = props.views[index + 1]?.name ?? props.views[index - 1]?.name
  emit('remove', targetName)
  if (fallback) selectView(fallback)
  else selectCreateMode()
}

function onOpenAutoFocus(event: Event) {
  if (isEditing.value) {
    event.preventDefault()
    void focusNameInput()
  }
}

function onAfterEnter() {
  if (isEditing.value) void focusNameInput()
}

watch(open, (value) => {
  if (!value) return
  if (props.initialMode === 'create' || !props.views.length) {
    selectedKey.value = NEW_KEY
    editingMode.value = 'create'
    nameInput.value = ''
    return
  }
  const initial = props.initialViewName && props.views.some(view => view.name === props.initialViewName)
    ? props.initialViewName
    : props.views[0]!.name
  selectedKey.value = initial
  editingMode.value = 'none'
  nameInput.value = ''
})
</script>

<template>
  <UModal
    v-model:open="open"
    :title="text('视图', 'Views')"
    :description="text('保存或切换常用的筛选、排序与布局配置。', 'Save or switch between filter, sort, and layout presets.')"
    :content="{ onOpenAutoFocus }"
    :ui="{
      content: 'sm:max-w-3xl',
      body: 'p-0 sm:p-0 overflow-hidden',
      footer: 'flex-wrap items-center justify-between gap-3'
    }"
    @after:enter="onAfterEnter"
  >
    <template #body>
      <div class="grid max-h-[72dvh] grid-cols-1 divide-y divide-default overflow-y-auto sm:h-[min(68dvh,34rem)] sm:grid-cols-[13.5rem_minmax(0,1fr)] sm:grid-rows-[minmax(0,1fr)] sm:divide-x sm:divide-y-0 sm:overflow-hidden">
        <aside class="flex min-h-0 flex-col bg-muted/25 sm:h-full sm:overflow-hidden">
          <div class="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-default px-3">
            <span class="text-[11px] font-medium text-dimmed">
              {{ text(`已保存视图 · ${views.length}`, `Saved views · ${views.length}`) }}
            </span>
            <UButton
              size="xs"
              :color="selectedKey === NEW_KEY ? 'primary' : 'neutral'"
              :variant="selectedKey === NEW_KEY ? 'soft' : 'ghost'"
              icon="i-lucide-plus"
              :label="text('新建', 'New')"
              @click="selectCreateMode"
            />
          </div>
          <div class="min-h-0 flex-1 overflow-hidden">
            <ScrollArea :enable-horizontal="false">
              <ul v-if="views.length" class="space-y-1.5 p-2.5">
                <li v-for="view in views" :key="view.name">
                  <button
                    type="button"
                    class="group flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors focus-visible:outline-2 focus-visible:outline-primary"
                    :class="selectedKey === view.name ? querySidebarItemActive : querySidebarItemIdle"
                    @click="selectView(view.name)"
                    @dblclick="emit('apply', view)"
                  >
                    <span class="flex min-w-0 items-center gap-2">
                      <UIcon
                        name="i-lucide-bookmark"
                        class="size-3.5 shrink-0"
                        :class="selectedKey === view.name ? 'text-primary' : 'text-dimmed group-hover:text-muted'"
                      />
                      <span class="truncate">{{ view.name }}</span>
                    </span>
                    <span
                      v-if="layoutEnabled"
                      class="shrink-0 text-[11px]"
                      :class="selectedKey === view.name ? 'text-primary/80' : 'text-dimmed'"
                    >
                      {{ layoutLabel(view.layout) }}
                    </span>
                  </button>
                </li>
              </ul>
              <p v-else class="px-3 py-4 text-center text-xs text-muted">
                {{ text('暂无已保存视图', 'No saved views yet') }}
              </p>
            </ScrollArea>
          </div>
        </aside>

        <div class="flex min-h-0 min-w-0 flex-col bg-default sm:h-full sm:overflow-hidden">
          <div class="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-default px-4">
            <div class="flex min-w-0 items-center gap-2">
              <span class="truncate text-sm font-medium text-highlighted">
                {{ selectedView ? selectedView.name : text('当前表格状态', 'Current table state') }}
              </span>
              <span
                v-if="selectedView && isSelectedSameAsPending"
                class="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-primary"
              >
                <span class="size-1.5 rounded-full bg-primary" aria-hidden="true" />
                {{ text('与当前一致', 'Matches current') }}
              </span>
            </div>
            <UBadge
              v-if="layoutEnabled && activeSnapshot?.layout"
              :label="layoutLabel(activeSnapshot.layout)"
              color="neutral"
              variant="subtle"
              size="xs"
              class="shrink-0"
            />
          </div>

          <div class="min-h-0 flex-1 overflow-hidden">
            <ScrollArea :enable-horizontal="false">
              <div class="p-4">
                <SavedViewPreview
                  v-if="activeSnapshot && pendingView"
                  :filters="activeSnapshot.filters"
                  :sort="activeSnapshot.sort"
                  :columns="activeSnapshot.columns"
                  :display-settings="activeSnapshot.displaySettings"
                  :column-labels="pendingView.labels"
                  :widths="pendingView.widths"
                  :field-labels="fieldLabels"
                  :filter-choices="filterChoices"
                  :display-layout="activeSnapshot.layout && layoutLabel(activeSnapshot.layout)"
                  :card-settings="activeSnapshot.cardSettings"
                />
              </div>
            </ScrollArea>
          </div>

          <form
            v-if="isEditing"
            class="shrink-0 border-t border-default bg-muted/20 px-4 py-3"
            @submit.prevent="submitName"
          >
            <div class="flex items-center justify-between gap-2 pb-1.5">
              <label for="saved-view-name-input" class="text-xs font-medium text-highlighted">
                {{ editingMode === 'rename' ? text('视图新名称', 'New view name') : text('视图名称', 'View name') }}
              </label>
              <span v-if="willOverwrite" class="text-[11px] font-medium text-warning">
                {{ text(`将覆盖「${trimmedName}」`, `Overwrites "${trimmedName}"`) }}
              </span>
            </div>
            <UInput
              id="saved-view-name-input"
              ref="nameInputRef"
              v-model="nameInput"
              autofocus
              size="sm"
              class="w-full"
              :aria-label="text('视图名称', 'View name')"
              :placeholder="text('输入视图名称，按 Enter 保存', 'Enter a view name and press Enter')"
            />
          </form>
        </div>
      </div>
    </template>

    <template #footer>
      <span class="text-xs text-muted">
        {{ text('仅保存在当前浏览器', 'Saved in this browser') }}
      </span>
      <div class="flex flex-wrap items-center justify-end gap-2">
        <template v-if="isEditing">
          <UButton
            size="sm"
            color="neutral"
            variant="outline"
            :label="text('取消', 'Cancel')"
            @click="cancelEdit"
          />
          <UButton
            size="sm"
            color="primary"
            variant="solid"
            :disabled="!trimmedName"
            :label="willOverwrite ? text('覆盖保存', 'Overwrite') : text('保存', 'Save')"
            @click="submitName"
          />
        </template>
        <template v-else-if="selectedView">
          <UButton
            size="sm"
            color="error"
            variant="ghost"
            icon="i-lucide-trash-2"
            :label="text('删除', 'Delete')"
            @click="removeSelected"
          />
          <UButton
            size="sm"
            color="neutral"
            variant="outline"
            icon="i-lucide-pencil"
            :label="text('重命名', 'Rename')"
            @click="startRename"
          />
          <UButton
            v-if="!isSelectedSameAsPending"
            size="sm"
            color="neutral"
            variant="outline"
            icon="i-lucide-refresh-cw"
            :title="text('用当前筛选、排序和布局覆盖此视图', 'Overwrite this view with current settings')"
            :label="text('更新为当前', 'Update')"
            @click="updateSelectedWithCurrent"
          />
          <UButton
            size="sm"
            color="primary"
            variant="solid"
            icon="i-lucide-check"
            :disabled="loading"
            :label="text('应用视图', 'Apply view')"
            @click="emit('apply', selectedView)"
          />
        </template>
      </div>
    </template>
  </UModal>
</template>
