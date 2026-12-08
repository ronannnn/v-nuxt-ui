<script setup lang="ts">
import type { NavigationMenuItem } from '@nuxt/ui'

definePageMeta({ layout: 'examples' })

const { text } = useLibraryLocale()
const theme = useTheme()
const route = useRoute()
const router = useRouter()

type ShowcaseTab = 'components' | 'forms' | 'table' | 'settings' | 'workspace'
const validTabs: readonly ShowcaseTab[] = ['components', 'forms', 'table', 'settings', 'workspace']

function normalizeQueryTab(raw: unknown): { tab: ShowcaseTab, form?: 'customs' | 'wms' | 'schema' | 'step' } {
  if (typeof raw !== 'string') return { tab: 'components' }
  if ((validTabs as readonly string[]).includes(raw)) return { tab: raw as ShowcaseTab }
  if (raw === 'form') return { tab: 'forms', form: 'schema' }
  if (raw === 'customs' || raw === 'wms') return { tab: 'forms', form: raw }
  if (raw === 'selection' || raw === 'display') return { tab: 'components' }
  if (raw === 'utils' || raw === 'enterprise' || raw === 'devtools') return { tab: 'table' }
  return { tab: 'components' }
}

const initial = normalizeQueryTab(route.query.tab)
const tab = ref<ShowcaseTab>(initial.tab)
const initialForm = ref<'customs' | 'wms' | 'schema' | 'step'>(initial.form ?? 'customs')

watch(() => route.query.tab, (next) => {
  const mapped = normalizeQueryTab(next)
  tab.value = mapped.tab
  if (mapped.form) initialForm.value = mapped.form
})

function selectTab(next: ShowcaseTab) {
  tab.value = next
  void router.replace({ query: next === 'components' ? {} : { ...route.query, tab: next } })
}

const tabNavItems = computed<NavigationMenuItem[]>(() => [
  {
    label: text('组件总览', 'Components'),
    icon: 'i-lucide-layout-grid',
    active: tab.value === 'components',
    onSelect: () => selectTab('components')
  },
  {
    label: text('复杂表单', 'Complex forms'),
    icon: 'i-lucide-file-spreadsheet',
    active: tab.value === 'forms',
    onSelect: () => selectTab('forms')
  },
  {
    label: text('复杂表格', 'Complex table'),
    icon: 'i-lucide-table-2',
    active: tab.value === 'table',
    onSelect: () => selectTab('table')
  },
  {
    label: text('复杂设置', 'Settings console'),
    icon: 'i-lucide-sliders-horizontal',
    active: tab.value === 'settings',
    onSelect: () => selectTab('settings')
  },
  {
    label: text('主从工作台', 'Master-detail'),
    icon: 'i-lucide-columns-2',
    active: tab.value === 'workspace',
    onSelect: () => selectTab('workspace')
  }
])
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden">
    <ProPageToolbar :items="tabNavItems" sticky>
      <template #right>
        <span class="hidden font-mono text-xs text-dimmed xl:inline">
          {{ text('同一套主题，全域一致', 'Same theme, every layout') }}
        </span>
        <UButton
          size="xs"
          color="primary"
          variant="soft"
          icon="i-lucide-palette"
          :label="text('调节主题', 'Theme')"
          @click="theme.editorOpen.value = true"
        />
        <UButton
          to="/docs/components"
          size="xs"
          color="neutral"
          variant="outline"
          icon="i-lucide-book-open"
          :label="text('组件文档', 'Docs')"
        />
      </template>
    </ProPageToolbar>

    <div class="flex min-h-0 flex-1 flex-col overflow-hidden">
      <ShowcaseComponentsBento v-if="tab === 'components'" />
      <ShowcaseComplexFormsPanel v-else-if="tab === 'forms'" :initial-form="initialForm" />
      <ShowcaseComplexTablePanel v-else-if="tab === 'table'" />
      <ShowcaseComplexSettingsPanel v-else-if="tab === 'settings'" />
      <ShowcaseMasterDetailWorkspace v-else />
    </div>
  </div>
</template>
