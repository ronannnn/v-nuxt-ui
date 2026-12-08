<script setup lang="ts">
import type { WmsInboundFormData } from '../../../composables/useInboundOrders'

definePageMeta({
  layout: 'examples',
  tabIcon: 'i-lucide-file-pen-line'
})

const { text, locale } = useLibraryLocale()
const route = useRoute()
const toast = useToast()
const { getOrder, updateOrder } = useInboundOrders()
const { setTabMeta, setTabDirty, closeTab } = useLayoutTabs()

const orderId = computed(() => Number(route.params.id))
const order = computed(() => getOrder(orderId.value))

function syncTitle() {
  const label = order.value
    ? `${text('编辑', 'Edit')} · ${order.value.inboundNo}`
    : text('编辑入库单', 'Edit inbound')
  setTabMeta({ label, icon: 'i-lucide-file-pen-line' }, route.path)
}

watch([order, locale], syncTitle, { immediate: true })
onMounted(syncTitle)

async function closeAndReturn() {
  const ownPath = route.path
  setTabDirty(false, ownPath)
  await navigateTo('/examples/inbound')
  await closeTab(ownPath)
}

async function onUpdate(data: WmsInboundFormData) {
  const updated = updateOrder(orderId.value, data, 'completed')
  if (updated) {
    toast.add({
      title: text('入库单修改已保存', 'Inbound order updated'),
      description: `${updated.inboundNo} · ${updated.warehouse}`,
      color: 'success'
    })
  }
  await closeAndReturn()
}

async function onSaveDraft(data: WmsInboundFormData) {
  const updated = updateOrder(orderId.value, data)
  if (updated) {
    toast.add({
      title: text('入库单草稿已更新', 'Inbound draft updated'),
      description: updated.inboundNo,
      color: 'neutral'
    })
  }
  await closeAndReturn()
}
</script>

<template>
  <FormsWmsInboundForm
    v-if="order"
    mode="edit"
    standalone
    :initial-data="order"
    :order-status="order.status"
    @update:dirty="dirty => setTabDirty(dirty, route.path)"
    @submit="onUpdate"
    @save-draft="onSaveDraft"
    @cancel="closeAndReturn"
  />
  <div v-else class="flex min-h-0 flex-1 items-center justify-center bg-default p-6">
    <UEmpty
      :title="text('未找到对应入库单', 'Inbound order not found')"
      :description="text('该入库单可能已被删除，或页面已刷新重置演示数据。', 'The order may have been deleted or reset on reload.')"
      icon="i-lucide-warehouse"
      :actions="[{ label: text('返回入库订单列表', 'Back to inbound orders'), onClick: closeAndReturn }]"
    />
  </div>
</template>
