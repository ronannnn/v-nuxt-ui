<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { createReusableTemplate, useResizeObserver } from '@vueuse/core'
import type { DropdownMenuItem } from '@nuxt/ui'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

const props = defineProps<{ names: string[], activeName?: string }>()
const emit = defineEmits<{ load: [name: string], remove: [name: string] }>()
const { text } = useLibraryLocale()
const [DefineBadge, ReuseBadge] = createReusableTemplate<{ name: string }>()
const row = useTemplateRef<HTMLElement>('row')
const measure = useTemplateRef<HTMLElement>('measure')
const overflowSize = useTemplateRef<HTMLElement>('overflowSize')
const visibleCount = ref(0)

function updateVisibleCount() {
  if (!props.names.length) {
    visibleCount.value = 0
    return
  }
  if (!row.value || !measure.value || !overflowSize.value) return
  const width = Number.parseFloat(getComputedStyle(row.value).width)
  if (!width) return
  const gap = Number.parseFloat(getComputedStyle(measure.value).columnGap) || 0
  const widths = Array.from(measure.value.children, item => Number.parseFloat(getComputedStyle(item).width))
  const fullWidth = widths.reduce((sum, size) => sum + size, 0) + gap * Math.max(0, widths.length - 1)
  if (fullWidth <= width) {
    visibleCount.value = widths.length
    return
  }
  const remaining = width - overflowSize.value.offsetWidth
  let occupied = 0
  let count = 0
  for (const size of widths) {
    occupied += size + gap
    if (occupied > remaining) break
    count++
  }
  visibleCount.value = count
}
useResizeObserver([row, measure, overflowSize], updateVisibleCount)
watch(() => props.names, updateVisibleCount, { flush: 'post' })

const overflowItems = computed<DropdownMenuItem[]>(() => props.names.slice(visibleCount.value).map(name => ({
  label: name,
  icon: 'i-lucide-bookmark',
  children: [
    { label: text('载入条件', 'Load conditions'), icon: 'i-lucide-corner-down-left', onSelect: () => emit('load', name) },
    { label: text('删除', 'Delete'), icon: 'i-lucide-trash-2', color: 'error', onSelect: () => emit('remove', name) }
  ]
})))
</script>

<template>
  <div class="flex items-center gap-2.5 border-t border-default px-4 py-2">
    <DefineBadge v-slot="{ name }">
      <UBadge
        size="md"
        :color="name === activeName ? 'primary' : 'neutral'"
        variant="subtle"
        class="max-w-40 shrink-0 gap-0 p-0"
      >
        <button
          type="button"
          class="min-w-0 cursor-pointer truncate rounded-s py-0.5 pe-1 ps-2 hover:bg-accented/60 focus-visible:outline focus-visible:outline-offset-[-1px] focus-visible:outline-primary"
          :title="name"
          :aria-label="`${text('载入已保存查询', 'Load saved query')} ${name}`"
          @click="emit('load', name)"
        >
          {{ name }}
        </button>
        <button
          type="button"
          class="flex h-full min-h-5 shrink-0 cursor-pointer items-center rounded-e px-1 hover:bg-error/10 hover:text-error focus-visible:outline focus-visible:outline-offset-[-1px] focus-visible:outline-error"
          :aria-label="`${text('删除已保存查询', 'Delete saved query')} ${name}`"
          @click="emit('remove', name)"
        >
          <UIcon name="i-lucide-x" class="size-3" />
        </button>
      </UBadge>
    </DefineBadge>

    <span class="shrink-0 text-xs text-muted">{{ text('已保存查询', 'Saved queries') }}</span>
    <div ref="row" class="relative flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
      <!-- Measure identical badges without wrapping or exposing duplicate controls. -->
      <div
        ref="measure"
        aria-hidden="true"
        inert
        class="invisible absolute start-0 top-0 flex w-max gap-1.5"
      >
        <ReuseBadge v-for="name in names" :key="name" :name="name" />
      </div>
      <span ref="overflowSize" aria-hidden="true" class="invisible absolute size-6" />
      <ReuseBadge v-for="name in names.slice(0, visibleCount)" :key="name" :name="name" />
      <UDropdownMenu
        v-if="overflowItems.length"
        :items="overflowItems"
        size="xs"
        :modal="false"
        :content="{ align: 'end' }"
      >
        <UButton
          size="xs"
          color="neutral"
          variant="ghost"
          icon="i-lucide-ellipsis"
          class="size-6 shrink-0 justify-center p-0"
          :aria-label="`${text('更多已保存查询', 'More saved queries')} (${overflowItems.length})`"
        />
      </UDropdownMenu>
    </div>
  </div>
</template>
