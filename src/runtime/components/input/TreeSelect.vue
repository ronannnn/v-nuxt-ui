<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

export interface TreeSelectOption {
  label: string
  value: string | number
  icon?: string
  disabled?: boolean
  children?: TreeSelectOption[]
  [key: string]: any
}

const modelValue = defineModel<string | number | null | undefined>('modelValue')

const props = withDefaults(defineProps<{
  items: Record<string, any>[]
  valueKey?: string
  labelKey?: string
  parentKey?: string
  childrenKey?: string
  placeholder?: string
  searchPlaceholder?: string
  emptyText?: string
  searchable?: boolean
  clearable?: boolean
  disabled?: boolean
  disabledValues?: (string | number)[]
  defaultExpandAll?: boolean
  size?: 'xs' | 'sm' | 'md' | 'lg'
}>(), {
  valueKey: 'value',
  labelKey: 'label',
  parentKey: 'parentId',
  childrenKey: 'children',
  searchable: true,
  clearable: true,
  disabled: false,
  disabledValues: () => [],
  defaultExpandAll: true,
  size: 'md'
})

const { text } = useLibraryLocale()
const open = ref(false)
const search = ref('')
const expanded = ref<(string | number)[]>([])

const disabledSet = computed(() => new Set(props.disabledValues))

function normalizeNested(nodes: Record<string, any>[]): TreeSelectOption[] {
  return nodes.map((item) => {
    const val = item[props.valueKey]
    const rawChildren = item[props.childrenKey]
    return {
      ...item,
      value: val,
      label: String(item[props.labelKey] ?? val ?? ''),
      icon: item.icon,
      disabled: Boolean(item.disabled) || disabledSet.value.has(val),
      children: Array.isArray(rawChildren) && rawChildren.length ? normalizeNested(rawChildren) : undefined
    }
  })
}

const treeItems = computed<TreeSelectOption[]>(() => {
  const raw = props.items ?? []
  if (!raw.length) return []
  const hasNested = raw.some(item => Array.isArray(item[props.childrenKey]) && item[props.childrenKey].length > 0)
  if (hasNested) return normalizeNested(raw)

  const map = new Map<string | number, TreeSelectOption>()
  for (const item of raw) {
    const val = item[props.valueKey]
    map.set(val, {
      ...item,
      value: val,
      label: String(item[props.labelKey] ?? val ?? ''),
      icon: item.icon,
      disabled: Boolean(item.disabled) || disabledSet.value.has(val),
      children: []
    })
  }
  const roots: TreeSelectOption[] = []
  for (const item of raw) {
    const val = item[props.valueKey]
    const parentVal = item[props.parentKey]
    const node = map.get(val)!
    if (parentVal !== undefined && parentVal !== null && parentVal !== 0 && parentVal !== '' && map.has(parentVal)) {
      map.get(parentVal)!.children!.push(node)
    } else {
      roots.push(node)
    }
  }
  const clean = (nodes: TreeSelectOption[]): TreeSelectOption[] =>
    nodes.map(n => ({ ...n, children: n.children?.length ? clean(n.children) : undefined }))
  return clean(roots)
})

function collectAllIds(nodes: TreeSelectOption[], out: (string | number)[] = []) {
  for (const n of nodes) {
    if (n.children?.length) {
      out.push(n.value)
      collectAllIds(n.children, out)
    }
  }
  return out
}

watch(treeItems, (nodes) => {
  if (props.defaultExpandAll) {
    expanded.value = collectAllIds(nodes)
  }
}, { immediate: true })

function filterTreeByQuery(nodes: TreeSelectOption[], q: string): TreeSelectOption[] {
  const out: TreeSelectOption[] = []
  for (const node of nodes) {
    const selfMatch = node.label.toLowerCase().includes(q)
    const matchedChildren = node.children?.length ? filterTreeByQuery(node.children, q) : []
    if (selfMatch || matchedChildren.length) {
      out.push({
        ...node,
        children: matchedChildren.length ? matchedChildren : (selfMatch ? node.children : undefined)
      })
    }
  }
  return out
}

interface FlatNode {
  node: TreeSelectOption
  depth: number
  hasChildren: boolean
}

const filteredFlat = computed<FlatNode[]>(() => {
  const q = search.value.trim().toLowerCase()
  const source = q ? filterTreeByQuery(treeItems.value, q) : treeItems.value
  const out: FlatNode[] = []
  const walk = (nodes: TreeSelectOption[], depth: number) => {
    for (const node of nodes) {
      const hasChildren = Boolean(node.children?.length)
      out.push({ node, depth, hasChildren })
      if (hasChildren && (q || expanded.value.includes(node.value))) {
        walk(node.children!, depth + 1)
      }
    }
  }
  walk(source, 0)
  return out
})

const selectedNode = computed(() => {
  const findNode = (nodes: TreeSelectOption[]): TreeSelectOption | undefined => {
    for (const n of nodes) {
      if (n.value === modelValue.value) return n
      if (n.children?.length) {
        const found = findNode(n.children)
        if (found) return found
      }
    }
    return undefined
  }
  if (modelValue.value === undefined || modelValue.value === null || modelValue.value === 0 || modelValue.value === '') return undefined
  return findNode(treeItems.value)
})

function splitHighlight(label: string): { text: string, match: boolean }[] {
  const q = search.value.trim()
  if (!q) return [{ text: label, match: false }]
  const lower = label.toLowerCase()
  const qLower = q.toLowerCase()
  const parts: { text: string, match: boolean }[] = []
  let idx = 0
  while (idx < label.length) {
    const hit = lower.indexOf(qLower, idx)
    if (hit < 0) {
      parts.push({ text: label.slice(idx), match: false })
      break
    }
    if (hit > idx) parts.push({ text: label.slice(idx, hit), match: false })
    parts.push({ text: label.slice(hit, hit + q.length), match: true })
    idx = hit + q.length
  }
  return parts
}

function toggleExpand(value: string | number) {
  if (expanded.value.includes(value)) expanded.value = expanded.value.filter(v => v !== value)
  else expanded.value = [...expanded.value, value]
}

function selectNode(node: TreeSelectOption) {
  if (node.disabled) return
  modelValue.value = node.value
  open.value = false
}

function clearSelection() {
  modelValue.value = undefined
}
</script>

<template>
  <UPopover
    v-model:open="open"
    :content="{ align: 'start', sideOffset: 4 }"
    :ui="{ content: 'min-w-(--reka-popper-anchor-width) p-0' }"
  >
    <UButton
      type="button"
      color="neutral"
      variant="outline"
      :size="size"
      :disabled="disabled"
      class="w-full justify-between font-normal"
    >
      <span class="flex min-w-0 items-center gap-1.5 truncate">
        <UIcon
          v-if="selectedNode?.icon"
          :name="selectedNode.icon"
          class="size-3.5 shrink-0 text-muted"
        />
        <span :class="selectedNode ? 'text-highlighted truncate' : 'text-dimmed truncate'">
          {{ selectedNode?.label ?? placeholder ?? text('请选择', 'Select...') }}
        </span>
      </span>
      <span class="flex shrink-0 items-center gap-1">
        <UIcon
          v-if="clearable && selectedNode && !disabled"
          name="i-lucide-x"
          class="size-3.5 text-muted hover:text-highlighted"
          @click.stop="clearSelection"
        />
        <UIcon
          name="i-lucide-chevrons-up-down"
          class="size-3.5 text-dimmed"
        />
      </span>
    </UButton>

    <template #content>
      <div class="w-full">
        <div
          v-if="searchable"
          class="border-b border-default p-2"
        >
          <UInput
            v-model="search"
            size="xs"
            icon="i-lucide-search"
            class="w-full"
            :placeholder="searchPlaceholder ?? text('搜索节点...', 'Search...')"
          />
        </div>
        <div class="max-h-64 overflow-y-auto p-1.5 space-y-0.5">
          <div
            v-if="!filteredFlat.length"
            class="py-6 text-center text-xs text-muted"
          >
            {{ emptyText ?? text('暂无匹配项', 'No matching options') }}
          </div>
          <div
            v-for="item in filteredFlat"
            :key="String(item.node.value)"
            class="flex items-center rounded-md pr-2 transition-colors"
            :class="[
              item.node.disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer hover:bg-elevated/70',
              modelValue === item.node.value ? 'bg-primary/10 text-primary font-medium' : 'text-toned'
            ]"
            :style="{ paddingLeft: `${item.depth * 16 + 4}px` }"
            @click="selectNode(item.node)"
          >
            <button
              v-if="item.hasChildren && !search.trim()"
              type="button"
              class="flex size-5 shrink-0 cursor-pointer items-center justify-center rounded text-dimmed hover:text-highlighted"
              @click.stop="toggleExpand(item.node.value)"
            >
              <UIcon
                :name="expanded.includes(item.node.value) ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
                class="size-3.5"
              />
            </button>
            <span v-else class="size-5 shrink-0" />
            <span class="flex min-w-0 flex-1 items-center gap-1.5 py-1.5 text-xs">
              <UIcon
                v-if="item.node.icon"
                :name="item.node.icon"
                class="size-3.5 shrink-0 text-muted"
              />
              <span class="truncate">
                <template
                  v-for="(part, idx) in splitHighlight(item.node.label)"
                  :key="idx"
                >
                  <mark
                    v-if="part.match"
                    class="rounded bg-primary/15 px-0.5 text-primary font-medium"
                  >{{ part.text }}</mark>
                  <template v-else>{{ part.text }}</template>
                </template>
              </span>
            </span>
            <UIcon
              v-if="modelValue === item.node.value"
              name="i-lucide-check"
              class="size-3.5 shrink-0 text-primary"
            />
          </div>
        </div>
      </div>
    </template>
  </UPopover>
</template>
