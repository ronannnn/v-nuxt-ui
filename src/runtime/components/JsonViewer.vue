<script setup lang="ts">
import { computed } from 'vue'
import { useToast } from '#imports'
import { smartDiff } from '#v/utils/form/display'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

const props = defineProps<{
  value?: unknown
  oldValue?: unknown
  newValue?: unknown
  title?: string
  maxHeight?: string
}>()

const { text } = useLibraryLocale()
const toast = useToast()

function stringifyValue(val: unknown): string {
  if (val === undefined) return ''
  if (typeof val === 'string') {
    try {
      return JSON.stringify(JSON.parse(val), null, 2)
    } catch {
      return val
    }
  }
  try {
    return JSON.stringify(val, null, 2)
  } catch {
    return String(val)
  }
}

const isDiffMode = computed(() => props.oldValue !== undefined || props.newValue !== undefined)
const formattedSingle = computed(() => stringifyValue(props.value))
const diffParts = computed(() => {
  if (!isDiffMode.value) return []
  return smartDiff(stringifyValue(props.oldValue), stringifyValue(props.newValue))
})

async function copyContent() {
  const target = isDiffMode.value ? stringifyValue(props.newValue) : formattedSingle.value
  try {
    await navigator.clipboard.writeText(target)
    toast.add({ title: text('已复制到剪贴板', 'Copied to clipboard'), color: 'success' })
  } catch {
    toast.add({ title: text('复制失败', 'Copy failed'), color: 'error' })
  }
}
</script>

<template>
  <div class="overflow-hidden rounded-xl border border-default bg-default">
    <div class="flex items-center justify-between border-b border-default bg-muted/40 px-3.5 py-2 text-xs">
      <span class="font-medium text-highlighted">{{ title ?? (isDiffMode ? text('JSON 差异对比', 'JSON diff') : 'JSON') }}</span>
      <UButton
        size="xs"
        color="neutral"
        variant="ghost"
        icon="i-lucide-copy"
        :label="text('复制', 'Copy')"
        @click="copyContent"
      />
    </div>
    <pre
      class="overflow-auto p-3.5 font-mono text-xs leading-relaxed"
      :style="{ maxHeight: maxHeight ?? '320px' }"
    ><template v-if="isDiffMode"><span
      v-for="(part, idx) in diffParts"
      :key="idx"
      :class="part.added ? 'bg-success/15 text-success' : part.removed ? 'bg-error/15 text-error line-through' : 'text-default'"
    >{{ part.value }}</span></template><template v-else>{{ formattedSingle }}</template></pre>
  </div>
</template>
