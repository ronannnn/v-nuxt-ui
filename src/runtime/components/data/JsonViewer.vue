<script setup lang="ts">
import { computed, ref } from 'vue'
import { useToast } from '#imports'
import { computeLineDiff, countDiffStats, stringifyDiffValue } from '#v/utils/lineDiff'
import { copyTextWithToast } from '#v/utils/clipboard'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

const props = withDefaults(defineProps<{
  value?: unknown
  oldValue?: unknown
  newValue?: unknown
  title?: string
  maxHeight?: string
  searchable?: boolean
  onlyChanged?: boolean
}>(), {
  value: undefined,
  oldValue: undefined,
  newValue: undefined,
  title: undefined,
  maxHeight: '320px',
  searchable: true,
  onlyChanged: false
})

const { text } = useLibraryLocale()
const toast = useToast()

const query = ref('')
const showOnlyChanged = ref(props.onlyChanged)

const isDiffMode = computed(() => props.oldValue !== undefined || props.newValue !== undefined)
const formattedSingle = computed(() => stringifyDiffValue(props.value))

const diffLines = computed(() => {
  if (!isDiffMode.value) return []
  return computeLineDiff(stringifyDiffValue(props.oldValue), stringifyDiffValue(props.newValue))
})

const diffStats = computed(() => countDiffStats(diffLines.value))

const visibleDiffLines = computed(() => {
  const q = query.value.trim().toLowerCase()
  return diffLines.value.filter((line) => {
    if (showOnlyChanged.value && line.type === 'context') return false
    if (q && !line.value.toLowerCase().includes(q)) return false
    return true
  })
})

const visibleSingleLines = computed(() => {
  const raw = formattedSingle.value ? formattedSingle.value.split('\n') : []
  const q = query.value.trim().toLowerCase()
  return raw
    .map((line, index) => ({ lineNumber: index + 1, value: line }))
    .filter(item => !q || item.value.toLowerCase().includes(q))
})

function copyContent() {
  const target = isDiffMode.value ? stringifyDiffValue(props.newValue) : formattedSingle.value
  return copyTextWithToast(target, toast, {
    success: text('已复制到剪贴板', 'Copied to clipboard'),
    error: text('复制失败', 'Copy failed')
  })
}
</script>

<template>
  <div class="overflow-hidden rounded-xl border border-default bg-default">
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-default bg-muted/35 px-3.5 py-2 text-xs">
      <div class="flex items-center gap-2">
        <span class="font-medium text-highlighted">{{ title ?? (isDiffMode ? text('JSON 差异对比', 'JSON diff') : 'JSON') }}</span>
        <template v-if="isDiffMode">
          <UBadge
            v-if="diffStats.added"
            :label="`+${diffStats.added}`"
            color="success"
            variant="subtle"
            size="xs"
            class="font-mono tabular-nums"
          />
          <UBadge
            v-if="diffStats.removed"
            :label="`-${diffStats.removed}`"
            color="error"
            variant="subtle"
            size="xs"
            class="font-mono tabular-nums"
          />
        </template>
      </div>
      <div class="flex items-center gap-1.5">
        <UInput
          v-if="searchable"
          v-model="query"
          size="xs"
          icon="i-lucide-search"
          :placeholder="text('过滤字段...', 'Filter lines...')"
          class="w-36"
        >
          <template v-if="query" #trailing>
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              square
              icon="i-lucide-x"
              @click="query = ''"
            />
          </template>
        </UInput>
        <UButton
          v-if="isDiffMode"
          size="xs"
          :color="showOnlyChanged ? 'primary' : 'neutral'"
          :variant="showOnlyChanged ? 'soft' : 'ghost'"
          :label="text('仅看差异', 'Diff only')"
          @click="showOnlyChanged = !showOnlyChanged"
        />
        <UButton
          size="xs"
          color="neutral"
          variant="ghost"
          icon="i-lucide-copy"
          :label="text('复制', 'Copy')"
          @click="copyContent"
        />
      </div>
    </div>

    <div
      class="overflow-auto font-mono text-xs leading-6"
      :style="{ maxHeight }"
    >
      <template v-if="isDiffMode">
        <div
          v-if="!visibleDiffLines.length"
          class="px-4 py-6 text-center text-muted"
        >
          {{ query ? text('没有匹配的差异行', 'No matching diff lines') : text('两个快照内容完全一致', 'No differences found') }}
        </div>
        <div
          v-for="(line, idx) in visibleDiffLines"
          v-else
          :key="idx"
          class="flex items-start gap-2 px-3 whitespace-pre"
          :class="line.type === 'added'
            ? 'bg-success/10 text-success'
            : line.type === 'removed'
              ? 'bg-error/10 text-error'
              : 'text-default'"
        >
          <span class="w-8 shrink-0 select-none text-right text-[11px] tabular-nums text-dimmed">
            {{ line.oldLine ?? '' }}
          </span>
          <span class="w-8 shrink-0 select-none text-right text-[11px] tabular-nums text-dimmed">
            {{ line.newLine ?? '' }}
          </span>
          <span class="w-3 shrink-0 select-none font-semibold">
            {{ line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' ' }}
          </span>
          <span class="min-w-0 flex-1">{{ line.value }}</span>
        </div>
      </template>

      <template v-else>
        <div
          v-if="!visibleSingleLines.length"
          class="px-4 py-6 text-center text-muted"
        >
          {{ text('没有匹配的行', 'No matching lines') }}
        </div>
        <div
          v-for="item in visibleSingleLines"
          v-else
          :key="item.lineNumber"
          class="flex items-start gap-3 px-3 whitespace-pre hover:bg-muted/35"
        >
          <span class="w-8 shrink-0 select-none text-right text-[11px] tabular-nums text-dimmed">
            {{ item.lineNumber }}
          </span>
          <span class="min-w-0 flex-1 text-default">{{ item.value }}</span>
        </div>
      </template>
    </div>
  </div>
</template>
