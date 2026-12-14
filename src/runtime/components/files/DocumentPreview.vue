<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { detectFileKind, triggerFileDownloadFromUrl } from '#v/utils/download'
import type { UploadedAttachment } from './FileUploader.vue'

const props = withDefaults(defineProps<{
  items: UploadedAttachment[]
  initialIndex?: number
  title?: string
}>(), {
  initialIndex: 0,
  title: undefined
})

const open = defineModel<boolean>('open', { default: false })
const activeIndex = ref(props.initialIndex)
const zoom = ref(100)
const rotation = ref(0)

const { text } = useLibraryLocale()

watch(() => [open.value, props.initialIndex] as const, ([isOpen, nextIdx]) => {
  if (isOpen) {
    activeIndex.value = Math.min(Math.max(0, nextIdx), Math.max(0, props.items.length - 1))
    zoom.value = 100
    rotation.value = 0
  }
})

const current = computed(() => props.items[activeIndex.value])

const previewKind = computed<'image' | 'pdf' | 'text' | 'unsupported'>(() => {
  const item = current.value
  if (!item) return 'unsupported'
  const kind = detectFileKind(item)
  return kind === 'image' || kind === 'pdf' || kind === 'text' ? kind : 'unsupported'
})

function step(delta: -1 | 1) {
  const next = activeIndex.value + delta
  if (next >= 0 && next < props.items.length) {
    activeIndex.value = next
    zoom.value = 100
    rotation.value = 0
  }
}

function handlePrint() {
  if (import.meta.client) window.print()
}

function handleDownload() {
  if (current.value?.url) {
    triggerFileDownloadFromUrl(current.value.url, current.value.name)
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="title ?? current?.name ?? text('单证预览', 'Document preview')"
    :description="current ? `${activeIndex + 1} / ${items.length}` : undefined"
    :ui="{
      content: 'sm:max-w-4xl',
      body: 'p-0 sm:p-0 bg-muted/25'
    }"
  >
    <template #body>
      <div class="flex items-center justify-between border-b border-default bg-default px-4 py-2 text-xs">
        <div class="flex items-center gap-1.5">
          <UButton
            size="xs"
            color="neutral"
            variant="outline"
            square
            icon="i-lucide-chevron-left"
            :disabled="activeIndex <= 0"
            @click="step(-1)"
          />
          <span class="px-1.5 font-mono text-[11px] tabular-nums text-muted">
            {{ items.length ? `${activeIndex + 1} / ${items.length}` : '0 / 0' }}
          </span>
          <UButton
            size="xs"
            color="neutral"
            variant="outline"
            square
            icon="i-lucide-chevron-right"
            :disabled="activeIndex >= items.length - 1"
            @click="step(1)"
          />
        </div>

        <div class="flex items-center gap-1">
          <template v-if="previewKind === 'image'">
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              square
              icon="i-lucide-zoom-out"
              :disabled="zoom <= 50"
              @click="zoom = Math.max(50, zoom - 25)"
            />
            <span class="w-11 text-center font-mono text-[11px] tabular-nums text-muted">{{ zoom }}%</span>
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              square
              icon="i-lucide-zoom-in"
              :disabled="zoom >= 200"
              @click="zoom = Math.min(200, zoom + 25)"
            />
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              square
              icon="i-lucide-rotate-cw"
              @click="rotation = (rotation + 90) % 360"
            />
            <USeparator orientation="vertical" class="mx-1 h-4" />
          </template>
          <UButton
            size="xs"
            color="neutral"
            variant="ghost"
            icon="i-lucide-printer"
            :label="text('打印', 'Print')"
            @click="handlePrint"
          />
          <UButton
            v-if="current?.url"
            size="xs"
            color="primary"
            variant="soft"
            icon="i-lucide-download"
            :label="text('下载', 'Download')"
            @click="handleDownload"
          />
        </div>
      </div>

      <div class="flex h-[62vh] items-center justify-center overflow-auto p-6">
        <template v-if="!current">
          <UEmpty
            icon="i-lucide-file-x"
            :title="text('无可预览文件', 'No document selected')"
          />
        </template>
        <img
          v-else-if="previewKind === 'image' && current.url"
          :src="current.url"
          :alt="current.name"
          class="max-h-full max-w-full rounded-lg border border-default bg-default object-contain transition-transform duration-150"
          :style="{ transform: `scale(${zoom / 100}) rotate(${rotation}deg)` }"
        >
        <iframe
          v-else-if="previewKind === 'pdf' && current.url"
          :src="current.url"
          :title="current.name"
          class="h-full w-full rounded-lg border border-default bg-default"
        />
        <pre
          v-else-if="previewKind === 'text' && current.textPreview"
          class="h-full w-full overflow-auto rounded-lg border border-default bg-default p-4 font-mono text-xs leading-6 text-default"
        >{{ current.textPreview }}</pre>
        <UEmpty
          v-else
          icon="i-lucide-file-check-2"
          :title="current.name"
          :description="text('该文件格式不支持浏览器直接渲染，请点击右上角「下载」本地打开。', 'Direct browser preview unavailable for this format. Download to view locally.')"
        />
      </div>
    </template>
  </UModal>
</template>
