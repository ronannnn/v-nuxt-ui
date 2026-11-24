<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import TruncateTooltip from '#v/components/TruncateTooltip.vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<{
  text: string
  copyable?: boolean
}>(), {
  copyable: true
})

const { text: t } = useLibraryLocale()
const copied = ref(false)
let resetTimer: ReturnType<typeof setTimeout> | undefined

onBeforeUnmount(() => {
  if (resetTimer) clearTimeout(resetTimer)
})

const isEmpty = computed(() => props.text === '' || props.text === '—')

async function copyText() {
  if (isEmpty.value || !props.copyable) return
  try {
    await navigator.clipboard.writeText(props.text)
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
  <span
    v-if="isEmpty"
    v-bind="$attrs"
    data-table-text
    class="text-dimmed select-none"
  >
    —
  </span>
  <div v-else data-table-cell-content class="group/cell inline-flex w-fit min-w-0 max-w-full items-start gap-1 align-middle">
    <TruncateTooltip
      :text="text"
      focusable
      data-table-text
      v-bind="$attrs"
      class="w-auto! shrink"
    />
    <button
      v-if="copyable"
      type="button"
      data-no-row-click
      data-table-cell-copy
      class="pointer-events-none inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded text-dimmed opacity-0 transition-opacity hover:bg-elevated hover:text-highlighted group-hover/cell:pointer-events-auto group-hover/cell:opacity-100 pointer-coarse:pointer-events-auto pointer-coarse:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-primary"
      :class="copied ? 'pointer-events-auto opacity-100 text-success' : ''"
      :aria-label="copied ? t('已复制', 'Copied') : t('复制单元格内容', 'Copy cell value')"
      :title="copied ? t('已复制', 'Copied') : t('复制', 'Copy')"
      @click.stop.prevent="copyText"
      @dblclick.stop
    >
      <UIcon :name="copied ? 'i-lucide-check' : 'i-lucide-copy'" class="size-3.5" />
    </button>
  </div>
</template>
