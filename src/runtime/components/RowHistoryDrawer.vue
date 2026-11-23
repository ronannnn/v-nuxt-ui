<script setup lang="ts">
import { computed } from 'vue'
import type { TimelineItem } from '@nuxt/ui'
import type { RowHistoryEntry } from '#v/infra/contracts'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { TIME_ZONE } from '#v/constants/time'

const props = defineProps<{
  title?: string
  description?: string
  entries: RowHistoryEntry[]
  loading?: boolean
  error?: string
  fieldLabels?: Record<string, string>
}>()

const open = defineModel<boolean>('open', { required: true })
const { text, locale } = useLibraryLocale()

function operationLabel(op?: string) {
  if (op === 'create') return text('创建记录', 'Created record')
  if (op === 'delete') return text('删除记录', 'Deleted record')
  return text('更新字段', 'Updated fields')
}

function operationIcon(op?: string) {
  if (op === 'create') return 'i-lucide-plus-circle'
  if (op === 'delete') return 'i-lucide-trash-2'
  return 'i-lucide-file-pen-line'
}

const timelineItems = computed<TimelineItem[]>(() =>
  props.entries.map((entry) => {
    const ver = entry.rowVersion ?? entry.version
    const actor = entry.actorId ?? entry.createdBy ?? entry.updatedBy
    return {
      title: `${operationLabel(entry.operation)}${ver ? ` · v${ver}` : ''}`,
      description: `${entry.actorName || (actor ? `#${actor}` : text('系统', 'System'))}`,
      date: new Date(entry.createdAt).toLocaleString(locale.value, { timeZone: TIME_ZONE }),
      icon: operationIcon(entry.operation),
      entry
    }
  })
)

function entryChanges(entry: RowHistoryEntry) {
  if (entry.changes && Object.keys(entry.changes).length) {
    return Object.entries(entry.changes).map(([field, diff]) => ({
      field,
      label: props.fieldLabels?.[field] ?? field,
      before: diff.before === undefined || diff.before === null || diff.before === '' ? '—' : String(diff.before),
      after: diff.after === undefined || diff.after === null || diff.after === '' ? '—' : String(diff.after)
    }))
  }
  if (entry.key) {
    return [{
      field: entry.key,
      label: props.fieldLabels?.[entry.key] ?? entry.key,
      before: entry.oldValue ? entry.oldValue : '—',
      after: entry.newValue ? entry.newValue : '—'
    }]
  }
  return []
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="title ?? text('变更历史', 'Change history')"
    :description="description ?? text('按时间倒序展示当前记录的审计轨迹。', 'Audit trail for the selected record in reverse chronological order.')"
    :ui="{ content: 'w-full max-w-lg' }"
  >
    <template #body>
      <div v-if="loading" class="space-y-4">
        <USkeleton v-for="i in 4" :key="i" class="h-16" />
      </div>
      <UAlert
        v-else-if="error"
        color="error"
        variant="soft"
        :title="error"
      />
      <UEmpty
        v-else-if="!entries.length"
        icon="i-lucide-history"
        :title="text('暂无变更历史', 'No history entries')"
        :description="text('当前记录还没有审计变更记录。', 'No audit events have been recorded for this item yet.')"
      />
      <UTimeline
        v-else
        :items="timelineItems"
        size="sm"
      >
        <template #description="{ item }">
          <div class="space-y-2">
            <p class="text-xs text-muted">
              {{ item.description }}
            </p>
            <div
              v-if="entryChanges((item as any).entry).length"
              class="rounded-lg border border-default bg-muted/40 p-2.5 space-y-1.5 text-xs"
            >
              <div
                v-for="change in entryChanges((item as any).entry)"
                :key="change.field"
                class="flex flex-wrap items-center gap-1.5"
              >
                <span class="font-medium text-highlighted">{{ change.label }}:</span>
                <span class="line-through text-dimmed">{{ change.before }}</span>
                <UIcon name="i-lucide-arrow-right" class="size-3 text-dimmed" />
                <span class="font-medium text-default">{{ change.after }}</span>
              </div>
            </div>
          </div>
        </template>
      </UTimeline>
    </template>
  </USlideover>
</template>
