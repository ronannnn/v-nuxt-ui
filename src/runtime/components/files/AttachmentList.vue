<script setup lang="ts">
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { detectFileKind, formatFileSize } from '#v/utils/download'
import type { UploadedAttachment } from './FileUploader.vue'

withDefaults(defineProps<{
  items: UploadedAttachment[]
  readonly?: boolean
  compact?: boolean
}>(), {
  readonly: false,
  compact: false
})

const emit = defineEmits<{
  preview: [item: UploadedAttachment, index: number]
  download: [item: UploadedAttachment]
  remove: [item: UploadedAttachment]
}>()

const { text } = useLibraryLocale()

function fileIcon(item: UploadedAttachment): string {
  const kind = detectFileKind(item)
  if (kind === 'image') return 'i-lucide-file-image'
  if (kind === 'pdf') return 'i-lucide-file-text'
  if (kind === 'spreadsheet') return 'i-lucide-file-spreadsheet'
  return 'i-lucide-file'
}
</script>

<template>
  <ul
    v-if="items.length"
    class="divide-y divide-default/80 overflow-hidden rounded-xl border border-default bg-default"
  >
    <li
      v-for="(item, idx) in items"
      :key="item.id"
      class="group flex items-center justify-between gap-3 px-3 transition-colors hover:bg-muted/25"
      :class="compact ? 'py-2' : 'py-2.5'"
    >
      <div class="flex min-w-0 flex-1 items-center gap-2.5">
        <span class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted/60 text-primary">
          <UIcon :name="fileIcon(item)" class="size-4" />
        </span>
        <div class="min-w-0 flex-1 space-y-0.5">
          <div class="flex items-center gap-2">
            <span class="truncate text-xs font-medium text-highlighted">{{ item.name }}</span>
            <UBadge
              v-if="item.status === 'error'"
              :label="text('失败', 'Failed')"
              color="error"
              variant="subtle"
              size="xs"
            />
          </div>
          <div class="flex items-center gap-2 text-[11px] tabular-nums whitespace-nowrap text-muted">
            <span>{{ formatFileSize(item.size) }}</span>
            <span v-if="item.uploadedAt">· {{ item.uploadedAt }}</span>
          </div>
          <UProgress
            v-if="item.status === 'uploading'"
            :model-value="item.progress ?? 30"
            size="2xs"
            color="primary"
            class="mt-1"
          />
        </div>
      </div>

      <div class="flex shrink-0 items-center gap-0.5">
        <UTooltip :text="text('预览', 'Preview')">
          <UButton
            size="xs"
            color="neutral"
            variant="ghost"
            square
            icon="i-lucide-eye"
            :aria-label="text('预览附件', 'Preview attachment')"
            @click="emit('preview', item, idx)"
          />
        </UTooltip>
        <UTooltip :text="text('下载', 'Download')">
          <UButton
            size="xs"
            color="neutral"
            variant="ghost"
            square
            icon="i-lucide-download"
            :aria-label="text('下载附件', 'Download attachment')"
            @click="emit('download', item)"
          />
        </UTooltip>
        <UTooltip v-if="!readonly" :text="text('移除', 'Remove')">
          <UButton
            size="xs"
            color="error"
            variant="ghost"
            square
            icon="i-lucide-trash-2"
            :aria-label="text('移除附件', 'Remove attachment')"
            @click="emit('remove', item)"
          />
        </UTooltip>
      </div>
    </li>
  </ul>
</template>
