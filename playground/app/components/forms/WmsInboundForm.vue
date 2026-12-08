<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import ProScrollArea from '#v/components/ScrollArea.vue'
import {
  cloneInboundData,
  createColdChainInboundData,
  createEmptyInboundData,
  createStandardPurchaseInboundData,
  type InboundOrderStatus,
  type WmsInboundFormData
} from '../../composables/useInboundOrders'

const props = withDefaults(defineProps<{
  mode?: 'demo' | 'create' | 'edit'
  standalone?: boolean
  initialData?: WmsInboundFormData
  orderStatus?: InboundOrderStatus
}>(), {
  mode: 'demo',
  standalone: false,
  initialData: undefined,
  orderStatus: undefined
})

const emit = defineEmits<{
  'submit': [payload: WmsInboundFormData]
  'saveDraft': [payload: WmsInboundFormData]
  'cancel': []
  'update:dirty': [dirty: boolean]
}>()

const { text, number } = useLibraryLocale()
const toast = useToast()

const form = ref<WmsInboundFormData>(
  props.initialData ? cloneInboundData(props.initialData) : createStandardPurchaseInboundData()
)

const isDirty = ref(false)
let suppressDirty = false

watch(
  () => props.initialData,
  async (next) => {
    if (next) {
      suppressDirty = true
      form.value = cloneInboundData(next)
      fieldErrors.value = {}
      isDirty.value = false
      await nextTick()
      suppressDirty = false
    }
  }
)

watch(form, () => {
  if (!suppressDirty) isDirty.value = true
}, { deep: true })

watch(isDirty, (val) => {
  emit('update:dirty', val)
})

const fieldErrors = ref<Record<string, string>>({})
const lastDraftAt = ref('')
const receiptModalOpen = ref(false)
const showJsonPayload = ref(false)
const nextRowId = ref(200)

const sectionIds = {
  header: 'wms-header',
  carrier: 'wms-carrier',
  qc: 'wms-qc',
  items: 'wms-items'
} as const

const isColdChain = computed(() => form.value.tempZone === 'chilled' || form.value.tempZone === 'frozen')

const tempRangeError = computed(() => {
  if (!isColdChain.value) return ''
  if (form.value.tempMin === null || form.value.tempMax === null) {
    return text('冷链温层必须设置目标温区上下限', 'Cold chain requires min and max target temperatures')
  }
  if (form.value.tempMin >= form.value.tempMax) {
    return text('下限温度必须低于上限温度', 'Min temperature must be lower than max temperature')
  }
  return ''
})

const totals = computed(() => {
  let expected = 0
  let received = 0
  let damaged = 0
  let weight = 0
  let volume = 0
  for (const row of form.value.items) {
    expected += Number(row.expectedQty) || 0
    received += Number(row.receivedQty) || 0
    damaged += Number(row.damagedQty) || 0
    const totalUnits = (Number(row.receivedQty) || 0) + (Number(row.damagedQty) || 0)
    weight += totalUnits * (Number(row.unitWeightKg) || 0)
    volume += totalUnits * (Number(row.unitVolumeCbm) || 0)
  }
  const passRate = received + damaged > 0 ? Math.round((received / (received + damaged)) * 1000) / 10 : 100
  const pallets = Math.max(1, Math.ceil(volume / 1.45))
  const capacityPct = Math.min(100, Math.round((volume / 60) * 100))
  return {
    expected,
    received,
    damaged,
    weight: Math.round(weight * 10) / 10,
    volume: Math.round(volume * 100) / 100,
    passRate,
    pallets,
    capacityPct
  }
})

function rowVariance(row: WmsInboundFormData['items'][number]) {
  if (row.damagedQty > 0) {
    return { color: 'warning' as const, label: `${text('含残次', 'Damaged')} ${row.damagedQty}` }
  }
  const diff = row.receivedQty - row.expectedQty
  if (diff === 0) return { color: 'success' as const, label: text('齐套', 'Matched') }
  if (diff < 0) return { color: 'error' as const, label: `${text('短少', 'Short')} ${diff}` }
  return { color: 'info' as const, label: `${text('超收', 'Over')} +${diff}` }
}

const statusMeta = computed(() => {
  const s = props.orderStatus
  if (s === 'completed') return { label: text('已入库', 'Completed'), color: 'success' as const }
  if (s === 'qc') return { label: text('质检中', 'QC review'), color: 'info' as const }
  if (s === 'receiving') return { label: text('收货中', 'Receiving'), color: 'primary' as const }
  if (s === 'hold') return { label: text('异常挂起', 'On hold'), color: 'error' as const }
  if (s === 'pending') return { label: text('待收货', 'Pending'), color: 'neutral' as const }
  return { label: props.mode === 'create' ? text('新建作业', 'New order') : text('示例单据', 'Workbench demo'), color: 'primary' as const }
})

function validateAll(): boolean {
  const errors: Record<string, string> = {}
  const reqMsg = text('该项为必填项', 'Required field')

  if (!form.value.inboundNo.trim()) errors.inboundNo = reqMsg
  if (!form.value.sourceOrderNo.trim()) errors.sourceOrderNo = reqMsg
  if (!form.value.warehouse.trim()) errors.warehouse = reqMsg
  if (!form.value.ownerName.trim()) errors.ownerName = reqMsg
  if (isColdChain.value) {
    if (tempRangeError.value) errors.tempRange = tempRangeError.value
    if (!form.value.coldChainPreCoolCheck) {
      errors.coldChainPreCoolCheck = text('冷链入库需勾选车厢预冷温度确认', 'Confirm cold-chain pre-cooling check')
    }
  }

  if (!form.value.supplierName.trim()) errors.supplierName = reqMsg
  if (!form.value.carrierName.trim()) errors.carrierName = reqMsg
  if (!form.value.plateNo.trim()) errors.plateNo = reqMsg
  if (!form.value.driverPhone.trim()) errors.driverPhone = reqMsg
  if (!form.value.dockCode.trim()) errors.dockCode = reqMsg

  if (!form.value.putawayStrategy.trim()) errors.putawayStrategy = reqMsg

  if (!form.value.items.length) {
    errors.items = text('请至少录入一条 SKU 收货明细', 'Add at least one SKU row')
  } else {
    form.value.items.forEach((row, idx) => {
      if (!row.sku.trim()) errors[`row_${idx}_sku`] = text(`第 ${idx + 1} 行缺少 SKU 编码`, `Row ${idx + 1} missing SKU`)
      if (!row.name.trim()) errors[`row_${idx}_name`] = text(`第 ${idx + 1} 行缺少品名`, `Row ${idx + 1} missing name`)
      if (form.value.requireBatchExpiry && (!row.batchNo.trim() || !row.expDate.trim())) {
        errors[`row_${idx}_batch`] = text(`第 ${idx + 1} 行需填写批次与效期`, `Row ${idx + 1} requires batch & expiry`)
      }
      if (!row.binCode.trim()) errors[`row_${idx}_bin`] = text(`第 ${idx + 1} 行未分配上架库位`, `Row ${idx + 1} needs putaway bin`)
    })
  }

  fieldErrors.value = errors
  return Object.keys(errors).length === 0
}

const sectionStats = computed(() => {
  const errKeys = Object.keys(fieldErrors.value)
  const countErrors = (keys: string[], prefix?: string) =>
    errKeys.filter(k => keys.includes(k) || (prefix ? k.startsWith(prefix) : false)).length

  const headerDone = [form.value.inboundNo, form.value.sourceOrderNo, form.value.warehouse, form.value.ownerName].filter(Boolean).length
  const carrierDone = [form.value.supplierName, form.value.carrierName, form.value.plateNo, form.value.driverPhone, form.value.dockCode].filter(Boolean).length
  const qcDone = form.value.putawayStrategy ? 1 : 0
  const itemsDone = form.value.items.length > 0 && form.value.items.every(r => r.sku.trim() && r.binCode.trim()) ? 1 : 0

  return [
    {
      id: sectionIds.header,
      step: '01',
      label: text('入库单头', 'Header & temp'),
      done: headerDone,
      total: 4,
      errors: countErrors(['inboundNo', 'sourceOrderNo', 'warehouse', 'ownerName', 'tempRange', 'coldChainPreCoolCheck'])
    },
    {
      id: sectionIds.carrier,
      step: '02',
      label: text('承运月台', 'Carrier & dock'),
      done: carrierDone,
      total: 5,
      errors: countErrors(['supplierName', 'carrierName', 'plateNo', 'driverPhone', 'dockCode'])
    },
    {
      id: sectionIds.qc,
      step: '03',
      label: text('质检上架', 'QC & putaway'),
      done: qcDone,
      total: 1,
      errors: countErrors(['putawayStrategy'])
    },
    {
      id: sectionIds.items,
      step: '04',
      label: text('SKU 明细', 'SKU ledger'),
      done: itemsDone,
      total: 1,
      errors: countErrors(['items'], 'row_')
    }
  ]
})

const totalErrorsCount = computed(() => Object.keys(fieldErrors.value).length)
const errorEntries = computed(() => {
  const resolveSection = (key: string) => {
    if (['inboundNo', 'sourceOrderNo', 'warehouse', 'ownerName', 'tempRange', 'coldChainPreCoolCheck'].includes(key)) {
      return { id: sectionIds.header, label: text('入库单头', 'Header') }
    }
    if (['supplierName', 'carrierName', 'plateNo', 'driverPhone', 'dockCode'].includes(key)) {
      return { id: sectionIds.carrier, label: text('承运月台', 'Carrier') }
    }
    if (key === 'putawayStrategy') {
      return { id: sectionIds.qc, label: text('质检上架', 'QC') }
    }
    return { id: sectionIds.items, label: text('SKU 明细', 'SKUs') }
  }
  return Object.entries(fieldErrors.value).map(([key, message]) => {
    const sec = resolveSection(key)
    return { key, message, sectionId: sec.id, sectionLabel: sec.label }
  })
})
const completionPct = computed(() => {
  const done = sectionStats.value.reduce((s, item) => s + item.done, 0)
  const total = sectionStats.value.reduce((s, item) => s + item.total, 0)
  return total ? Math.round((done / total) * 100) : 0
})

function scrollToSection(id: string) {
  if (!import.meta.client) return
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function jumpToFirstError() {
  const firstBad = sectionStats.value.find(s => s.errors > 0)
  if (firstBad) scrollToSection(firstBad.id)
}

function loadStandardSample() {
  form.value = createStandardPurchaseInboundData()
  fieldErrors.value = {}
  toast.add({ title: text('已填充标准采购入库示例', 'Standard purchase inbound sample loaded'), color: 'primary' })
}

function loadColdChainSample() {
  form.value = createColdChainInboundData()
  fieldErrors.value = {}
  toast.add({ title: text('已切换至 2-8°C 冷链入库示例', 'Cold-chain (2-8°C) inbound sample loaded'), color: 'info' })
}

function resetToInitial() {
  form.value = props.initialData ? cloneInboundData(props.initialData) : createEmptyInboundData()
  fieldErrors.value = {}
  toast.add({ title: text('已重置表单内容', 'Form reset'), color: 'neutral' })
}

function clearAllFields() {
  form.value = { ...createEmptyInboundData(), inboundNo: '', items: [] }
  fieldErrors.value = {}
  toast.add({ title: text('已清空作业单字段', 'Inbound fields cleared'), color: 'neutral' })
}

function triggerErrorDemo() {
  const base = createColdChainInboundData()
  base.coldChainPreCoolCheck = false
  base.dockCode = ''
  if (base.items[0]) {
    base.items[0].binCode = ''
    base.items[0].batchNo = ''
  }
  form.value = base
  validateAll()
  jumpToFirstError()
  toast.add({
    title: text('已定位至异常必填区', 'Jumped to validation errors'),
    description: text('演示冷链温控确认、月台预约及强制批次/库位校验规则。', 'Demonstrating cold-chain check, dock booking and batch/bin rules.'),
    color: 'warning'
  })
}

const presetMenuItems = computed<DropdownMenuItem[][]>(() => [
  [
    {
      label: text('标准采购入库示例', 'Standard purchase sample'),
      icon: 'i-lucide-package-check',
      onSelect: loadStandardSample
    },
    {
      label: text('冷链 2-8°C 入库示例', 'Cold-chain (2-8°C) sample'),
      icon: 'i-lucide-snowflake',
      onSelect: loadColdChainSample
    },
    {
      label: text('演示跨区校验定位', 'Demo validation jump'),
      icon: 'i-lucide-triangle-alert',
      onSelect: triggerErrorDemo
    }
  ],
  [
    {
      label: props.mode === 'edit' ? text('还原初始单据', 'Restore original') : text('重置为空白模板', 'Reset template'),
      icon: 'i-lucide-rotate-ccw',
      onSelect: resetToInitial
    },
    {
      label: text('清空全部字段', 'Clear all fields'),
      icon: 'i-lucide-eraser',
      onSelect: clearAllFields
    }
  ]
])

function receiveAllMatched() {
  form.value.items.forEach((row) => {
    row.receivedQty = row.expectedQty
    row.damagedQty = 0
  })
  toast.add({ title: text('已按应收数量全部齐收', 'All SKU lines marked received'), color: 'success' })
}

function autoAssignBins() {
  const prefix = isColdChain.value ? 'C02' : 'A01'
  form.value.items.forEach((row, idx) => {
    row.binCode = `${prefix}-${String(idx + 1).padStart(2, '0')}-0${(idx % 4) + 1}`
  })
  fieldErrors.value = Object.fromEntries(
    Object.entries(fieldErrors.value).filter(([key]) => !key.endsWith('_bin'))
  )
  toast.add({
    title: text(`已按${isColdChain.value ? '冷库 C 区' : '立体库 A 区'}智能分配库位`, 'Smart bin codes assigned'),
    color: 'primary'
  })
}

function addSkuRow() {
  const idx = form.value.items.length + 1
  form.value.items.push({
    id: nextRowId.value++,
    sku: `SKU-NEW-${100 + idx}`,
    name: '',
    spec: '标准包装',
    batchNo: `B261206-${idx}`,
    mfgDate: '2026-12-01',
    expDate: '2028-12-01',
    expectedQty: 20,
    receivedQty: 20,
    damagedQty: 0,
    unit: '箱',
    unitWeightKg: 12,
    unitVolumeCbm: 0.1,
    binCode: ''
  })
}

function removeSkuRow(index: number) {
  form.value.items.splice(index, 1)
}

function saveDraft() {
  lastDraftAt.value = new Date().toLocaleTimeString('zh-CN', { hour12: false })
  if (props.mode === 'demo') {
    toast.add({
      title: text('入库草稿已本地暂存', 'Inbound draft saved'),
      description: `${text('暂存时间', 'Saved at')} ${lastDraftAt.value}`,
      color: 'neutral'
    })
    return
  }
  emit('saveDraft', cloneInboundData(form.value))
}

function submitInbound() {
  if (!validateAll()) {
    jumpToFirstError()
    toast.add({
      title: text(`尚有 ${totalErrorsCount.value} 项作业信息未就绪`, `${totalErrorsCount.value} issue(s) need attention`),
      color: 'error'
    })
    return
  }
  isDirty.value = false
  if (props.mode === 'demo') {
    receiptModalOpen.value = true
    toast.add({
      title: text('已确认收货并下发上架波次', 'Receipt confirmed & putaway task dispatched'),
      color: 'success'
    })
    return
  }
  emit('submit', cloneInboundData(form.value))
}

const primaryButtonLabel = computed(() => {
  if (props.mode === 'create') return text('提交并保存入库单', 'Save inbound order')
  if (props.mode === 'edit') return text('保存修改并返回', 'Save changes')
  return text('确认收货并生成上架任务', 'Confirm receipt & putaway')
})
</script>

<template>
  <div
    :class="
      standalone
        ? 'flex min-h-0 flex-1 flex-col overflow-hidden bg-default'
        : 'flex flex-col overflow-hidden rounded-xl border border-default bg-default shadow-2xs'
    "
  >
    <!-- Top Document Command Header -->
    <header class="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-default bg-default px-5 py-3">
      <div class="flex min-w-0 items-center gap-3">
        <UButton
          v-if="standalone"
          size="xs"
          color="neutral"
          variant="ghost"
          icon="i-lucide-arrow-left"
          :aria-label="text('返回列表', 'Back to list')"
          @click="emit('cancel')"
        />
        <span class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <UIcon name="i-lucide-warehouse" class="size-4" />
        </span>
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <h2 class="truncate text-sm font-semibold text-highlighted">
              {{ text('WMS 仓库入库作业单', 'WMS Inbound Order') }}
            </h2>
            <span v-if="form.inboundNo" class="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] font-medium text-muted tabular-nums">
              {{ form.inboundNo }}
            </span>
            <UBadge :color="statusMeta.color" variant="soft" size="xs">
              {{ statusMeta.label }}
            </UBadge>
            <span v-if="lastDraftAt" class="text-[11px] text-dimmed">
              {{ text('暂存于', 'Draft') }} {{ lastDraftAt }}
            </span>
          </div>
          <p class="mt-0.5 truncate text-xs text-muted">
            {{ form.warehouse || text('待选择目标收货仓库', 'Select target warehouse') }}
            <span v-if="form.dockCode"> · {{ form.dockCode }}</span>
            <span v-if="form.ownerName"> · {{ form.ownerName }}</span>
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <UDropdownMenu :items="presetMenuItems" :content="{ align: 'end' }">
          <UButton
            size="sm"
            color="neutral"
            variant="ghost"
            icon="i-lucide-sparkles"
            trailing-icon="i-lucide-chevron-down"
            :label="text('快捷填充 / 演示', 'Presets / Demo')"
          />
        </UDropdownMenu>

        <UButton
          size="sm"
          color="neutral"
          variant="outline"
          icon="i-lucide-save"
          :label="text('暂存草稿', 'Save draft')"
          @click="saveDraft"
        />
        <UButton
          size="sm"
          color="primary"
          icon="i-lucide-check-circle-2"
          :label="primaryButtonLabel"
          @click="submitInbound"
        />
      </div>
    </header>

    <!-- Validation Error Banner -->
    <div
      v-if="totalErrorsCount > 0"
      class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-error/25 bg-error/5 px-5 py-2 text-xs text-error"
    >
      <div class="flex items-center gap-2 font-medium">
        <UIcon name="i-lucide-triangle-alert" class="size-4 shrink-0" />
        <span>{{ text(`当前有 ${totalErrorsCount} 处字段未通过校验，请核对高亮区块。`, `${totalErrorsCount} validation issue(s) detected.`) }}</span>
      </div>
      <div class="flex items-center gap-1.5">
        <UPopover :content="{ align: 'end' }">
          <UButton
            size="xs"
            color="error"
            variant="ghost"
            icon="i-lucide-list-checks"
            :label="text(`错误清单 (${totalErrorsCount})`, `All (${totalErrorsCount})`)"
          />
          <template #content>
            <ProScrollArea viewport-class="max-h-60 w-72 divide-y divide-default">
              <button
                v-for="err in errorEntries"
                :key="err.key"
                type="button"
                class="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-muted/40"
                @click="scrollToSection(err.sectionId)"
              >
                <div class="min-w-0">
                  <span class="block text-[10px] font-medium text-muted">{{ err.sectionLabel }} · {{ err.key }}</span>
                  <span class="block truncate text-error">{{ err.message }}</span>
                </div>
                <UIcon name="i-lucide-arrow-right" class="size-3.5 shrink-0 text-dimmed" />
              </button>
            </ProScrollArea>
          </template>
        </UPopover>
        <UButton
          size="xs"
          color="error"
          variant="soft"
          icon="i-lucide-arrow-down-right"
          :label="text('定位首个异常字段', 'Jump to first error')"
          @click="jumpToFirstError"
        />
      </div>
    </div>

    <!-- Split Workbench Body -->
    <div class="flex min-h-0 flex-1">
      <!-- Left Quiet Structural Rail -->
      <aside
        class="hidden w-64 shrink-0 flex-col justify-between gap-6 border-e border-default bg-muted/20 p-5 xl:flex"
        :class="!standalone && 'sticky top-4 self-start'"
      >
        <div class="space-y-5">
          <div>
            <div class="flex items-center justify-between text-xs">
              <span class="font-semibold text-highlighted">{{ text('作业单完备度', 'Task readiness') }}</span>
              <span class="font-semibold text-primary tabular-nums">{{ completionPct }}%</span>
            </div>
            <UProgress :model-value="completionPct" size="sm" class="mt-2" />
          </div>

          <nav :aria-label="text('入库单分区导航', 'Inbound sections')" class="relative space-y-1">
            <button
              v-for="sec in sectionStats"
              :key="sec.id"
              type="button"
              class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors hover:bg-default"
              @click="scrollToSection(sec.id)"
            >
              <span class="flex min-w-0 items-center gap-2">
                <span
                  class="flex size-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-semibold tabular-nums"
                  :class="
                    sec.errors > 0
                      ? 'bg-error/15 text-error'
                      : sec.done === sec.total
                        ? 'bg-success/15 text-success'
                        : 'bg-muted text-muted'
                  "
                >
                  {{ sec.step }}
                </span>
                <span class="truncate font-medium text-highlighted">{{ sec.label }}</span>
              </span>
              <UBadge
                v-if="sec.errors > 0"
                color="error"
                variant="solid"
                size="xs"
                class="tabular-nums"
              >
                {{ sec.errors }}
              </UBadge>
              <span v-else class="text-[11px] text-muted tabular-nums">
                {{ sec.done }}/{{ sec.total }}
              </span>
            </button>
          </nav>
        </div>

        <!-- Live Executive Warehouse Telemetry -->
        <div class="space-y-3 border-t border-default pt-4 text-xs">
          <p class="font-semibold text-highlighted">
            {{ text('实时收货遥测', 'Live telemetry') }}
          </p>
          <dl class="space-y-2 tabular-nums">
            <div class="flex items-center justify-between gap-2">
              <dt class="text-muted">
                {{ text('实收 / 应收', 'Recv / Exp') }}
              </dt>
              <dd class="font-semibold text-highlighted">
                <span class="text-primary">{{ totals.received }}</span> / {{ totals.expected }}
              </dd>
            </div>
            <div class="flex items-center justify-between gap-2">
              <dt class="text-muted">
                {{ text('质检合格率', 'Pass rate') }}
              </dt>
              <dd class="font-semibold text-success">
                {{ totals.passRate }}%
              </dd>
            </div>
            <div class="flex items-center justify-between gap-2">
              <dt class="text-muted">
                {{ text('预估托盘', 'Est. pallets') }}
              </dt>
              <dd class="font-medium text-highlighted">
                {{ totals.pallets }}
              </dd>
            </div>
            <div class="flex items-center justify-between gap-2">
              <dt class="text-muted">
                {{ text('总重 / 体积', 'Wt / Vol') }}
              </dt>
              <dd class="font-medium text-highlighted">
                {{ number(totals.weight) }}kg · {{ totals.volume }}m³
              </dd>
            </div>
          </dl>
          <div class="space-y-1.5 pt-1">
            <div class="flex items-center justify-between text-[11px]">
              <span class="text-muted">{{ text('月台波次负荷', 'Wave load') }}</span>
              <span class="font-semibold text-highlighted tabular-nums">{{ totals.capacityPct }}%</span>
            </div>
            <UProgress :model-value="totals.capacityPct" size="xs" />
          </div>
        </div>
      </aside>

      <!-- Right Continuous Editorial Document Sheet -->
      <component
        :is="standalone ? ProScrollArea : 'div'"
        v-bind="standalone ? { enableHorizontal: false } : {}"
        class="min-w-0 flex-1 overflow-hidden bg-default"
      >
        <div class="min-w-0 divide-y divide-default">
          <!-- Mobile Anchor Strip -->
          <div class="flex flex-wrap items-center justify-between gap-2 bg-muted/20 px-5 py-2.5 xl:hidden">
            <span class="text-xs font-semibold text-highlighted tabular-nums">
              {{ text('完备度', 'Readiness') }} {{ completionPct }}% · {{ totals.received }}/{{ totals.expected }}
            </span>
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="sec in sectionStats"
                :key="sec.id"
                type="button"
                class="rounded-md bg-default px-2 py-1 text-[11px] font-medium text-muted ring-1 ring-default"
                @click="scrollToSection(sec.id)"
              >
                {{ sec.step }} {{ sec.label }}
              </button>
            </div>
          </div>

          <!-- 01 · Inbound Header & Temperature Zone -->
          <section :id="sectionIds.header" class="grid grid-cols-1 gap-6 px-5 py-6 sm:px-6 lg:grid-cols-[200px_minmax(0,1fr)]">
            <div class="space-y-2">
              <div class="flex items-center gap-2">
                <span class="font-mono text-xs font-semibold text-primary">01</span>
                <h3 class="text-sm font-semibold text-highlighted">
                  {{ text('入库单头与温控', 'Header & temp zone') }}
                </h3>
              </div>
              <p class="text-xs leading-5 text-muted">
                {{ text('选择冷链温层后将动态展开目标温区上下限与车厢预冷核验项。', 'Cold-chain mode dynamically activates target temperature controls.') }}
              </p>
              <UToggleGroup
                :model-value="form.inboundType"
                :items="[
                  { value: 'purchase', label: text('采购', 'PO') },
                  { value: 'return', label: text('退货', 'RMA') },
                  { value: 'transfer', label: text('调拨', 'Transfer') },
                  { value: 'production', label: text('生产', 'Prod') }
                ]"
                size="xs"
                color="neutral"
                active-color="primary"
                active-variant="soft"
                class="gap-0.5 rounded-md bg-muted p-0.5"
                @update:model-value="(v) => { if (v === 'purchase' || v === 'return' || v === 'transfer' || v === 'production') form.inboundType = v }"
              />
            </div>

            <div class="space-y-4">
              <div class="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2 2xl:grid-cols-4">
                <UFormField :label="text('入库单号', 'Inbound No.')" required :error="fieldErrors.inboundNo">
                  <UInput v-model="form.inboundNo" class="w-full font-mono text-xs" />
                </UFormField>
                <UFormField :label="text('关联来源单号', 'Source order No.')" required :error="fieldErrors.sourceOrderNo">
                  <UInput v-model="form.sourceOrderNo" class="w-full font-mono text-xs" />
                </UFormField>
                <UFormField :label="text('目标收货仓库', 'Target warehouse')" required :error="fieldErrors.warehouse">
                  <USelect
                    v-model="form.warehouse"
                    :items="['WH-SH01 华东一号智能仓', 'WH-SZ02 华南冷链保税仓', 'WH-BJ03 华北前置仓']"
                    class="w-full"
                    :placeholder="text('选择收货仓', 'Select warehouse')"
                  />
                </UFormField>
                <UFormField :label="text('货主名称', 'Cargo owner')" required :error="fieldErrors.ownerName">
                  <UInput v-model="form.ownerName" class="w-full" />
                </UFormField>

                <UFormField :label="text('预计到货时间 (ETA)', 'Expected arrival')">
                  <UInput v-model="form.eta" type="datetime-local" class="w-full tabular-nums" />
                </UFormField>
                <UFormField :label="text('作业优先级', 'Priority')">
                  <UToggleGroup
                    :model-value="form.priority"
                    :items="[
                      { value: 'normal', label: text('普通', 'Normal') },
                      { value: 'urgent', label: text('加急', 'Urgent') },
                      { value: 'crossdock', label: text('越库直通', 'Cross-dock') }
                    ]"
                    size="xs"
                    color="neutral"
                    active-color="neutral"
                    active-variant="outline"
                    class="gap-0.5 rounded-md bg-muted p-0.5"
                    @update:model-value="(v) => { if (v === 'normal' || v === 'urgent' || v === 'crossdock') form.priority = v }"
                  />
                </UFormField>
                <UFormField :label="text('存储温控层', 'Temp zone')" class="sm:col-span-2">
                  <UToggleGroup
                    :model-value="form.tempZone"
                    :items="[
                      { value: 'ambient', label: text('常温', 'Ambient') },
                      { value: 'controlled', label: text('恒温 15-25°C', '15-25°C') },
                      { value: 'chilled', label: text('冷藏 2-8°C', '2-8°C') },
                      { value: 'frozen', label: text('冷冻 -18°C', '-18°C') }
                    ]"
                    size="xs"
                    color="neutral"
                    active-color="info"
                    active-variant="soft"
                    class="gap-0.5 rounded-md bg-muted p-0.5"
                    @update:model-value="(v) => { if (v === 'ambient' || v === 'controlled' || v === 'chilled' || v === 'frozen') form.tempZone = v }"
                  />
                </UFormField>
              </div>

              <div
                v-if="isColdChain"
                class="grid grid-cols-1 items-end gap-4 rounded-lg border border-info/35 bg-info/5 p-3.5 sm:grid-cols-3"
              >
                <UFormField :label="text('温区下限 (°C)', 'Min temp (°C)')" required :error="fieldErrors.tempRange">
                  <UInput v-model.number="form.tempMin" type="number" class="w-full tabular-nums" />
                </UFormField>
                <UFormField :label="text('温区上限 (°C)', 'Max temp (°C)')" required :error="fieldErrors.tempRange">
                  <UInput v-model.number="form.tempMax" type="number" class="w-full tabular-nums" />
                </UFormField>
                <UFormField :error="fieldErrors.coldChainPreCoolCheck">
                  <USwitch
                    v-model="form.coldChainPreCoolCheck"
                    :label="text('已核验随车温度曲线与月台预冷', 'Verified data-logger & dock pre-cool')"
                    size="sm"
                  />
                </UFormField>
              </div>
            </div>
          </section>

          <!-- 02 · Supplier, Carrier & Dock -->
          <section :id="sectionIds.carrier" class="grid grid-cols-1 gap-6 px-5 py-6 sm:px-6 lg:grid-cols-[200px_minmax(0,1fr)]">
            <div class="space-y-2">
              <div class="flex items-center gap-2">
                <span class="font-mono text-xs font-semibold text-primary">02</span>
                <h3 class="text-sm font-semibold text-highlighted">
                  {{ text('承运与月台预约', 'Carrier & dock') }}
                </h3>
              </div>
              <p class="text-xs leading-5 text-muted">
                {{ text('登记来货供应商、承运车牌司机及预约卸货月台窗口。', 'Bind supplier, carrier plate, driver contact and unloading dock slot.') }}
              </p>
            </div>

            <div class="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2 2xl:grid-cols-4">
              <UFormField :label="text('供应商编码', 'Supplier code')">
                <UInput v-model="form.supplierCode" class="w-full font-mono text-xs" />
              </UFormField>
              <UFormField
                :label="text('供应商名称', 'Supplier name')"
                required
                :error="fieldErrors.supplierName"
                class="2xl:col-span-2"
              >
                <UInput v-model="form.supplierName" class="w-full" />
              </UFormField>
              <UFormField :label="text('承运物流商', 'Carrier')" required :error="fieldErrors.carrierName">
                <UInput v-model="form.carrierName" class="w-full" />
              </UFormField>

              <UFormField :label="text('车牌号', 'Plate No.')" required :error="fieldErrors.plateNo">
                <UInput v-model="form.plateNo" class="w-full font-mono text-xs" />
              </UFormField>
              <UFormField :label="text('司机姓名与手机', 'Driver & phone')" required :error="fieldErrors.driverPhone">
                <div class="flex gap-2">
                  <UInput v-model="form.driverName" class="w-24 shrink-0" :placeholder="text('姓名', 'Name')" />
                  <UInput v-model="form.driverPhone" class="min-w-0 flex-1 font-mono text-xs" :placeholder="text('手机号', 'Phone')" />
                </div>
              </UFormField>
              <UFormField :label="text('预约月台口', 'Dock gate')" required :error="fieldErrors.dockCode">
                <USelect
                  v-model="form.dockCode"
                  :items="['DOCK-A01', 'DOCK-A02', 'DOCK-A03', 'DOCK-B01', 'DOCK-B02', 'DOCK-B06']"
                  class="w-full font-mono text-xs"
                  :placeholder="text('分配月台', 'Select dock')"
                />
              </UFormField>
              <UFormField :label="text('卸货方式', 'Unloading method')">
                <USelect
                  v-model="form.unloadingMethod"
                  :items="['叉车托盘卸货', '人工散货分拣', '液压尾板直卸']"
                  class="w-full"
                />
              </UFormField>
            </div>
          </section>

          <!-- 03 · QC & Putaway Rules -->
          <section :id="sectionIds.qc" class="grid grid-cols-1 gap-6 px-5 py-6 sm:px-6 lg:grid-cols-[200px_minmax(0,1fr)]">
            <div class="space-y-2">
              <div class="flex items-center gap-2">
                <span class="font-mono text-xs font-semibold text-primary">03</span>
                <h3 class="text-sm font-semibold text-highlighted">
                  {{ text('质检与上架策略', 'QC & putaway') }}
                </h3>
              </div>
              <p class="text-xs leading-5 text-muted">
                {{ text('开启批次效期校验后，系统将强制核验明细行的批号与效期。', 'Batch/expiry toggle enforces line-item lot & expiration date rules.') }}
              </p>
            </div>

            <div class="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2 2xl:grid-cols-3">
              <UFormField :label="text('收货质检方案', 'QC mode')">
                <UToggleGroup
                  :model-value="form.qcPlan"
                  :items="[
                    { value: 'full', label: text('全检', '100% Full') },
                    { value: 'aql', label: text('AQL 抽检', 'AQL Sample') },
                    { value: 'skip', label: text('免检直上', 'Skip QC') }
                  ]"
                  size="xs"
                  color="neutral"
                  active-color="neutral"
                  active-variant="outline"
                  class="gap-0.5 rounded-md bg-muted p-0.5"
                  @update:model-value="(v) => { if (v === 'full' || v === 'aql' || v === 'skip') form.qcPlan = v }"
                />
              </UFormField>

              <UFormField :label="text('上架储位推荐策略', 'Putaway strategy')" required :error="fieldErrors.putawayStrategy">
                <USelect
                  v-model="form.putawayStrategy"
                  :items="['系统智能推荐库位', '固定拣选储位优先', 'FIFO 同批号合并冷库', '越库直发月台', '异常挂起待质检审批']"
                  class="w-full"
                />
              </UFormField>

              <UFormField :label="text('超收 / 差异容忍策略', 'Variance policy')">
                <USelect
                  v-model="form.variancePolicy"
                  :items="['严格按单收货', '允许超收 5%', '异常挂起待质检审批']"
                  class="w-full"
                />
              </UFormField>

              <div class="flex flex-wrap items-center gap-6 py-1 sm:col-span-2 2xl:col-span-3">
                <USwitch v-model="form.requireBatchExpiry" :label="text('强制校验批次号与有效期', 'Require batch & expiry')" size="sm" />
                <USwitch v-model="form.requireSnScan" :label="text('逐件扫描序列号 (SN)', 'Scan serial numbers (SN)')" size="sm" />
              </div>

              <UFormField :label="text('入库作业交接备注', 'Warehouse remarks')" class="sm:col-span-2 2xl:col-span-3">
                <UTextarea v-model="form.remarks" :rows="2" class="w-full" />
              </UFormField>
            </div>
          </section>

          <!-- 04 · Full-Width SKU Receiving & Bin Allocation Ledger -->
          <section :id="sectionIds.items" class="min-w-0 space-y-4 px-5 py-6 sm:px-6">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div class="flex items-center gap-2">
                  <span class="font-mono text-xs font-semibold text-primary">04</span>
                  <h3 class="text-sm font-semibold text-highlighted">
                    {{ text('SKU 收货明细与智能库位分配', 'SKU receiving & bin ledger') }}
                  </h3>
                  <UBadge
                    color="neutral"
                    variant="subtle"
                    size="xs"
                    class="tabular-nums"
                  >
                    {{ form.items.length }} SKU
                  </UBadge>
                </div>
                <p class="mt-0.5 text-xs text-muted">
                  {{ text('宽裕列宽直接编辑数量与储位编码，支持一键按单齐收及温区智能分配。', 'Generous ledger columns for batch, quantities, variance and zone-aware bin assignment.') }}
                </p>
              </div>

              <div class="flex flex-wrap items-center gap-1.5">
                <UButton
                  size="xs"
                  color="success"
                  variant="soft"
                  icon="i-lucide-check-check"
                  :label="text('一键按单齐收', 'Receive all matched')"
                  @click="receiveAllMatched"
                />
                <UButton
                  size="xs"
                  color="info"
                  variant="soft"
                  icon="i-lucide-wand-sparkles"
                  :label="text('智能分配库位', 'Auto-assign bins')"
                  @click="autoAssignBins"
                />
                <UButton
                  size="xs"
                  color="primary"
                  variant="soft"
                  icon="i-lucide-plus"
                  :label="text('添加 SKU 行', 'Add SKU')"
                  @click="addSkuRow"
                />
              </div>
            </div>

            <UAlert
              v-if="fieldErrors.items"
              color="error"
              variant="soft"
              :title="fieldErrors.items"
            />

            <ProScrollArea class="w-full min-w-0 rounded-lg border border-default">
              <table class="min-w-[890px] w-full border-collapse text-xs">
                <thead>
                  <tr class="border-b border-default bg-muted/40 text-left text-muted">
                    <th class="w-9 px-2.5 py-2.5 font-medium">
                      #
                    </th>
                    <th class="w-32 px-2 py-2.5 font-medium">
                      SKU
                    </th>
                    <th class="min-w-44 px-2 py-2.5 font-medium">
                      {{ text('商品名称与包装', 'Item & spec') }}
                    </th>
                    <th class="w-32 px-2 py-2.5 font-medium">
                      {{ text('批次 / 有效期', 'Batch / Expiry') }}
                    </th>
                    <th class="w-20 px-2 py-2.5 text-end font-medium">
                      {{ text('应收', 'Exp') }}
                    </th>
                    <th class="w-20 px-2 py-2.5 text-end font-medium">
                      {{ text('实收合格', 'Recv') }}
                    </th>
                    <th class="w-16 px-2 py-2.5 text-end font-medium">
                      {{ text('残次', 'Dmg') }}
                    </th>
                    <th class="w-28 px-2 py-2.5 font-medium">
                      {{ text('分配库位', 'Bin code') }}
                    </th>
                    <th class="w-22 px-2 py-2.5 font-medium">
                      {{ text('差异状态', 'Status') }}
                    </th>
                    <th class="w-10 px-2 py-2.5 text-end font-medium">
                      {{ text('操作', 'Act') }}
                    </th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-default">
                  <tr v-for="(row, idx) in form.items" :key="row.id" class="align-top hover:bg-muted/25">
                    <td class="px-3 py-3 font-mono text-muted tabular-nums">
                      {{ idx + 1 }}
                    </td>
                    <td class="px-2.5 py-2.5">
                      <UInput
                        v-model="row.sku"
                        size="xs"
                        class="w-full font-mono"
                        :color="fieldErrors[`row_${idx}_sku`] ? 'error' : 'neutral'"
                      />
                    </td>
                    <td class="space-y-1 px-2.5 py-2.5">
                      <UInput
                        v-model="row.name"
                        size="xs"
                        class="w-full"
                        :color="fieldErrors[`row_${idx}_name`] ? 'error' : 'neutral'"
                        :placeholder="text('SKU 商品名称', 'SKU name')"
                      />
                      <UInput v-model="row.spec" size="xs" class="w-full text-muted" />
                    </td>
                    <td class="space-y-1 px-2.5 py-2.5">
                      <UInput
                        v-model="row.batchNo"
                        size="xs"
                        class="w-full font-mono"
                        :color="fieldErrors[`row_${idx}_batch`] ? 'error' : 'neutral'"
                        :placeholder="text('批次号', 'Batch')"
                      />
                      <UInput
                        v-model="row.expDate"
                        type="date"
                        size="xs"
                        class="w-full tabular-nums"
                      />
                    </td>
                    <td class="px-2.5 py-2.5">
                      <UInput
                        v-model.number="row.expectedQty"
                        type="number"
                        min="0"
                        size="xs"
                        class="w-full text-end tabular-nums"
                      />
                    </td>
                    <td class="px-2.5 py-2.5">
                      <UInput
                        v-model.number="row.receivedQty"
                        type="number"
                        min="0"
                        size="xs"
                        class="w-full text-end tabular-nums"
                      />
                    </td>
                    <td class="px-2.5 py-2.5">
                      <UInput
                        v-model.number="row.damagedQty"
                        type="number"
                        min="0"
                        size="xs"
                        class="w-full text-end tabular-nums"
                      />
                    </td>
                    <td class="px-2.5 py-2.5">
                      <UInput
                        v-model="row.binCode"
                        size="xs"
                        class="w-full font-mono"
                        :color="fieldErrors[`row_${idx}_bin`] ? 'error' : 'neutral'"
                        placeholder="A01-01-01"
                      />
                    </td>
                    <td class="px-2.5 py-3">
                      <UBadge
                        :color="rowVariance(row).color"
                        variant="soft"
                        size="xs"
                        class="whitespace-nowrap"
                      >
                        {{ rowVariance(row).label }}
                      </UBadge>
                    </td>
                    <td class="px-2.5 py-2.5 text-end">
                      <UButton
                        size="xs"
                        color="error"
                        variant="ghost"
                        icon="i-lucide-trash-2"
                        square
                        :aria-label="text('删除 SKU 行', 'Remove SKU row')"
                        @click="removeSkuRow(idx)"
                      />
                    </td>
                  </tr>
                </tbody>
              </table>
            </ProScrollArea>

            <!-- Summary Footer -->
            <div class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-default bg-muted/25 px-4 py-3 text-xs tabular-nums">
              <div class="flex flex-wrap items-center gap-4">
                <span>{{ text('应收', 'Expected') }}: <strong class="font-semibold text-highlighted">{{ totals.expected }}</strong></span>
                <span>{{ text('实收合格', 'Received') }}: <strong class="font-semibold text-primary">{{ totals.received }}</strong></span>
                <span>{{ text('合格率', 'Pass rate') }}: <strong class="font-semibold text-success">{{ totals.passRate }}%</strong></span>
              </div>
              <div class="flex flex-wrap items-center gap-4">
                <span>{{ text('预计托盘', 'Est. pallets') }}: <strong class="font-semibold text-highlighted">{{ totals.pallets }}</strong></span>
                <span>{{ text('总重', 'Weight') }}: <strong class="font-semibold text-highlighted">{{ number(totals.weight) }} KG</strong></span>
                <span>{{ text('总体积', 'Volume') }}: <strong class="font-semibold text-highlighted">{{ totals.volume }} CBM</strong></span>
              </div>
            </div>
          </section>
        </div>
      </component>
    </div>

    <!-- Demo Receipt Modal -->
    <UModal
      v-model:open="receiptModalOpen"
      :title="text('WMS 入库收货与上架波次指令', 'WMS Putaway Task Dispatched')"
      :description="text('已生成库位上架任务指令与标准化作业报文（本地演示）。', 'Generated bin putaway instructions and normalized payload.')"
      :ui="{ content: 'sm:max-w-2xl' }"
    >
      <template #body>
        <div class="space-y-4 text-xs">
          <div class="grid grid-cols-2 gap-3 rounded-lg border border-default bg-muted/30 p-3.5 sm:grid-cols-3">
            <div>
              <p class="text-muted">
                {{ text('入库单号', 'Inbound No.') }}
              </p>
              <p class="mt-0.5 font-mono font-semibold text-highlighted">
                {{ form.inboundNo }}
              </p>
            </div>
            <div>
              <p class="text-muted">
                {{ text('目标仓库 / 月台', 'Warehouse / Dock') }}
              </p>
              <p class="mt-0.5 font-medium text-highlighted">
                {{ form.warehouse }} · {{ form.dockCode }}
              </p>
            </div>
            <div>
              <p class="text-muted">
                {{ text('实收 / 体积 / 托盘', 'Qty / Vol / Pallets') }}
              </p>
              <p class="mt-0.5 font-semibold text-primary tabular-nums">
                {{ totals.received }} · {{ totals.volume }} CBM · {{ totals.pallets }}P
              </p>
            </div>
          </div>

          <div class="flex items-center justify-between">
            <span class="font-medium text-highlighted">{{ text('WMS 入库波次报文', 'WMS Task Payload') }}</span>
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              :label="showJsonPayload ? text('收起 JSON', 'Hide JSON') : text('展开 JSON', 'Show JSON')"
              @click="showJsonPayload = !showJsonPayload"
            />
          </div>

          <ProScrollArea v-if="showJsonPayload" viewport-class="max-h-72 rounded-lg border border-default bg-muted/40 p-3">
            <pre class="font-mono text-[11px] leading-5">{{ JSON.stringify(form, null, 2) }}</pre>
          </ProScrollArea>
        </div>
      </template>
      <template #footer>
        <div class="flex w-full justify-end">
          <UButton size="sm" :label="text('完成', 'Done')" @click="receiptModalOpen = false" />
        </div>
      </template>
    </UModal>
  </div>
</template>
