<script setup lang="ts">
import {
  createEmptyFreightData,
  useFreightOrders,
  type FreightOrderFormData
} from '../../../../composables/useFreightOrders'

defineOptions({ name: 'FreightImportCreatePage' })
definePageMeta({
  layout: 'examples',
  tabTitle: '新建进口货代单',
  tabIcon: 'i-lucide-file-plus-2'
})

const { text, locale } = useLibraryLocale()
const route = useRoute()
const toast = useToast()
const { createOrder } = useFreightOrders()
const { setTabMeta, setTabDirty, closeTab } = useLayoutTabs()

const initialDraft = createEmptyFreightData('import')

watch(locale, () => {
  setTabMeta({ label: text('新建进口货代单', 'New import order'), icon: 'i-lucide-file-plus-2' }, route.path)
}, { immediate: true })

onMounted(() => {
  setTabMeta({ label: text('新建进口货代单', 'New import order'), icon: 'i-lucide-file-plus-2' }, route.path)
})

async function closeAndReturn() {
  const ownPath = route.path
  setTabDirty(false, ownPath)
  await navigateTo('/examples/freight/import')
  await closeTab(ownPath)
}

async function onCreate(data: FreightOrderFormData) {
  const created = createOrder('import', data, 'in_progress')
  toast.add({
    title: text('进口货代订单提交成功', 'Import freight order submitted'),
    description: `${created.orderNo} · ${created.customerName}`,
    color: 'success'
  })
  await closeAndReturn()
}

async function onSaveDraft(data: FreightOrderFormData) {
  const saved = createOrder('import', data, 'draft')
  toast.add({
    title: text('已暂存为进口货代草稿', 'Saved as import freight draft'),
    description: saved.orderNo,
    color: 'neutral'
  })
  await closeAndReturn()
}
</script>

<template>
  <FormsFreightOrderForm
    direction="import"
    mode="create"
    :initial-data="initialDraft"
    order-status="draft"
    @update:dirty="dirty => setTabDirty(dirty, route.path)"
    @submit="onCreate"
    @save-draft="onSaveDraft"
    @cancel="closeAndReturn"
  />
</template>
