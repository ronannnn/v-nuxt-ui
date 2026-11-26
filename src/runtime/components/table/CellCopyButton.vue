<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

const props = defineProps<{ text: string | (() => string), label?: string }>()
const { text: t } = useLibraryLocale()
const copied = ref(false)
let resetTimer: ReturnType<typeof setTimeout> | undefined

onBeforeUnmount(() => {
  if (resetTimer) clearTimeout(resetTimer)
})

async function copyText() {
  const value = typeof props.text === 'function' ? props.text() : props.text
  if (!value || value === '—') return
  try {
    await navigator.clipboard.writeText(value)
    copied.value = true
    if (resetTimer) clearTimeout(resetTimer)
    resetTimer = setTimeout(() => {
      copied.value = false
      resetTimer = undefined
    }, 1500)
  } catch {
    // Ignore clipboard rejection in restricted contexts.
  }
}
</script>

<template>
  <button
    type="button"
    data-no-row-click
    data-table-cell-copy
    class="pointer-events-none inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded text-dimmed opacity-0 transition-opacity hover:bg-elevated hover:text-highlighted group-hover/cell:pointer-events-auto group-hover/cell:opacity-100 pointer-coarse:pointer-events-auto pointer-coarse:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-primary"
    :class="copied ? 'pointer-events-auto opacity-100 text-success' : ''"
    :aria-label="copied ? t('已复制', 'Copied') : (label ?? t('复制单元格内容', 'Copy cell value'))"
    :title="copied ? t('已复制', 'Copied') : t('复制', 'Copy')"
    @click.stop.prevent="copyText"
    @dblclick.stop
  >
    <UIcon :name="copied ? 'i-lucide-check' : 'i-lucide-copy'" class="size-3.5" />
  </button>
</template>
