<script setup lang="ts">
import * as z from 'zod'
import type { VFormFieldProps } from '#v/types'

const props = withDefaults(defineProps<{
  initialForm?: 'customs' | 'wms' | 'schema' | 'step'
}>(), {
  initialForm: 'customs'
})

const { text } = useLibraryLocale()
const toast = useToast()
const activeForm = ref<'customs' | 'wms' | 'schema' | 'step'>(props.initialForm)

watch(() => props.initialForm, (val) => {
  if (val) activeForm.value = val
})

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

async function submitSchemaForm() {
  submitting.value = true
  await nextTick()
  const { password: _password, ...safe } = model.value
  submitted.value = JSON.parse(JSON.stringify(safe))
  submitting.value = false
  toast.add({
    title: text('表单校验通过', 'Form validated'),
    description: text('这是本地演示，未提交到真实服务。', 'Local demonstration. No real service was contacted.'),
    color: 'success'
  })
}

const stepModel = ref({
  preEntryNo: 'EXP-20261208-4920',
  declarePort: '2201 上海浦东机场海关',
  destinationCountry: '德国 (DEU)',
  tradeMode: '0110 一般贸易',
  tradeTerm: 'FOB',
  currency: 'USD',
  settlementMethod: '电汇 (T/T)',
  contractNo: 'CT-EXP-2026-108',
  departureDate: '2026-12-15',
  shipperName: '上海微芯智能制造股份有限公司',
  shipperCode: '91310115MA1K38920X',
  consigneeName: 'MUNICH SILICON AUTOMATION GMBH',
  brokerName: '中远海运报关代理有限公司',
  transportMode: 'sea',
  vesselVoyage: 'COSCO SHIPPING SOLAR / 082W',
  billNo: 'COSU6392018842',
  portPair: 'CNSHA 上海港 → DEHAM 汉堡港',
  containers: [
    { containerNo: 'CSNU8192045', spec: '40HQ' },
    { containerNo: 'TCNU5029183', spec: '20GP' }
  ],
  hsCodeName: '8542319000 · 高速工业控制器芯片',
  packagesCount: 48,
  grossWeight: 3860,
  netWeight: 3420,
  declaredValue: 328000,
  freight: 3200,
  insurance: 450,
  attachedDocs: '商业发票,装箱单,海运提单,原产地证 CO',
  taxRefundEligible: true,
  marks: 'N/M · HANDLE WITH CARE · MADE IN CHINA',
  declarantName: '陆沉舟',
  declarantNo: 'DEC-3101-88921',
  complianceConfirmed: true,
  finalNotes: '全部随附单证与商检放行回执已核对无误。'
})

const stepSubmitted = ref<Record<string, any> | null>(null)
const stepSubmitting = ref(false)

const stepCurrencyRate = computed<Record<string, number>>(() => ({
  USD: 7.24,
  EUR: 7.78,
  CNY: 1,
  GBP: 9.12
}))

const estimatedRmbValue = computed(() => {
  const rate = stepCurrencyRate.value[stepModel.value.currency] ?? 7.24
  return Math.round((Number(stepModel.value.declaredValue) || 0) * rate)
})

const estimatedTaxRebate = computed(() =>
  stepModel.value.taxRefundEligible ? Math.round(estimatedRmbValue.value * 0.13) : 0
)

const stepWeightValid = computed(() =>
  Number(stepModel.value.netWeight) <= Number(stepModel.value.grossWeight)
)

const stepItems = computed(() => [
  {
    title: text('单头与条款', 'Header & terms'),
    description: text('预录入号、口岸及成交币制', 'Filing metadata & Incoterms'),
    icon: 'i-lucide-file-text',
    fields: [
      { type: 'input' as const, name: 'preEntryNo', label: text('预录入编号', 'Pre-entry No.'), required: true, colSpan: '24 md:12 xl:8' },
      {
        type: 'select' as const,
        name: 'declarePort',
        label: text('申报地海关', 'Declaration port'),
        required: true,
        items: ['2201 上海浦东机场海关', '2244 上海洋山海关', '5301 深圳皇岗海关', '3101 宁波北仑海关'],
        colSpan: '24 md:12 xl:8'
      },
      { type: 'input' as const, name: 'destinationCountry', label: text('运抵国（地区）', 'Destination country'), required: true, colSpan: '24 md:12 xl:8' },
      {
        type: 'select' as const,
        name: 'tradeMode',
        label: text('监管方式', 'Trade mode'),
        items: ['0110 一般贸易', '0615 进料对口', '1210 保税电商', '9610 跨境电商'],
        colSpan: '24 md:12 xl:8'
      },
      {
        type: 'select' as const,
        name: 'tradeTerm',
        label: text('成交方式', 'Incoterms'),
        items: ['FOB', 'CIF', 'CFR', 'EXW'],
        colSpan: '24 md:12 xl:8'
      },
      {
        type: 'select' as const,
        name: 'currency',
        label: text('申报币制', 'Currency'),
        items: ['USD', 'EUR', 'CNY', 'GBP'],
        colSpan: '24 md:12 xl:8'
      },
      {
        type: 'select' as const,
        name: 'settlementMethod',
        label: text('结汇方式', 'Settlement'),
        items: ['电汇 (T/T)', '信用证 (L/C)', '托收 (D/P)', '先出后结'],
        colSpan: '24 md:12 xl:8'
      },
      { type: 'input' as const, name: 'contractNo', label: text('外贸合同号', 'Contract No.'), required: true, colSpan: '24 md:12 xl:8' },
      { type: 'date-picker' as const, name: 'departureDate', label: text('预计离境日期', 'ETD'), colSpan: '24 md:12 xl:8' }
    ]
  },
  {
    title: text('主体与物流', 'Parties & transport'),
    description: text('信用代码、船名航次与集装箱', 'Shipper credit code & containers'),
    icon: 'i-lucide-ship',
    fields: [
      { type: 'input' as const, name: 'shipperName', label: text('境内发货人名称', 'Domestic shipper'), required: true, colSpan: '24 md:12' },
      {
        type: 'input' as const,
        name: 'shipperCode',
        label: text('18位统一社会信用代码', 'Unified credit code'),
        required: true,
        zodType: z.string().regex(/^[0-9A-HJ-NPQRTUWXY]{18}$/, text('请输入 18 位有效信用代码', 'Enter valid 18-char code')),
        colSpan: '24 md:12'
      },
      { type: 'input' as const, name: 'consigneeName', label: text('境外收货人名称', 'Overseas consignee'), required: true, colSpan: '24 md:12' },
      { type: 'input' as const, name: 'brokerName', label: text('申报代理单位', 'Customs broker'), colSpan: '24 md:12' },
      {
        type: 'select' as const,
        name: 'transportMode',
        label: text('运输方式', 'Transport mode'),
        items: [
          { label: text('水路运输', 'Sea freight'), value: 'sea' },
          { label: text('航空运输', 'Air freight'), value: 'air' },
          { label: text('公路运输', 'Road freight'), value: 'road' }
        ],
        colSpan: '24 md:12 xl:6'
      },
      { type: 'input' as const, name: 'vesselVoyage', label: text('运输工具及航次', 'Vessel / Voyage'), required: true, colSpan: '24 md:12 xl:6' },
      { type: 'input' as const, name: 'billNo', label: text('提运单号', 'Bill of lading'), required: true, colSpan: '24 md:12 xl:6' },
      { type: 'input' as const, name: 'portPair', label: text('起运港 → 指运港', 'POL → POD'), colSpan: '24 md:12 xl:6' },
      {
        type: 'dynamic-input-object' as const,
        name: 'containers',
        label: text('ISO 集装箱箱号清单', 'Container manifest'),
        objectFields: [
          { key: 'containerNo', label: text('箱号', 'Container No.') },
          { key: 'spec', label: text('箱型规格', 'Spec (20GP/40HQ)') }
        ],
        colSpan: '24'
      }
    ]
  },
  {
    title: text('货值与单证', 'Valuation & docs'),
    description: text('重量、保费与随附单证清单', 'Weight, fees & documents'),
    icon: 'i-lucide-package-check',
    fields: [
      { type: 'input' as const, name: 'hsCodeName', label: text('主商品 HS 编码与品名', 'Primary HS & item'), required: true, colSpan: '24 md:12' },
      { type: 'input-number' as const, name: 'packagesCount', label: text('包装总件数', 'Packages'), required: true, zodType: z.number().min(1), colSpan: '24 md:6' },
      { type: 'input-number' as const, name: 'declaredValue', label: text('申报总货值', 'Declared value'), required: true, zodType: z.number().min(1), colSpan: '24 md:6' },
      { type: 'input-number' as const, name: 'grossWeight', label: text('总毛重 (KG)', 'Gross wt (KG)'), required: true, zodType: z.number().min(0.1), colSpan: '24 md:6' },
      { type: 'input-number' as const, name: 'netWeight', label: text('总净重 (KG)', 'Net wt (KG)'), required: true, zodType: z.number().min(0.1), colSpan: '24 md:6' },
      { type: 'input-number' as const, name: 'freight', label: text('海空运费', 'Freight'), colSpan: '24 md:6' },
      { type: 'input-number' as const, name: 'insurance', label: text('货运保费', 'Insurance'), colSpan: '24 md:6' },
      {
        type: 'multiple-select-string' as const,
        name: 'attachedDocs',
        label: text('随附单证清单', 'Attached documents'),
        items: ['商业发票', '装箱单', '海运提单', '原产地证 CO', '出口许可证', '电子底账回执'],
        colSpan: '24 md:16'
      },
      { type: 'switch' as const, name: 'taxRefundEligible', label: text('适用出口退税 (13%)', 'Export tax rebate (13%)'), colSpan: '24 md:8' },
      { type: 'textarea' as const, name: 'marks', label: text('标记唛码与装运要求', 'Shipping marks & remarks'), colSpan: '24' }
    ]
  },
  {
    title: text('核验与申报', 'Verify & file'),
    description: text('跨步骤摘要核对与电子签章', 'Cross-step review & signoff'),
    icon: 'i-lucide-shield-check',
    fields: [
      { type: 'input' as const, name: 'declarantName', label: text('报关员姓名', 'Declarant'), required: true, colSpan: '24 md:8' },
      { type: 'input' as const, name: 'declarantNo', label: text('报关员资质证号', 'License No.'), required: true, colSpan: '24 md:8' },
      {
        type: 'switch' as const,
        name: 'complianceConfirmed',
        label: text('确认报文真实合规，加盖电子签章', 'Confirm accuracy & attach digital seal'),
        zodType: z.literal(true, { message: text('请先勾选合规签章确认', 'Please confirm compliance signoff') }),
        colSpan: '24 md:8'
      },
      { type: 'textarea' as const, name: 'finalNotes', label: text('终审申报附言', 'Filing notes'), colSpan: '24' }
    ]
  }
])

async function submitStepWizard() {
  stepSubmitting.value = true
  await nextTick()
  stepSubmitted.value = {
    receiptNo: `CUS-${stepModel.value.preEntryNo}`,
    submittedAt: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
    estimatedRmbValue: estimatedRmbValue.value,
    estimatedTaxRebate: estimatedTaxRebate.value,
    ...JSON.parse(JSON.stringify(stepModel.value))
  }
  stepSubmitting.value = false
  toast.add({
    title: text('跨境出口报关向导已提交', 'Customs wizard declaration filed'),
    description: `${stepModel.value.preEntryNo} · ${stepModel.value.currency} ${Number(stepModel.value.declaredValue).toLocaleString()}`,
    icon: 'i-lucide-circle-check',
    color: 'success'
  })
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden bg-default">
    <div class="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-default bg-default px-4 py-2.5">
      <div class="flex items-center gap-2.5">
        <span class="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <UIcon name="i-lucide-file-spreadsheet" class="size-4" />
        </span>
        <div>
          <h2 class="text-sm font-semibold text-highlighted">
            {{ text('复杂业务与声明式表单场景', 'Complex & schema-driven forms') }}
          </h2>
          <p class="text-xs text-muted">
            {{ text('覆盖大型单据分区定位、动态明细行、Zod 校验与分步向导流程。', 'Multi-section business forms, dynamic rows, Zod validation & step wizards.') }}
          </p>
        </div>
      </div>

      <UTabs
        v-model="activeForm"
        size="xs"
        variant="pill"
        :items="[
          { label: text('海关报关单 (40+字段)', 'Customs (40+ fields)'), value: 'customs', icon: 'i-lucide-ship' },
          { label: text('WMS 入库单 (明细行)', 'WMS inbound'), value: 'wms', icon: 'i-lucide-warehouse' },
          { label: text('声明式 ProForm', 'Schema ProForm'), value: 'schema', icon: 'i-lucide-text-cursor-input' },
          { label: text('分步向导 ProStepForm', 'Step wizard'), value: 'step', icon: 'i-lucide-git-commit-horizontal' }
        ]"
      />
    </div>

    <ProScrollArea class="min-h-0 flex-1 bg-muted/25 dark:bg-default" viewport-class="p-4 sm:p-5" :enable-horizontal="false">
      <FormsCustomsDeclarationForm v-if="activeForm === 'customs'" />
      <FormsWmsInboundForm v-else-if="activeForm === 'wms'" />

      <div
        v-else-if="activeForm === 'schema'"
        class="grid items-start gap-5 xl:grid-cols-3"
      >
        <ProAnalyticsPanel
          class="xl:col-span-2"
          :title="text('创建协作项目', 'Create a project')"
          :description="text('ProForm · 声明式字段、24 栅格响应式布局、动态增删组与 Zod 校验', 'ProForm · Declarative fields, 24-col grid, dynamic groups & Zod validation')"
        >
          <div class="px-6 pb-6">
            <ProForm
              v-model="model"
              :fields="fields"
              :form-props="{ id: 'showcase-schema-form' }"
              @submit="submitSchemaForm"
            />
            <div class="mt-6 flex justify-end">
              <UButton
                type="submit"
                form="showcase-schema-form"
                :loading="submitting"
                icon="i-lucide-check"
                :label="text('校验并提交', 'Validate & submit')"
              />
            </div>
          </div>
        </ProAnalyticsPanel>

        <ProAnalyticsPanel
          :title="text('提交结果预览', 'Submission preview')"
          :description="text('密码等敏感字段已自动脱敏过滤。', 'Sensitive password fields are excluded.')"
        >
          <ProScrollArea v-if="submitted" viewport-class="max-h-[580px]">
            <pre class="p-5 pt-0 text-xs leading-6">{{ JSON.stringify(submitted, null, 2) }}</pre>
          </ProScrollArea>
          <UEmpty
            v-else
            :title="text('等待提交', 'Awaiting submission')"
            :description="text('填写左侧表单并点击校验提交，实时查看结构化结果。', 'Complete the form and validate your input to inspect payload.')"
            icon="i-lucide-file-check-2"
            class="py-14"
          />
        </ProAnalyticsPanel>
      </div>

      <div
        v-else
        class="grid items-start gap-5 xl:grid-cols-3"
      >
        <ProAnalyticsPanel
          class="xl:col-span-2"
          :title="text('跨境出口报关分步申报向导', 'Multi-step customs export wizard')"
          :description="text('ProStepForm · 四步渐进校验、动态集装箱明细、跨步货值/退税/净重核验', 'ProStepForm · 4-step Zod validation, container list & live pre-filing reconciliation')"
        >
          <div class="px-6 pb-6">
            <ProStepForm
              v-model="stepModel"
              :steps="stepItems"
              :submitting="stepSubmitting"
              :submit-label="text('签章并发送报关单', 'Sign & file declaration')"
              @submit="submitStepWizard"
            >
              <template #step-before="{ index }">
                <div
                  v-if="index === 3"
                  class="space-y-3 rounded-lg border border-default bg-muted/25 p-4 text-xs"
                >
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="font-semibold text-highlighted">
                      {{ text('跨步预校验汇总快照', 'Pre-filing cross-step verification') }}
                    </span>
                    <UBadge
                      :color="stepWeightValid ? 'success' : 'error'"
                      variant="soft"
                      size="xs"
                    >
                      {{ stepWeightValid ? text('净重 ≤ 毛重 校验通过', 'Net <= Gross OK') : text('净重大于毛重，请返回第 3 步修正', 'Net > Gross error') }}
                    </UBadge>
                  </div>
                  <dl class="grid grid-cols-2 gap-3 tabular-nums sm:grid-cols-4">
                    <div>
                      <dt class="text-muted">
                        {{ text('折算人民币货值', 'Est. CNY value') }}
                      </dt>
                      <dd class="mt-0.5 font-semibold text-highlighted">
                        ¥{{ estimatedRmbValue.toLocaleString() }}
                      </dd>
                    </div>
                    <div>
                      <dt class="text-muted">
                        {{ text('预计出口退税', 'Est. rebate') }}
                      </dt>
                      <dd class="mt-0.5 font-semibold text-primary">
                        ¥{{ estimatedTaxRebate.toLocaleString() }}
                      </dd>
                    </div>
                    <div>
                      <dt class="text-muted">
                        {{ text('集装箱 / 件数', 'Boxes / Pkgs') }}
                      </dt>
                      <dd class="mt-0.5 font-medium text-highlighted">
                        {{ stepModel.containers.length }} {{ text('箱', 'cnt') }} · {{ stepModel.packagesCount }} {{ text('件', 'pkgs') }}
                      </dd>
                    </div>
                    <div>
                      <dt class="text-muted">
                        {{ text('随附单证', 'Documents') }}
                      </dt>
                      <dd class="mt-0.5 font-medium text-highlighted">
                        {{ stepModel.attachedDocs.split(',').filter(Boolean).length }} {{ text('份', 'docs') }}
                      </dd>
                    </div>
                  </dl>
                </div>
              </template>
            </ProStepForm>
          </div>
        </ProAnalyticsPanel>

        <ProAnalyticsPanel
          :title="stepSubmitted ? text('电子申报回执预览', 'Filed declaration receipt') : text('实时向导报关快照', 'Live declaration state')"
          :description="stepSubmitted ? `${stepSubmitted.receiptNo} · ${stepSubmitted.submittedAt}` : text('跨步骤填写字段实时汇聚。', 'Reactive model synchronized across all 4 steps.')"
        >
          <ProScrollArea viewport-class="max-h-[580px]">
            <pre class="px-6 pb-6 text-xs leading-6 text-muted">{{ JSON.stringify(stepSubmitted ?? stepModel, null, 2) }}</pre>
          </ProScrollArea>
        </ProAnalyticsPanel>
      </div>
    </ProScrollArea>
  </div>
</template>
