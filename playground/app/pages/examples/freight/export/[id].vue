<script setup lang="ts">
import {
  useFreightOrders,
  type FreightOrderFormData
} from '../../../../composables/useFreightOrders'

defineOptions({ name: 'FreightExportEditPage' })
definePageMeta({
  layout: 'examples',
  tabIcon: 'i-lucide-file-pen-line'
})

const { text, locale } = useLibraryLocale()
const route = useRoute()
const toast = useToast()
const { getOrder, updateOrder } = useFreightOrders()
const { setTabMeta, setTabDirty, closeTab } = useLayoutTabs()

const orderId = computed(() => Number(route.params.id))
const order = computed(() => getOrder('export', orderId.value))

function syncTitle() {
  const label = order.value
    ? `${text('编辑出口', 'Edit export')} · ${order.value.orderNo}`
    : text('编辑出口货代单', 'Edit export order')
  setTabMeta({ label, icon: 'i-lucide-file-pen-line' }, route.path)
}

watch([order, locale], syncTitle, { immediate: true })
onMounted(syncTitle)

async function closeAndReturn() {
  const ownPath = route.path
  setTabDirty(false, ownPath)
  await navigateTo('/examples/freight/export')
  await closeTab(ownPath)
}

async function onUpdate(data: FreightOrderFormData) {
  const nextStatus = data.customsStatus === '已放行' ? 'ready' : 'in_progress'
  const updated = updateOrder('export', orderId.value, data, nextStatus)
  if (updated) {
    toast.add({
      title: text('出口货代单修改已提交', 'Export order updated'),
      description: `${updated.orderNo} · ${updated.customerName}`,
      color: 'success'
    })
  }
  await closeAndReturn()
}

async function onSaveDraft(data: FreightOrderFormData) {
  const updated = updateOrder('export', orderId.value, data)
  if (updated) {
    toast.add({
      title: text('出口货代单已暂存', 'Export order saved'),
      description: updated.orderNo,
      color: 'neutral'
    })
  }
  await closeAndReturn()
}
</script>

<template>
  <FormsFreightOrderForm
    v-if="order"
    direction="export"
    mode="edit"
    :initial-data="order"
    :order-status="order.orderStatus"
    @update:dirty="dirty => setTabDirty(dirty, route.path)"
    @submit="onUpdate"
    @save-draft="onSaveDraft"
    @cancel="closeAndReturn"
  />
  <div v-else class="flex min-h-0 flex-1 items-center justify-center bg-default p-6">
    <UEmpty
      :title="text('未找到对应出口货代单', 'Export freight order not found')"
      :description="text('该订单可能已被删除，或页面刷新后重置了演示状态。', 'The order may have been deleted or reset on reload.')"
      icon="i-lucide-container"
      :actions="[{ label: text('返回出口货代订单', 'Back to export orders'), onClick: closeAndReturn }]"
    />
  </div>
</template>
