<script setup lang="ts">
import type { WmsInboundFormData } from '../../../composables/useInboundOrders'

definePageMeta({
  layout: 'examples',
  tabTitle: '新建入库单',
  tabIcon: 'i-lucide-file-plus-2'
})

const { text, locale } = useLibraryLocale()
const route = useRoute()
const toast = useToast()
const { createOrder } = useInboundOrders()
const { setTabMeta, setTabDirty, closeTab } = useLayoutTabs()

const initialDraft = createEmptyInboundData()

watch(locale, () => {
  setTabMeta({ label: text('新建入库单', 'New inbound order'), icon: 'i-lucide-file-plus-2' }, route.path)
}, { immediate: true })

onMounted(() => {
  setTabMeta({ label: text('新建入库单', 'New inbound order'), icon: 'i-lucide-file-plus-2' }, route.path)
})

async function closeAndReturn() {
  const ownPath = route.path
  setTabDirty(false, ownPath)
  await navigateTo('/examples/inbound')
  await closeTab(ownPath)
}

async function onCreate(data: WmsInboundFormData) {
  const created = createOrder(data, 'receiving')
  toast.add({
    title: text('入库订单创建成功', 'Inbound order created'),
    description: `${created.inboundNo} · ${created.warehouse}`,
    color: 'success'
  })
  await closeAndReturn()
}

async function onSaveDraft(data: WmsInboundFormData) {
  const saved = createOrder(data, 'pending')
  toast.add({
    title: text('已暂存为待收货入库单', 'Saved as pending inbound order'),
    description: saved.inboundNo,
    color: 'neutral'
  })
  await closeAndReturn()
}
</script>

<template>
  <FormsWmsInboundForm
    mode="create"
    standalone
    :initial-data="initialDraft"
    order-status="pending"
    @update:dirty="dirty => setTabDirty(dirty, route.path)"
    @submit="onCreate"
    @save-draft="onSaveDraft"
    @cancel="closeAndReturn"
  />
</template>
