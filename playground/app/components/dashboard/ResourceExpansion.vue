<script setup lang="ts">
import type { AdminResource, DemoRow } from '../../../shared/resources'

const props = defineProps<{
  row: DemoRow
  config: AdminResource
  valueLabel: (key: string, value: any) => string
  showHistoryButton?: boolean
}>()
const emit = defineEmits<{
  history: [row: DemoRow]
}>()
const { text, locale } = useLibraryLocale()
const date = (value: string) => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
const active = ref('profile')
const navigation = computed(() => [
  { label: text('基本资料', 'Profile'), icon: 'i-lucide-settings-2', active: active.value === 'profile', onSelect: () => {
    active.value = 'profile'
  } },
  { label: text('记录信息', 'Record information'), icon: 'i-lucide-history', active: active.value === 'record', onSelect: () => {
    active.value = 'record'
  } }
])
const sections = computed(() => [
  { title: text('基本信息', 'Basic information'), icon: props.config.icon, fields: props.config.fields.filter(field => !['select', 'boolean', 'textarea'].includes(field.type ?? 'text')) },
  { title: text('状态与备注', 'Status & notes'), icon: 'i-lucide-sliders-horizontal', fields: props.config.fields.filter(field => ['select', 'boolean', 'textarea'].includes(field.type ?? 'text')) }
].filter(section => section.fields.length))
const recordFields = computed(() => [
  { label: 'ID', value: `#${props.row.id}` },
  { label: text('创建时间', 'Created'), value: props.row.createdAt ? date(props.row.createdAt) : '—' },
  { label: text('更新时间', 'Updated'), value: props.row.updatedAt ? date(props.row.updatedAt) : '—' }
])
</script>

<template>
  <div class="@container min-w-0 overflow-hidden">
    <div class="flex min-w-0 items-center rounded-md border border-default bg-muted px-2 in-[[data-resource-card]]:bg-muted/40">
      <UNavigationMenu
        :items="navigation"
        variant="pill"
        highlight
        class="-mb-px min-w-0 overflow-x-auto"
        :ui="{ root: 'py-1', item: 'py-0', list: 'gap-0', link: 'h-7 gap-1 px-2 py-1 text-xs after:-bottom-1', linkLeadingIcon: 'size-3.5' }"
      />
    </div>
    <div v-if="active === 'profile'" class="grid min-w-0 gap-3 pt-3 @xl:grid-cols-2">
      <section v-for="section in sections" :key="section.title" class="min-w-0 overflow-hidden rounded-(--ui-radius) border border-default">
        <header class="flex min-h-11 items-center gap-2 border-b border-default px-4 py-2.5">
          <span class="flex size-6 items-center justify-center rounded-(--ui-radius) bg-primary/10 text-primary"><UIcon :name="section.icon" class="size-4" /></span>
          <h3 class="text-xs font-semibold text-highlighted">
            {{ section.title }}
          </h3>
        </header>
        <dl class="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-x-5 gap-y-5 p-4">
          <div
            v-for="field in section.fields"
            :key="field.key"
            class="flex min-w-0 flex-col gap-1"
            :class="field.type === 'textarea' ? 'col-span-full' : ''"
          >
            <dt class="text-xs font-normal leading-4 text-muted">
              {{ text(...field.label) }}
            </dt>
            <dd class="min-w-0 whitespace-pre-wrap break-words text-sm font-medium leading-5 text-highlighted">
              {{ valueLabel(field.key, row[field.key]) || '—' }}
            </dd>
          </div>
        </dl>
      </section>
    </div>
    <div v-else class="mt-3 space-y-3 rounded-(--ui-radius) border border-default p-4">
      <dl class="grid gap-5 @md:grid-cols-3">
        <div v-for="field in recordFields" :key="field.label" class="flex min-w-0 flex-col gap-1">
          <dt class="text-xs leading-4 text-muted">
            {{ field.label }}
          </dt>
          <dd class="break-words text-sm font-medium leading-5 text-highlighted">
            {{ field.value }}
          </dd>
        </div>
      </dl>
      <div v-if="showHistoryButton" class="flex items-center justify-end border-t border-default pt-3">
        <UButton
          size="xs"
          color="neutral"
          variant="outline"
          icon="i-lucide-history"
          :label="text('查看完整变更历史', 'View full change history')"
          @click="emit('history', row)"
        />
      </div>
    </div>
  </div>
</template>
