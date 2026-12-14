<script setup lang="ts">
import { computed } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

export interface QuickFilterTab {
  value: string
  label: string
  count?: number
  icon?: string
}

export interface QuickFilterFacetOption {
  label: string
  value: string | number | boolean
}

export interface QuickFilterFacet {
  key: string
  label: string
  icon?: string
  multiple?: boolean
  options: QuickFilterFacetOption[]
}

const props = withDefaults(defineProps<{
  tabs?: QuickFilterTab[]
  facets?: QuickFilterFacet[]
  searchable?: boolean
  searchPlaceholder?: string
}>(), {
  tabs: undefined,
  facets: undefined,
  searchable: false,
  searchPlaceholder: undefined
})

const emit = defineEmits<{
  reset: []
}>()

const activeTab = defineModel<string>('activeTab', { default: 'all' })
const filters = defineModel<Record<string, any>>('filters', { default: () => ({}) })
const search = defineModel<string>('search', { default: '' })

const { text } = useLibraryLocale()

function isSelected(facet: QuickFilterFacet, val: QuickFilterFacetOption['value']): boolean {
  const current = filters.value[facet.key]
  if (facet.multiple) {
    return Array.isArray(current) && current.includes(val)
  }
  return current === val
}

function toggleOption(facet: QuickFilterFacet, val: QuickFilterFacetOption['value']) {
  const rest = Object.fromEntries(Object.entries(filters.value).filter(([k]) => k !== facet.key))
  if (facet.multiple) {
    const prev = filters.value[facet.key]
    const arr = Array.isArray(prev) ? [...prev] : []
    const idx = arr.indexOf(val)
    if (idx >= 0) arr.splice(idx, 1)
    else arr.push(val)
    filters.value = arr.length ? { ...rest, [facet.key]: arr } : rest
  } else if (filters.value[facet.key] === val) {
    filters.value = rest
  } else {
    filters.value = { ...rest, [facet.key]: val }
  }
}

function clearFacet(key: string) {
  filters.value = Object.fromEntries(Object.entries(filters.value).filter(([k]) => k !== key))
}

function facetBadge(facet: QuickFilterFacet): string | undefined {
  const current = filters.value[facet.key]
  if (facet.multiple) {
    if (!Array.isArray(current) || !current.length) return undefined
    if (current.length === 1) {
      return facet.options.find(opt => opt.value === current[0])?.label ?? String(current[0])
    }
    return String(current.length)
  }
  if (current === undefined || current === null || current === '') return undefined
  return facet.options.find(opt => opt.value === current)?.label ?? String(current)
}

const activeFacetCount = computed(() =>
  Object.values(filters.value).filter((val) => {
    if (Array.isArray(val)) return val.length > 0
    return val !== undefined && val !== null && val !== ''
  }).length
)

const hasAnyActive = computed(() =>
  activeFacetCount.value > 0
  || Boolean(search.value.trim())
  || (props.tabs?.length ? activeTab.value !== props.tabs[0]?.value : false)
)

function resetAll() {
  filters.value = {}
  search.value = ''
  if (props.tabs?.length && props.tabs[0]) {
    activeTab.value = props.tabs[0].value
  }
  emit('reset')
}
</script>

<template>
  <div class="flex flex-wrap items-center justify-between gap-2">
    <div class="flex min-w-0 flex-wrap items-center gap-1.5">
      <div
        v-if="tabs?.length"
        class="inline-flex flex-wrap items-center gap-0.5 rounded-lg bg-muted/60 p-0.5"
      >
        <button
          v-for="tab in tabs"
          :key="tab.value"
          type="button"
          class="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors"
          :class="activeTab === tab.value
            ? 'bg-default text-highlighted shadow-2xs ring-1 ring-default/70'
            : 'text-muted hover:text-highlighted'"
          @click="activeTab = tab.value"
        >
          <UIcon
            v-if="tab.icon"
            :name="tab.icon"
            class="size-3.5"
            :class="activeTab === tab.value ? 'text-primary' : 'text-dimmed'"
          />
          <span>{{ tab.label }}</span>
          <span
            v-if="tab.count !== undefined"
            class="font-mono text-[11px] tabular-nums"
            :class="activeTab === tab.value ? 'text-primary' : 'text-dimmed'"
          >
            {{ tab.count }}
          </span>
        </button>
      </div>

      <UPopover
        v-for="facet in facets"
        :key="facet.key"
        :content="{ align: 'start', side: 'bottom', sideOffset: 6 }"
      >
        <UButton
          size="xs"
          :color="facetBadge(facet) ? 'primary' : 'neutral'"
          :variant="facetBadge(facet) ? 'soft' : 'outline'"
          :icon="facet.icon ?? 'i-lucide-list-filter'"
          trailing-icon="i-lucide-chevron-down"
          :label="facet.label"
        >
          <template v-if="facetBadge(facet)" #trailing>
            <UBadge
              :label="facetBadge(facet)"
              color="primary"
              variant="solid"
              size="xs"
              class="ms-0.5"
            />
          </template>
        </UButton>

        <template #content>
          <div class="w-52 p-1.5">
            <ul class="space-y-0.5">
              <li
                v-for="opt in facet.options"
                :key="String(opt.value)"
              >
                <button
                  type="button"
                  class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-muted/70"
                  :class="isSelected(facet, opt.value) ? 'bg-primary/8 font-medium text-primary' : 'text-default'"
                  @click="toggleOption(facet, opt.value)"
                >
                  <span class="truncate">{{ opt.label }}</span>
                  <UIcon
                    v-if="isSelected(facet, opt.value)"
                    name="i-lucide-check"
                    class="size-3.5 shrink-0 text-primary"
                  />
                </button>
              </li>
            </ul>
            <div
              v-if="facetBadge(facet)"
              class="mt-1.5 border-t border-default pt-1.5"
            >
              <UButton
                size="xs"
                block
                color="neutral"
                variant="ghost"
                :label="text('清除此筛选项', 'Clear filter')"
                @click="clearFacet(facet.key)"
              />
            </div>
          </div>
        </template>
      </UPopover>

      <UInput
        v-if="searchable"
        v-model="search"
        size="xs"
        icon="i-lucide-search"
        :placeholder="searchPlaceholder ?? text('快速检索...', 'Quick search...')"
        class="w-44"
      >
        <template v-if="search" #trailing>
          <UButton
            size="xs"
            color="neutral"
            variant="ghost"
            square
            icon="i-lucide-x"
            @click="search = ''"
          />
        </template>
      </UInput>

      <UButton
        v-if="hasAnyActive"
        size="xs"
        color="neutral"
        variant="ghost"
        icon="i-lucide-rotate-ccw"
        :label="text('重置', 'Reset')"
        @click="resetAll"
      />
    </div>

    <div
      v-if="$slots.right"
      class="flex shrink-0 items-center gap-1.5"
    >
      <slot name="right" />
    </div>
  </div>
</template>
