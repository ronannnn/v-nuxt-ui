<script setup lang="ts">
import {
  createEmptyFreightData,
  useFreightOrders,
  type FreightDirection,
  type FreightOrderFormData
} from '../../composables/useFreightOrders'

const props = defineProps<{
  direction: FreightDirection
  mode: 'create' | 'edit'
}>()

const { text, locale } = useLibraryLocale()
const route = useRoute()
const toast = useToast()
const { getOrder, createOrder, updateOrder } = useFreightOrders()
const { setTabMeta, setTabDirty, closeTab } = useLayoutTabs()

const isImport = computed(() => props.direction === 'import')
const isEdit = computed(() => props.mode === 'edit')
const orderId = computed(() => Number(route.params.id))
const order = computed(() => isEdit.value ? getOrder(props.direction, orderId.value) : undefined)
const initialDraft = createEmptyFreightData(props.direction)
const dirZh = () => isImport.value ? '进口' : '出口'
const dirEn = () => isImport.value ? 'import' : 'export'
const dirCap = () => isImport.value ? 'Import' : 'Export'

function syncTitle() {
  setTabMeta({
    label: isEdit.value
      ? (order.value ? `${text(`编辑${dirZh()}`, `Edit ${dirEn()}`)} · ${order.value.orderNo}` : text(`编辑${dirZh()}货代单`, `Edit ${dirEn()} order`))
      : text(`新建${dirZh()}货代单`, `New ${dirEn()} order`),
    icon: isEdit.value ? 'i-lucide-file-pen-line' : 'i-lucide-file-plus-2'
  }, route.path)
}

watch([order, locale], syncTitle, { immediate: true })
onMounted(syncTitle)

async function closeAndReturn() {
  const ownPath = route.path
  setTabDirty(false, ownPath)
  await navigateTo(`/examples/freight/${props.direction}`)
  await closeTab(ownPath)
}

async function persist(asDraft: boolean, data: FreightOrderFormData) {
  const res = isEdit.value
    ? updateOrder(props.direction, orderId.value, data, asDraft ? undefined : (data.customsStatus === '已放行' ? 'ready' : 'in_progress'))
    : createOrder(props.direction, data, asDraft ? 'draft' : 'in_progress')
  if (res) {
    toast.add({
      title: asDraft
        ? text(isEdit.value ? `${dirZh()}货代单已暂存` : `已暂存为${dirZh()}货代草稿`, isEdit.value ? `${dirCap()} order saved` : `Saved as ${dirEn()} freight draft`)
        : text(isEdit.value ? `${dirZh()}货代单修改已提交` : `${dirZh()}货代订单提交成功`, isEdit.value ? `${dirCap()} order updated` : `${dirCap()} freight order submitted`),
      description: asDraft && !isEdit.value ? res.orderNo : `${res.orderNo}${asDraft ? '' : ` · ${res.customerName}`}`,
      color: asDraft ? 'neutral' : 'success'
    })
  }
  await closeAndReturn()
}
</script>

<template>
  <FormsFreightOrderForm
    v-if="!isEdit || order"
    :direction="direction"
    :mode="mode"
    :initial-data="isEdit && order ? order : initialDraft"
    :order-status="isEdit && order ? order.orderStatus : 'draft'"
    @update:dirty="dirty => setTabDirty(dirty, route.path)"
    @submit="persist(false, $event)"
    @save-draft="persist(true, $event)"
    @cancel="closeAndReturn"
  />
  <div v-else class="flex min-h-0 flex-1 items-center justify-center bg-default p-6">
    <UEmpty
      :title="text(`未找到对应${dirZh()}货代单`, `${dirCap()} freight order not found`)"
      :description="text('该订单可能已被删除，或页面刷新后重置了演示状态。', 'The order may have been deleted or reset on reload.')"
      icon="i-lucide-container"
      :actions="[{ label: text(`返回${dirZh()}货代订单`, `Back to ${dirEn()} orders`), onClick: closeAndReturn }]"
    />
  </div>
</template>
