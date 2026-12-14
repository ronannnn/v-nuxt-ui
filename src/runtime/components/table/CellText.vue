<script setup lang="ts">
import { computed } from 'vue'
import TruncateTooltip from '#v/components/common/TruncateTooltip.vue'
import CellCopyButton from './CellCopyButton.vue'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<{
  text: string
  copyable?: boolean
}>(), {
  copyable: true
})

const isEmpty = computed(() => props.text === '' || props.text === '—')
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
    <CellCopyButton v-if="copyable" :text="text" />
  </div>
</template>
