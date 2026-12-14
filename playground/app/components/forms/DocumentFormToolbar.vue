<script setup lang="ts">
export interface DocumentSectionStat {
  id: string
  step: string
  label: string
  done: number
  total: number
  errors: number
}

export interface DocumentErrorEntry {
  key: string
  message: string
  sectionId: string
  sectionLabel: string
}

defineProps<{
  totalErrors: number
  errorBannerTitle: string
  errorEntries: DocumentErrorEntry[]
  sections: DocumentSectionStat[]
  completionPct: number
  navLabel: string
  readinessLabel: string
}>()

const emit = defineEmits<{
  scrollTo: [sectionId: string]
  jumpToError: []
}>()

const { text } = useLibraryLocale()
</script>

<template>
  <div
    v-if="totalErrors > 0"
    class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-error/25 bg-error/5 px-5 py-2 text-xs text-error"
  >
    <div class="flex items-center gap-2 font-medium">
      <UIcon
        name="i-lucide-triangle-alert"
        class="size-4 shrink-0"
      />
      <span>{{ errorBannerTitle }}</span>
    </div>
    <div class="flex items-center gap-1.5">
      <UPopover :content="{ align: 'end' }">
        <UButton
          size="xs"
          color="error"
          variant="ghost"
          icon="i-lucide-list-checks"
          :label="text(`错误清单 (${totalErrors})`, `All (${totalErrors})`)"
        />
        <template #content>
          <ProScrollArea viewport-class="max-h-60 w-72 divide-y divide-default">
            <button
              v-for="err in errorEntries"
              :key="err.key"
              type="button"
              class="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-muted/40"
              @click="emit('scrollTo', err.sectionId)"
            >
              <div class="min-w-0">
                <span class="block text-[10px] font-medium text-muted">{{ err.sectionLabel }} · {{ err.key }}</span>
                <span class="block truncate text-error">{{ err.message }}</span>
              </div>
              <UIcon
                name="i-lucide-arrow-right"
                class="size-3.5 shrink-0 text-dimmed"
              />
            </button>
          </ProScrollArea>
        </template>
      </UPopover>
      <UButton
        size="xs"
        color="error"
        variant="soft"
        icon="i-lucide-arrow-down-right"
        :label="text('定位首个异常字段', 'Jump to first error')"
        @click="emit('jumpToError')"
      />
    </div>
  </div>

  <div class="flex shrink-0 flex-col gap-2.5 border-b border-default bg-muted/20 px-4 py-2.5 sm:px-6">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <nav
        :aria-label="navLabel"
        class="flex flex-wrap items-center gap-1.5"
      >
        <button
          v-for="sec in sections"
          :key="sec.id"
          type="button"
          class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-default/80 bg-default px-2.5 py-1 text-xs transition-colors hover:border-accented"
          @click="emit('scrollTo', sec.id)"
        >
          <span
            class="flex size-4 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-semibold tabular-nums"
            :class="sec.errors > 0 ? 'bg-error/15 text-error' : sec.done === sec.total ? 'bg-success/15 text-success' : 'bg-muted text-muted'"
          >{{ sec.step }}</span>
          <span class="font-medium text-highlighted">{{ sec.label }}</span>
          <UBadge
            v-if="sec.errors > 0"
            color="error"
            variant="solid"
            size="xs"
            class="tabular-nums"
          >
            {{ sec.errors }}
          </UBadge>
          <span
            v-else
            class="text-[11px] text-dimmed tabular-nums"
          >{{ sec.done }}/{{ sec.total }}</span>
        </button>
      </nav>

      <div class="flex items-center gap-2.5 text-xs">
        <span class="text-muted">{{ readinessLabel }}</span>
        <UProgress
          :model-value="completionPct"
          size="xs"
          class="w-20"
        />
        <span class="font-semibold text-primary tabular-nums">{{ completionPct }}%</span>
      </div>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-3 border-t border-default/60 pt-2 text-xs tabular-nums">
      <slot name="telemetry" />
    </div>
  </div>
</template>
