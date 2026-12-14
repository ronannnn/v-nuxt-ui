<script setup lang="ts">
import type { NavigationMenuItem } from '@nuxt/ui'

defineOptions({ name: 'ExamplesShowcasePage' })
definePageMeta({ layout: 'examples' })

const { text } = useLibraryLocale()
const theme = useTheme()
const route = useRoute()
const router = useRouter()

type ShowcaseTab = 'components' | 'forms' | 'table' | 'settings' | 'workspace' | 'status' | 'login'
const validTabs: readonly ShowcaseTab[] = ['components', 'forms', 'table', 'settings', 'workspace', 'status', 'login']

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
const initialSection = ref<string | undefined>(typeof route.query.section === 'string' ? route.query.section : undefined)

watch(() => [route.query.tab, route.query.section], ([nextTab, nextSection]) => {
  const mapped = normalizeQueryTab(nextTab)
  tab.value = mapped.tab
  if (mapped.form) initialForm.value = mapped.form
  if (typeof nextSection === 'string') initialSection.value = nextSection
})

function selectTab(next: ShowcaseTab) {
  tab.value = next
  void router.replace({ query: next === 'components' ? {} : { tab: next } })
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
  },
  {
    label: text('异常状态页', 'Status pages'),
    icon: 'i-lucide-triangle-alert',
    active: tab.value === 'status',
    onSelect: () => selectTab('status')
  },
  {
    label: text('登录页面', 'Login page'),
    icon: 'i-lucide-log-in',
    active: tab.value === 'login',
    onSelect: () => selectTab('login')
  }
])
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden">
    <ProPageToolbar :items="tabNavItems" sticky>
      <template #right>
        <UButton
          size="xs"
          color="primary"
          variant="soft"
          icon="i-lucide-palette"
          :label="text('调节主题', 'Theme')"
          @click="theme.editorOpen.value = true"
        />
      </template>
    </ProPageToolbar>

    <div class="flex min-h-0 flex-1 flex-col overflow-hidden">
      <ShowcaseComponentsBento v-if="tab === 'components'" />
      <ShowcaseComplexFormsPanel v-else-if="tab === 'forms'" :initial-form="initialForm" />
      <FreightOrdersView v-else-if="tab === 'table'" direction="import" />
      <ShowcaseComplexSettingsPanel v-else-if="tab === 'settings'" :initial-section="initialSection" />
      <ShowcaseMasterDetailWorkspace v-else-if="tab === 'workspace'" />
      <ShowcaseStatusPagesPanel v-else-if="tab === 'status'" />
      <ShowcaseLoginPagesPanel v-else />
    </div>
  </div>
</template>
