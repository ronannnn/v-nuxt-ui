<script setup lang="ts">
import { computed } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

const props = defineProps<{
  localDraft: Record<string, any>
  remoteRow: Record<string, any>
  fieldLabels?: Record<string, string>
}>()

const emit = defineEmits<{
  useRemote: []
  overwriteRemote: []
}>()

const open = defineModel<boolean>('open', { required: true })
const { text } = useLibraryLocale()

function formatValue(val: unknown): string {
  if (val === undefined || val === null) return '—'
  if (typeof val === 'object') {
    try {
      return JSON.stringify(val)
    } catch {
      return String(val)
    }
  }
  return String(val)
}

const diffs = computed(() => {
  const keys = new Set([
    ...Object.keys(props.localDraft ?? {}),
    ...Object.keys(props.remoteRow ?? {})
  ])
  const ignored = new Set(['id', 'version', 'createdAt', 'updatedAt'])
  const rows: { key: string, label: string, localVal: string, remoteVal: string }[] = []
  for (const key of keys) {
    if (ignored.has(key)) continue
    const localVal = formatValue(props.localDraft?.[key])
    const remoteVal = formatValue(props.remoteRow?.[key])
    if (localVal !== remoteVal) {
      rows.push({
        key,
        label: props.fieldLabels?.[key] ?? key,
        localVal,
        remoteVal
      })
    }
  }
  return rows
})
</script>

<template>
  <UModal
    v-model:open="open"
    :title="text('版本冲突 (409)', 'Version conflict (409)')"
    :description="text('该记录已被其他用户更新，请选择保留远端最新版本或用当前草稿覆盖。', 'This record was modified elsewhere. Choose whether to load the latest remote version or overwrite with your local draft.')"
  >
    <template #body>
      <div class="space-y-3">
        <div class="flex items-center justify-between text-xs text-muted">
          <span>{{ text('本地基线版本', 'Local base version') }}: v{{ localDraft?.version ?? '—' }}</span>
          <span>{{ text('远端最新版本', 'Remote latest version') }}: v{{ remoteRow?.version ?? '—' }}</span>
        </div>
        <div v-if="diffs.length" class="divide-y divide-default rounded-lg border border-default">
          <div
            v-for="row in diffs"
            :key="row.key"
            class="grid grid-cols-3 gap-3 p-3 text-xs"
          >
            <div class="font-medium text-highlighted">
              {{ row.label }}
            </div>
            <div class="rounded bg-warning/10 px-2 py-1 text-warning">
              <div class="text-[10px] uppercase opacity-75">
                {{ text('当前草稿', 'Your draft') }}
              </div>
              <div class="mt-0.5 break-words font-medium">
                {{ row.localVal }}
              </div>
            </div>
            <div class="rounded bg-info/10 px-2 py-1 text-info">
              <div class="text-[10px] uppercase opacity-75">
                {{ text('远端最新', 'Remote value') }}
              </div>
              <div class="mt-0.5 break-words font-medium">
                {{ row.remoteVal }}
              </div>
            </div>
          </div>
        </div>
        <p v-else class="text-xs text-muted">
          {{ text('仅版本号发生变化，当前修改字段与远端无直接冲突。', 'Only the version number changed; your edited fields do not conflict directly.') }}
        </p>
      </div>
    </template>
    <template #footer>
      <UButton
        color="neutral"
        variant="outline"
        icon="i-lucide-refresh-cw"
        :label="text('加载远端最新数据', 'Use remote version')"
        @click="emit('useRemote')"
      />
      <UButton
        color="warning"
        icon="i-lucide-check"
        :label="text('基于最新版本继续保存', 'Rebase & keep my draft')"
        @click="emit('overwriteRemote')"
      />
    </template>
  </UModal>
</template>
