<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { useToast } from '#imports'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { copyTextWithToast, writeClipboardText } from '#v/utils/clipboard'

const props = withDefaults(defineProps<{
  value: string | number
  display?: string
  mono?: boolean
  silent?: boolean
  alwaysShowIcon?: boolean
  truncate?: boolean
}>(), {
  display: undefined,
  mono: true,
  silent: true,
  alwaysShowIcon: false,
  truncate: true
})

const { text } = useLibraryLocale()
const toast = useToast()
const copied = ref(false)
let resetTimer: ReturnType<typeof setTimeout> | undefined

async function copy() {
  const raw = String(props.value ?? '')
  if (!raw) return
  const ok = props.silent
    ? await writeClipboardText(raw)
    : await copyTextWithToast(raw, toast, {
        success: text('已复制到剪贴板', 'Copied to clipboard'),
        error: text('无法复制到剪贴板', 'Could not copy to clipboard'),
        icon: 'i-lucide-check'
      })
  if (ok) {
    copied.value = true
    if (resetTimer) clearTimeout(resetTimer)
    resetTimer = setTimeout(() => {
      copied.value = false
    }, 1600)
  } else if (props.silent) {
    toast.add({ title: text('无法复制到剪贴板', 'Could not copy to clipboard'), color: 'error' })
  }
}

onBeforeUnmount(() => {
  if (resetTimer) clearTimeout(resetTimer)
})
</script>

<template>
  <button
    type="button"
    class="group inline-flex max-w-full cursor-pointer items-center gap-1 rounded px-1 py-0.5 text-left transition-colors hover:bg-muted/70"
    :title="text('点击复制', 'Click to copy')"
    @click.stop="copy"
  >
    <span
      :class="[
        mono ? 'font-mono tabular-nums' : '',
        truncate ? 'truncate' : ''
      ]"
    >
      {{ display ?? value }}
    </span>
    <UIcon
      :name="copied ? 'i-lucide-check' : 'i-lucide-copy'"
      class="size-3 shrink-0 transition-opacity"
      :class="copied
        ? 'text-success opacity-100'
        : alwaysShowIcon
          ? 'text-dimmed opacity-80 group-hover:text-highlighted group-hover:opacity-100'
          : 'text-dimmed opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'"
    />
  </button>
</template>
