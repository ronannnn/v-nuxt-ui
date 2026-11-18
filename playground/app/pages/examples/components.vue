<script setup lang="ts">
import * as z from 'zod'
import { ref as vueRef } from 'vue'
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
const tab = ref('form')
const tabs = computed(() => [
  {
    label: text('声明式表单', 'Schema forms'),
    value: 'form',
    icon: 'i-lucide-text-cursor-input'
  },
  {
    label: text('选择与日期', 'Selection & dates'),
    value: 'selection',
    icon: 'i-lucide-calendar-days'
  },
  {
    label: text('展示与反馈', 'Display & feedback'),
    value: 'display',
    icon: 'i-lucide-panels-top-left'
  },
  {
    label: text('工具与接口', 'Utilities & API'),
    value: 'utils',
    icon: 'i-lucide-braces'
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
const listAdapter = (resource: string) => async (query: any) => {
  try {
    const search
      = query.whereQuery?.groups?.[0]?.items ?? query.whereQuery?.items ?? []
    const result = await workspace
      .resource(resource)
      .query({
        filter: search.length
          ? {
              or: search
                .filter((f: any) => f.value != null && f.value !== '')
                .map((f: any) => ({
                  field: f.field,
                  op: 'contains',
                  value: f.value
                }))
            }
          : undefined,
        page: { size: 100 }
      })
    return {
      data: vueRef({
        error: null,
        data: {
          list: result.items,
          total: result.total ?? result.items.length,
          pageNum: 1,
          pageSize: 100
        }
      })
    }
  } catch (error) {
    return { data: vueRef({ error: error as Error, data: null }) }
  }
}
const usersList = listAdapter('users')
const departmentsList = listAdapter('departments')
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
  <div class="dashboard-page">
    <ProPageHeader
      :title="text('表单与组件', 'Forms & components')"
      :description="
        text(
          '在真实交互中体验组件、composables 和工具函数。',
          'Explore components, composables and utilities through working interactions.'
        )
      "
    >
      <UButton
        to="/docs/components"
        color="neutral"
        variant="outline"
        icon="i-lucide-book-open"
        :label="text('全部组件文档', 'Component reference')"
      />
    </ProPageHeader>
    <UTabs
      v-model="tab"
      :items="tabs"
      :content="false"
      variant="link"
      :ui="{ list: 'justify-start overflow-x-auto', trigger: 'shrink-0' }"
    />
    <div v-if="tab === 'form'" class="grid items-start gap-6 xl:grid-cols-3">
      <section class="dashboard-panel xl:col-span-2">
        <div class="dashboard-panel-heading">
          <div>
            <h2>{{ text("创建协作项目", "Create a project") }}</h2>
            <p>
              {{
                text(
                  "ProForm · 声明式字段、响应式布局、Zod 校验",
                  "ProForm · Declarative fields, responsive layout and Zod validation"
                )
              }}
            </p>
          </div>
        </div>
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
      </section>
      <section class="dashboard-panel">
        <div class="dashboard-panel-heading">
          <div>
            <h2>{{ text("提交结果", "Submission result") }}</h2>
            <p>
              {{
                text(
                  "密码不会出现在结果中。",
                  "Passwords are excluded from this preview."
                )
              }}
            </p>
          </div>
        </div>
        <pre
          v-if="submitted"
          class="max-h-[600px] overflow-auto p-5 pt-0 text-xs leading-6"
        >{{ JSON.stringify(submitted, null, 2) }}</pre>
        <ProEmpty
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
      </section>
    </div>
    <div
      v-else-if="tab === 'selection'"
      class="grid items-start gap-6 lg:grid-cols-2"
    >
      <section class="dashboard-panel">
        <div class="dashboard-panel-heading">
          <div>
            <h2>{{ text("异步成员选择", "Async member selection") }}</h2>
            <p>
              {{
                text(
                  "ProAsyncSelect · 支持搜索与多选",
                  "ProAsyncSelect · Search and multiple selection"
                )
              }}
            </p>
          </div>
        </div>
        <div class="space-y-4 px-6 pb-6">
          <ProAsyncSelect
            v-model="selected"
            :list-api="usersList"
            :like-search-fields="['nickname', 'username']"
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
      </section>
      <section class="dashboard-panel">
        <div class="dashboard-panel-heading">
          <div>
            <h2>{{ text("异步组织树", "Async organization tree") }}</h2>
            <p>ProAsyncTreeSelect</p>
          </div>
        </div>
        <div class="space-y-4 px-6 pb-6">
          <ProAsyncTreeSelect
            v-model="selectedTree"
            :list-api="departmentsList"
            :like-search-fields="['name']"
            label-field="name"
            value-field="id"
            multiple
            :placeholder="text('选择组织', 'Select organizations')"
          />
          <p class="text-xs text-muted">
            {{ text("已选 ID", "Selected IDs") }}: {{ selectedTree.values }}
          </p>
        </div>
      </section>
      <section class="dashboard-panel">
        <div class="dashboard-panel-heading">
          <div>
            <h2>{{ text("日期选择", "Date picker") }}</h2>
            <p>
              {{
                text(
                  "ProDatePicker · 输入校验与快捷日期",
                  "ProDatePicker · Input validation and date shortcuts"
                )
              }}
            </p>
          </div>
        </div>
        <div class="px-6 pb-6">
          <ProDatePicker
            v-model="date"
            :shortcuts="shortcuts"
            :placeholder="text('选择日期', 'Select a date')"
          />
        </div>
      </section>
      <section class="dashboard-panel">
        <div class="dashboard-panel-heading">
          <div>
            <h2>{{ text("日期范围", "Date range") }}</h2>
            <p>ProDatePicker · Range</p>
          </div>
        </div>
        <div class="px-6 pb-6">
          <ProDatePicker v-model="range" range />
        </div>
      </section>
    </div>
    <div
      v-else-if="tab === 'display'"
      class="grid items-start gap-6 lg:grid-cols-2"
    >
      <section class="dashboard-panel">
        <div class="dashboard-panel-heading">
          <div>
            <h2>{{ text("操作与确认", "Actions & confirmation") }}</h2>
            <p>
              {{
                text(
                  "按钮状态、二次确认与消息反馈",
                  "Button states, confirmation and feedback"
                )
              }}
            </p>
          </div>
        </div>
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
      </section>
      <section class="dashboard-panel">
        <div class="dashboard-panel-heading">
          <div>
            <h2>{{ text("进度与状态", "Progress & status") }}</h2>
            <p>ProCircleProgress · UProgress · UBadge</p>
          </div>
        </div>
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
      </section>
      <section class="dashboard-panel">
        <div class="dashboard-panel-heading">
          <div>
            <h2>{{ text("截断与提示", "Truncation & tooltips") }}</h2>
            <p>ProTruncateTooltip · UTooltip</p>
          </div>
        </div>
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
      </section>
      <section class="dashboard-panel">
        <div class="dashboard-panel-heading">
          <div>
            <h2>{{ text("空状态", "Empty state") }}</h2>
            <p>ProEmpty</p>
          </div>
        </div>
        <ProEmpty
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
      </section>
      <section class="dashboard-panel lg:col-span-2">
        <div class="dashboard-panel-heading">
          <div>
            <h2>{{ text("内容水印", "Content watermark") }}</h2>
            <p>ProWatermark · ProScrollArea</p>
          </div>
          <USwitch
            v-model="watermark"
            :label="text('显示水印', 'Show watermark')"
          />
        </div>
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
      </section>
    </div>
    <section v-else class="dashboard-panel">
      <div class="dashboard-panel-heading">
        <div>
          <h2>{{ text("工具函数与 API", "Utilities & API") }}</h2>
          <p>
            {{
              text(
                "实际执行库内工具并检查返回值。",
                "Run library utilities and inspect their actual output."
              )
            }}
          </p>
        </div>
      </div>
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
            class="min-w-64"
          /><UButton
            icon="i-lucide-play"
            :loading="busy"
            :label="text('运行', 'Run')"
            @click="runTool"
          />
        </div>
        <pre
          class="min-h-48 overflow-auto rounded-lg bg-elevated p-5 text-xs leading-6"
        >{{
            toolResult
            || text("选择工具后点击运行。", "Choose a utility, then click Run.")
        }}</pre>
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
    </section>
  </div>
</template>
