<script setup lang="ts">
import { computed, ref } from 'vue'
import { useToast } from '#imports'
import { computeLineDiff, countDiffStats, stringifyDiffValue } from '#v/utils/lineDiff'
import { copyTextWithToast } from '#v/utils/clipboard'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import ScrollArea from '#v/components/common/ScrollArea.vue'

const props = withDefaults(defineProps<{
  oldValue: unknown
  newValue: unknown
  title?: string
  mode?: 'unified' | 'split'
  onlyChanged?: boolean
  maxHeight?: string
}>(), {
  title: undefined,
  mode: 'unified',
  onlyChanged: false,
  maxHeight: '360px'
})

const { text } = useLibraryLocale()
const toast = useToast()

const viewMode = ref<'unified' | 'split'>(props.mode)
const showOnlyChanged = ref(props.onlyChanged)

const rawOld = computed(() => stringifyDiffValue(props.oldValue))
const rawNew = computed(() => stringifyDiffValue(props.newValue))
const diffLines = computed(() => computeLineDiff(rawOld.value, rawNew.value))

const stats = computed(() => countDiffStats(diffLines.value))

const filteredUnified = computed(() => (
  showOnlyChanged.value
    ? diffLines.value.filter(line => line.type !== 'context')
    : diffLines.value
))

interface SplitRow {
  left?: { line?: number, value: string, type: 'context' | 'removed' }
  right?: { line?: number, value: string, type: 'context' | 'added' }
}

const splitRows = computed<SplitRow[]>(() => {
  const rows: SplitRow[] = []
  const lines = diffLines.value
  let i = 0
  while (i < lines.length) {
    const cur = lines[i]!
    if (cur.type === 'context') {
      if (!showOnlyChanged.value) {
        rows.push({
          left: { line: cur.oldLine, value: cur.value, type: 'context' },
          right: { line: cur.newLine, value: cur.value, type: 'context' }
        })
      }
      i++
      continue
    }
    const removedBatch: typeof lines = []
    while (i < lines.length && lines[i]!.type === 'removed') {
      removedBatch.push(lines[i]!)
      i++
    }
    const addedBatch: typeof lines = []
    while (i < lines.length && lines[i]!.type === 'added') {
      addedBatch.push(lines[i]!)
      i++
    }
    const maxLen = Math.max(removedBatch.length, addedBatch.length)
    for (let k = 0; k < maxLen; k++) {
      const rem = removedBatch[k]
      const add = addedBatch[k]
      rows.push({
        left: rem ? { line: rem.oldLine, value: rem.value, type: 'removed' } : undefined,
        right: add ? { line: add.newLine, value: add.value, type: 'added' } : undefined
      })
    }
  }
  return rows
})

function copyNew() {
  return copyTextWithToast(rawNew.value, toast, {
    success: text('已复制变更后内容', 'Copied updated snapshot'),
    error: text('复制失败', 'Copy failed'),
    icon: 'i-lucide-check'
  })
}
</script>

<template>
  <div class="overflow-hidden rounded-xl border border-default bg-default">
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-default bg-muted/35 px-3.5 py-2 text-xs">
      <div class="flex items-center gap-2">
        <UIcon name="i-lucide-git-compare" class="size-3.5 text-primary" />
        <span class="font-semibold text-highlighted">{{ title ?? text('差异对比', 'Diff viewer') }}</span>
        <UBadge
          v-if="stats.added > 0"
          :label="`+${stats.added}`"
          color="success"
          variant="subtle"
          size="xs"
          class="font-mono tabular-nums"
        />
        <UBadge
          v-if="stats.removed > 0"
          :label="`-${stats.removed}`"
          color="error"
          variant="subtle"
          size="xs"
          class="font-mono tabular-nums"
        />
        <UBadge
          v-if="stats.added === 0 && stats.removed === 0"
          :label="text('无变化', 'Unchanged')"
          color="neutral"
          variant="subtle"
          size="xs"
        />
      </div>

      <div class="flex flex-wrap items-center gap-1.5">
        <UButton
          size="xs"
          :color="showOnlyChanged ? 'primary' : 'neutral'"
          :variant="showOnlyChanged ? 'soft' : 'ghost'"
          :label="text('仅看差异', 'Changes only')"
          @click="showOnlyChanged = !showOnlyChanged"
        />
        <UTabs
          v-model="viewMode"
          :items="[
            { label: text('合并', 'Unified'), value: 'unified' },
            { label: text('并排', 'Split'), value: 'split' }
          ]"
          :content="false"
          size="xs"
          color="neutral"
          :ui="{
            list: 'bg-muted/70 p-0.5',
            trigger: 'px-2 py-0.5 text-[11px]'
          }"
        />
        <UButton
          size="xs"
          color="neutral"
          variant="ghost"
          icon="i-lucide-copy"
          :label="text('复制新值', 'Copy new')"
          @click="copyNew"
        />
      </div>
    </div>

    <ScrollArea
      :style="{ maxHeight }"
      :enable-horizontal="true"
      class="font-mono text-xs leading-6"
    >
      <div
        v-if="!filteredUnified.length"
        class="px-4 py-8 text-center font-sans text-xs text-muted"
      >
        {{ text('两个版本完全一致，没有差异行。', 'No changes between the two snapshots.') }}
      </div>

      <template v-else-if="viewMode === 'unified'">
        <div
          v-for="(line, idx) in filteredUnified"
          :key="idx"
          class="flex min-w-max items-start gap-2 px-3 whitespace-pre"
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
          <span class="flex-1">{{ line.value }}</span>
        </div>
      </template>

      <div v-else class="grid min-w-[640px] grid-cols-2 divide-x divide-default">
        <div class="divide-y divide-default/40">
          <div
            v-for="(row, idx) in splitRows"
            :key="`l-${idx}`"
            class="flex items-start gap-2 px-2.5 whitespace-pre"
            :class="row.left?.type === 'removed' ? 'bg-error/10 text-error' : row.left ? 'text-default' : 'bg-muted/20 text-dimmed'"
          >
            <span class="w-8 shrink-0 select-none text-right text-[11px] tabular-nums text-dimmed">
              {{ row.left?.line ?? '' }}
            </span>
            <span class="min-w-0 flex-1 overflow-x-auto">{{ row.left?.value ?? '\u00a0' }}</span>
          </div>
        </div>
        <div class="divide-y divide-default/40">
          <div
            v-for="(row, idx) in splitRows"
            :key="`r-${idx}`"
            class="flex items-start gap-2 px-2.5 whitespace-pre"
            :class="row.right?.type === 'added' ? 'bg-success/10 text-success' : row.right ? 'text-default' : 'bg-muted/20 text-dimmed'"
          >
            <span class="w-8 shrink-0 select-none text-right text-[11px] tabular-nums text-dimmed">
              {{ row.right?.line ?? '' }}
            </span>
            <span class="min-w-0 flex-1 overflow-x-auto">{{ row.right?.value ?? '\u00a0' }}</span>
          </div>
        </div>
      </div>
    </ScrollArea>
  </div>
</template>
