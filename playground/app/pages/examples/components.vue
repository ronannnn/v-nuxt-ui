<script setup lang="ts">
import * as z from 'zod'
import type { NavigationMenuItem } from '@nuxt/ui'
import type {
  AsyncSelectCombinedValue,
  DateShortcut,

  VFormFieldProps
} from '#v/types'
import type { DateValue } from 'reka-ui'
import { today, getLocalTimeZone } from '@internationalized/date'
import { rowsToCSV, createDirtyPatch } from '#v/infra/query'

definePageMeta({ layout: 'examples' })
const { text } = useLibraryLocale()
const toast = useToast()
const route = useRoute()
const router = useRouter()
const validTabs = ['form', 'customs', 'wms', 'selection', 'display', 'utils', 'enterprise'] as const
const initialQueryTab = typeof route.query.tab === 'string' && (validTabs as readonly string[]).includes(route.query.tab)
  ? route.query.tab
  : 'form'
const tab = ref(initialQueryTab)

watch(() => route.query.tab, (nextTab) => {
  if (typeof nextTab === 'string' && (validTabs as readonly string[]).includes(nextTab) && nextTab !== tab.value) {
    tab.value = nextTab
  }
})

function selectTab(next: typeof validTabs[number]) {
  tab.value = next
  void router.replace({ query: next === 'form' ? {} : { ...route.query, tab: next } })
}

const tabNavItems = computed<NavigationMenuItem[]>(() => [
  {
    label: text('声明式表单', 'Schema forms'),
    icon: 'i-lucide-text-cursor-input',
    active: tab.value === 'form',
    onSelect: () => selectTab('form')
  },
  {
    label: text('海关报关单', 'Customs declaration'),
    icon: 'i-lucide-ship',
    active: tab.value === 'customs',
    onSelect: () => selectTab('customs')
  },
  {
    label: text('WMS 入库单', 'WMS inbound'),
    icon: 'i-lucide-warehouse',
    active: tab.value === 'wms',
    onSelect: () => selectTab('wms')
  },
  {
    label: text('选择与日期', 'Selection & dates'),
    icon: 'i-lucide-calendar-days',
    active: tab.value === 'selection',
    onSelect: () => selectTab('selection')
  },
  {
    label: text('展示与反馈', 'Display & feedback'),
    icon: 'i-lucide-panels-top-left',
    active: tab.value === 'display',
    onSelect: () => selectTab('display')
  },
  {
    label: text('工具与接口', 'Utilities & API'),
    icon: 'i-lucide-braces',
    active: tab.value === 'utils',
    onSelect: () => selectTab('utils')
  },
  {
    label: text('企业级扩展', 'Enterprise suite'),
    icon: 'i-lucide-layers',
    active: tab.value === 'enterprise',
    onSelect: () => selectTab('enterprise')
  }
])
const model = ref<Record<string, any>>({
  name: '',
  email: '',
  password: '',
  budget: 10000,
  enabled: true,
  mode: 'team',
  skills: 'Vue',
  notes: '',
  tags: 'Nuxt,Vue',
  hosts: [{ host: 'localhost', port: '3000' }],
  rate: '9.5',
  date: null
})
const submitted = ref<Record<string, any>>()
const submitting = ref(false)
const fields = computed<VFormFieldProps[]>(() => [
  {
    type: 'separator',
    separatorLabel: text('基本资料', 'Basic information'),
    colSpan: '24'
  },
  {
    type: 'input',
    name: 'name',
    label: text('项目名称', 'Project name'),
    placeholder: text('输入项目名称', 'Enter a project name'),
    required: true,
    colSpan: '24 md:12'
  },
  {
    type: 'input',
    name: 'email',
    label: text('联系邮箱', 'Contact email'),
    zodType: z.email(text('请输入有效邮箱', 'Enter a valid email')),
    required: true,
    colSpan: '24 md:12'
  },
  {
    type: 'input-pwd',
    name: 'password',
    label: text('访问密码', 'Access password'),
    zodType: z.string().min(8, text('至少 8 个字符', 'At least 8 characters')),
    required: true,
    colSpan: '24 md:12'
  },
  {
    type: 'input-number',
    name: 'budget',
    label: text('项目预算', 'Budget'),
    required: true,
    zodType: z.number().min(0),
    colSpan: '24 md:12'
  },
  {
    type: 'select',
    name: 'mode',
    label: text('协作模式', 'Collaboration mode'),
    items: [
      { label: text('个人', 'Personal'), value: 'personal' },
      { label: text('团队', 'Team'), value: 'team' }
    ],
    colSpan: '24 md:12'
  },
  {
    type: 'multiple-select-string',
    name: 'skills',
    label: text('技术栈', 'Technology stack'),
    items: ['Nuxt', 'Vue', 'Go', 'TypeScript', 'PostgreSQL'],
    colSpan: '24 md:12'
  },
  {
    type: 'input-string-number',
    name: 'rate',
    label: text('折扣率', 'Discount'),
    trailingString: '%',
    colSpan: '24 md:12'
  },
  {
    type: 'date-picker',
    name: 'date',
    label: text('交付日期', 'Delivery date'),
    colSpan: '24 md:12'
  },
  {
    type: 'dynamic-input',
    name: 'tags',
    label: text('项目标签', 'Project tags'),
    delimiter: ',',
    colSpan: '24'
  },
  {
    type: 'dynamic-input-object',
    name: 'hosts',
    label: text('环境配置', 'Environments'),
    objectFields: [
      { key: 'host', label: text('主机', 'Host') },
      { key: 'port', label: text('端口', 'Port') }
    ],
    colSpan: '24'
  },
  {
    type: 'textarea',
    name: 'notes',
    label: text('项目说明', 'Project notes'),
    colSpan: '24'
  },
  {
    type: 'switch',
    name: 'enabled',
    label: text('启用项目', 'Enable project'),
    colSpan: '24'
  }
])
async function submit() {
  submitting.value = true
  await nextTick()
  const { password: _password, ...safe } = model.value
  submitted.value = JSON.parse(JSON.stringify(safe))
  submitting.value = false
  toast.add({
    title: text('表单校验通过', 'Form validated'),
    description: text(
      '这是本地演示，未提交到真实服务。',
      'Local demonstration. No real service was contacted.'
    ),
    color: 'success'
  })
}
const selected = ref<AsyncSelectCombinedValue>({ values: [], extraModels: [] })
const selectedTree = ref<AsyncSelectCombinedValue>({
  values: [],
  extraModels: []
})
const workspace = useWorkspace()
const date = ref<DateValue>()
const range = ref<any>({
  start: today(getLocalTimeZone()),
  end: today(getLocalTimeZone()).add({ days: 7 })
})
const shortcuts = computed<DateShortcut[]>(() => [
  { label: text('今天', 'Today'), dateFn: () => today(getLocalTimeZone()) },
  {
    label: text('一周后', 'Next week'),
    dateFn: () => today(getLocalTimeZone()).add({ days: 7 })
  }
])
const confirmCount = ref(0)
const busy = ref(false)
const progress = ref(64)
const watermark = ref(true)
const tool = ref('patch')
const toolResult = ref('')
const cronExpr = ref('0 9 * * 1')
const importModalOpen = ref(false)
const historyDrawerOpen = ref(false)
const conflictDialogOpen = ref(false)
const stepModel = ref({ projectName: 'V-Nuxt-UI v0.4', owner: 'admin@example.com', env: 'production', quota: 20, remark: '' })
const stepItems = computed(() => [
  {
    title: text('基础信息', 'Basic info'),
    description: text('设置项目名称与负责人', 'Set project name and owner'),
    fields: [
      { type: 'input' as const, name: 'projectName', label: text('项目名称', 'Project name'), required: true, colSpan: '24 md:12' },
      { type: 'input' as const, name: 'owner', label: text('负责人邮箱', 'Owner email'), required: true, colSpan: '24 md:12' }
    ]
  },
  {
    title: text('部署环境', 'Environment'),
    description: text('选择发布目标环境与配额', 'Choose deployment target & quota'),
    fields: [
      {
        type: 'select' as const,
        name: 'env',
        label: text('目标环境', 'Target environment'),
        items: [
          { label: 'Production', value: 'production' },
          { label: 'Staging', value: 'staging' }
        ],
        colSpan: '24 md:12'
      },
      { type: 'input-number' as const, name: 'quota', label: text('并发配额', 'Concurrency quota'), colSpan: '24 md:12' }
    ]
  },
  {
    title: text('确认提交', 'Review & submit'),
    description: text('补充发布说明并完成创建', 'Add release notes to finish'),
    fields: [
      { type: 'textarea' as const, name: 'remark', label: text('发布备注', 'Release notes'), colSpan: '24' }
    ]
  }
])
const demoHistoryEntries = [
  {
    id: 2,
    tableName: 'orders',
    rowId: 101,
    operation: 'update',
    actorName: 'Demo Admin',
    version: 2,
    createdAt: '2026-11-22T10:30:00Z',
    changes: {
      status: { before: 'pending', after: 'active' },
      amount: { before: 12000, after: 15800 }
    }
  },
  {
    id: 1,
    tableName: 'orders',
    rowId: 101,
    operation: 'create',
    actorName: 'Demo Admin',
    version: 1,
    createdAt: '2026-11-20T08:00:00Z'
  }
]
async function runTool() {
  if (tool.value === 'patch')
    toolResult.value = JSON.stringify(
      createDirtyPatch(
        { enabled: true, amount: 100, notes: 'old' },
        { enabled: false, amount: 0, notes: null },
        ['enabled', 'amount', 'notes']
      ),
      null,
      2
    )
  else if (tool.value === 'csv')
    toolResult.value = rowsToCSV(
      [
        { name: 'Nuxt, Vue', amount: 0 },
        { name: '=SUM(A1)', amount: 12 }
      ],
      ['name', 'amount']
    )
  else {
    busy.value = true
    try {
      const result = await workspace
        .resource('users')
        .query({
          fields: ['id', 'nickname', 'version'],
          page: { size: 3 },
          includeTotal: true
        })
      toolResult.value = JSON.stringify(result, null, 2)
    } catch (e) {
      toolResult.value = (e as Error).message
    } finally {
      busy.value = false
    }
  }
}
</script>

<template>
  <div class="flex flex-1 flex-col">
    <ProPageToolbar :items="tabNavItems" sticky>
      <template #right>
        <UButton
          to="/docs/components"
          size="xs"
          color="neutral"
          variant="outline"
          icon="i-lucide-book-open"
          :label="text('全部组件文档', 'Component reference')"
        />
      </template>
    </ProPageToolbar>

    <div class="dashboard-page">
      <div v-if="tab === 'form'" class="grid items-start gap-6 xl:grid-cols-3">
        <ProAnalyticsPanel
          class="xl:col-span-2"
          :title="text('创建协作项目', 'Create a project')"
          :description="text('ProForm · 声明式字段、响应式布局、Zod 校验', 'ProForm · Declarative fields, responsive layout and Zod validation')"
        >
          <div class="px-6 pb-6">
            <ProForm
              v-model="model"
              :fields="fields"
              :form-props="{ id: 'showcase-form' }"
              @submit="submit"
            />
            <div class="mt-6 flex justify-end">
              <UButton
                type="submit"
                form="showcase-form"
                :loading="submitting"
                icon="i-lucide-check"
                :label="text('校验并提交', 'Validate & submit')"
              />
            </div>
          </div>
        </ProAnalyticsPanel>
        <ProAnalyticsPanel
          :title="text('提交结果', 'Submission result')"
          :description="text('密码不会出现在结果中。', 'Passwords are excluded from this preview.')"
        >
          <ProScrollArea
            v-if="submitted"
            viewport-class="max-h-[600px]"
          >
            <pre class="p-5 pt-0 text-xs leading-6">{{ JSON.stringify(submitted, null, 2) }}</pre>
          </ProScrollArea>
          <UEmpty
            v-else
            :title="text('等待提交', 'Awaiting submission')"
            :description="
              text(
                '填写左侧表单并通过校验。',
                'Complete the form and validate your input.'
              )
            "
            icon="i-lucide-file-check-2"
            class="py-14"
          />
        </ProAnalyticsPanel>
      </div>
      <FormsCustomsDeclarationForm v-else-if="tab === 'customs'" />
      <FormsWmsInboundForm v-else-if="tab === 'wms'" />
      <div
        v-else-if="tab === 'selection'"
        class="grid items-start gap-6 lg:grid-cols-2"
      >
        <ProAnalyticsPanel
          :title="text('异步成员选择', 'Async member selection')"
          :description="text('ProAsyncSelect · 支持搜索与多选', 'ProAsyncSelect · Search and multiple selection')"
        >
          <div class="space-y-4 px-6 pb-6">
            <ProAsyncSelect
              v-model="selected"
              :source="workspace.resource('users')"
              :search-fields="['nickname', 'username']"
              label-field="nickname"
              value-field="id"
              multiple
              :placeholder="
                text('搜索并选择团队成员', 'Search and select team members')
              "
            />
            <p class="text-xs text-muted">
              {{ text("已选 ID", "Selected IDs") }}: {{ selected.values }}
            </p>
          </div>
        </ProAnalyticsPanel>
        <ProAnalyticsPanel
          :title="text('异步组织树', 'Async organization tree')"
          description="ProAsyncTreeSelect"
        >
          <div class="space-y-4 px-6 pb-6">
            <ProAsyncTreeSelect
              v-model="selectedTree"
              :source="workspace.resource('departments')"
              :search-fields="['name']"
              label-field="name"
              value-field="id"
              multiple
              :placeholder="text('选择组织', 'Select organizations')"
            />
            <p class="text-xs text-muted">
              {{ text("已选 ID", "Selected IDs") }}: {{ selectedTree.values }}
            </p>
          </div>
        </ProAnalyticsPanel>
        <ProAnalyticsPanel
          :title="text('日期选择', 'Date picker')"
          :description="text('ProDatePicker · 输入校验与快捷日期', 'ProDatePicker · Input validation and date shortcuts')"
        >
          <div class="px-6 pb-6">
            <ProDatePicker
              v-model="date"
              :shortcuts="shortcuts"
              :placeholder="text('选择日期', 'Select a date')"
            />
          </div>
        </ProAnalyticsPanel>
        <ProAnalyticsPanel
          :title="text('日期范围', 'Date range')"
          description="ProDatePicker · Range"
        >
          <div class="px-6 pb-6">
            <ProDatePicker v-model="range" range />
          </div>
        </ProAnalyticsPanel>
      </div>
      <div
        v-else-if="tab === 'display'"
        class="grid items-start gap-6 lg:grid-cols-2"
      >
        <ProAnalyticsPanel
          :title="text('操作与确认', 'Actions & confirmation')"
          :description="text('按钮状态、二次确认与消息反馈', 'Button states, confirmation and feedback')"
        >
          <div class="flex flex-wrap items-center gap-3 px-6 pb-6">
            <ProButtonConfirm
              :button="{
                label: text('确认操作', 'Confirm action'),
                icon: 'i-lucide-check-check',
                variant: 'outline'
              }"
              :confirm-button="{
                label: text('再次点击确认', 'Click again to confirm')
              }"
              :complete-button="{ label: text('已完成', 'Completed') }"
              @confirm="confirmCount++"
            /><UBadge color="neutral" variant="subtle">
              {{ text("已确认", "Confirmed") }} {{ confirmCount }}
            </UBadge><UButton
              color="success"
              variant="soft"
              :label="text('成功消息', 'Success toast')"
              @click="
                toast.add({
                  title: text('操作成功', 'Action completed'),
                  color: 'success'
                })
              "
            /><UButton
              color="error"
              variant="soft"
              :label="text('错误消息', 'Error toast')"
              @click="
                toast.add({
                  title: text(
                    '演示错误，请重试',
                    'Demo error. Please try again.'
                  ),
                  color: 'error'
                })
              "
            />
          </div>
        </ProAnalyticsPanel>
        <ProAnalyticsPanel
          :title="text('进度与状态', 'Progress & status')"
          description="ProCircleProgress · UProgress · UBadge"
        >
          <div class="space-y-5 px-6 pb-6">
            <div class="flex items-center gap-6">
              <ProCircleProgress
                :text="`${progress}%`"
                :arcs="[{ percent: progress, color: 'primary' }]"
                class="size-20"
              />
              <div class="flex-1 space-y-3">
                <USlider
                  v-model="progress"
                  :min="0"
                  :max="100"
                  :aria-label="text('调整进度', 'Adjust progress')"
                /><UProgress :model-value="progress" />
              </div>
            </div>
            <div class="flex flex-wrap gap-2">
              <UBadge
                v-for="color in [
                  'primary',
                  'success',
                  'warning',
                  'error',
                  'info',
                  'neutral'
                ] as const"
                :key="color"
                :color="color"
                variant="subtle"
              >
                {{ color }}
              </UBadge>
            </div>
          </div>
        </ProAnalyticsPanel>
        <ProAnalyticsPanel
          :title="text('截断与提示', 'Truncation & tooltips')"
          description="ProTruncateTooltip · UTooltip"
        >
          <div class="space-y-4 px-6 pb-6">
            <ProTruncateTooltip
              :text="
                text(
                  '这是一段较长的业务描述，鼠标悬停可以查看完整内容。',
                  'A longer business description. Hover to read its complete content in a tooltip.'
                )
              "
              class="max-w-64"
            /><UTooltip
              :text="
                text(
                  '操作提示支持键盘焦点',
                  'Hints also appear on keyboard focus'
                )
              "
            >
              <UButton
                color="neutral"
                variant="outline"
                icon="i-lucide-info"
                :label="text('查看提示', 'Show tooltip')"
              />
            </UTooltip>
          </div>
        </ProAnalyticsPanel>
        <ProAnalyticsPanel
          :title="text('空状态', 'Empty state')"
          description="UEmpty"
        >
          <UEmpty
            :title="text('还没有项目', 'No projects yet')"
            :description="
              text(
                '创建第一个项目，开始团队协作。',
                'Create your first project to start collaborating.'
              )
            "
            icon="i-lucide-folder-plus"
            :actions="[
              {
                label: text('创建项目', 'Create project'),
                onClick: () => (tab = 'form')
              }
            ]"
            class="pb-8"
          />
        </ProAnalyticsPanel>
        <ProAnalyticsPanel
          class="lg:col-span-2"
          :title="text('内容水印', 'Content watermark')"
          description="ProWatermark · ProScrollArea"
        >
          <template #actions>
            <USwitch
              v-model="watermark"
              :label="text('显示水印', 'Show watermark')"
            />
          </template>
          <div class="relative h-52">
            <ProWatermark
              :text="['V Nuxt UI', 'Mock Workspace']"
              :disabled="!watermark"
            /><ProScrollArea class="h-full">
              <div class="space-y-3 px-6 pb-6">
                <p v-for="i in 12" :key="i" class="text-sm text-muted">
                  {{ text("受控内容区域示例", "Controlled content area") }}
                  {{ i }} ·
                  {{
                    text(
                      "水印随明暗主题变化，内容可以正常滚动与操作。",
                      "The watermark follows your theme while content remains scrollable and interactive."
                    )
                  }}
                </p>
              </div>
            </ProScrollArea>
          </div>
        </ProAnalyticsPanel>
      </div>
      <ProAnalyticsPanel
        v-else-if="tab === 'utils'"
        :title="text('工具函数与 API', 'Utilities & API')"
        :description="text('实际执行库内工具并检查返回值。', 'Run library utilities and inspect their actual output.')"
      >
        <div class="space-y-5 px-6 pb-6">
          <div class="flex flex-wrap gap-3">
            <USelect
              v-model="tool"
              :items="[
                {
                  label: text(
                    '增量更新 · 保留 false / 0 / null',
                    'Dirty patch · Preserve false / 0 / null'
                  ),
                  value: 'patch'
                },
                {
                  label: text(
                    'CSV 转义与公式防护',
                    'CSV escaping & formula protection'
                  ),
                  value: 'csv'
                },
                {
                  label: text('查询 Mock API', 'Query the Mock API'),
                  value: 'api'
                }
              ]"
              :aria-label="text('选择工具', 'Select a utility')"
              class="min-w-0 flex-1 sm:min-w-64 sm:flex-none"
            /><UButton
              icon="i-lucide-play"
              :loading="busy"
              :label="text('运行', 'Run')"
              @click="runTool"
            />
          </div>
          <ProScrollArea
            class="rounded-lg bg-elevated"
            viewport-class="min-h-48 max-h-96"
          >
            <pre class="p-5 text-xs leading-6">{{
            toolResult
            || text("选择工具后点击运行。", "Choose a utility, then click Run.")
            }}</pre>
          </ProScrollArea>
          <div class="flex flex-wrap gap-3">
            <UButton
              to="/docs/composables"
              color="neutral"
              variant="link"
              :label="text('Composables 文档', 'Composables reference')"
            /><UButton
              to="/docs/composables/utilities"
              color="neutral"
              variant="link"
              :label="text('Utils 文档', 'Utilities reference')"
            /><UButton
              to="/examples/manage/users"
              color="neutral"
              variant="link"
              :label="text('用户管理', 'User management')"
            />
          </div>
        </div>
      </ProAnalyticsPanel>
      <div v-else class="grid items-start gap-6 lg:grid-cols-2">
        <ProAnalyticsPanel
          :title="text('分步向导表单', 'Multi-step form')"
          description="ProStepForm · UStepper + ProForm"
        >
          <div class="px-6 pb-6">
            <ProStepForm
              v-model="stepModel"
              :steps="stepItems"
              @submit="() => toast.add({ title: text('分步表单已提交', 'Step form submitted'), color: 'success' })"
            />
          </div>
        </ProAnalyticsPanel>
        <ProAnalyticsPanel
          :title="text('可视化 Cron 表达式', 'Cron expression builder')"
          description="ProCronInput"
        >
          <div class="px-6 pb-6">
            <ProCronInput v-model="cronExpr" />
          </div>
        </ProAnalyticsPanel>
        <ProAnalyticsPanel
          :title="text('JSON 差异对比查看器', 'JSON diff viewer')"
          description="ProJsonViewer"
        >
          <div class="px-6 pb-6">
            <ProJsonViewer
              :old-value="{ version: 1, status: 'pending', amount: 12000 }"
              :new-value="{ version: 2, status: 'active', amount: 15800 }"
            />
          </div>
        </ProAnalyticsPanel>
        <ProAnalyticsPanel
          :title="text('审计历史、批量导入与版本冲突', 'Audit history, batch import & 409 conflict')"
          description="ProRowHistoryDrawer · ProImportModal · ProVersionConflictDialog"
        >
          <div class="flex flex-wrap gap-3 px-6 pb-6">
            <UButton
              color="neutral"
              variant="outline"
              icon="i-lucide-history"
              :label="text('查看行变更历史', 'Open row history')"
              @click="historyDrawerOpen = true"
            />
            <UButton
              color="neutral"
              variant="outline"
              icon="i-lucide-upload"
              :label="text('CSV 批量导入', 'CSV batch import')"
              @click="importModalOpen = true"
            />
            <UButton
              color="warning"
              variant="soft"
              icon="i-lucide-git-compare"
              :label="text('模拟 409 版本冲突', 'Simulate 409 conflict')"
              @click="conflictDialogOpen = true"
            />
          </div>
          <ProRowHistoryDrawer
            v-model:open="historyDrawerOpen"
            :entries="demoHistoryEntries"
            :field-labels="{ status: text('状态', 'Status'), amount: text('金额', 'Amount') }"
          />
          <ProImportModal
            v-model:open="importModalOpen"
            :columns="[
              { key: 'name', label: text('名称', 'Name'), required: true },
              { key: 'email', label: text('邮箱', 'Email') }
            ]"
            :on-import="async (rows) => { toast.add({ title: text(`成功导入 ${rows.length} 条`, `Imported ${rows.length} rows`), color: 'success' }) }"
          />
          <ProVersionConflictDialog
            v-model:open="conflictDialogOpen"
            :local-draft="{ version: 1, status: 'active', amount: 16800 }"
            :remote-row="{ version: 2, status: 'inactive', amount: 15000 }"
            :field-labels="{ status: text('状态', 'Status'), amount: text('金额', 'Amount') }"
            @use-remote="conflictDialogOpen = false"
            @overwrite-remote="conflictDialogOpen = false"
          />
        </ProAnalyticsPanel>
      </div>
    </div>
  </div>
</template>
