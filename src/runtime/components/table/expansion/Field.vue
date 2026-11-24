<script setup lang="ts">
import { isEmptyString } from '#v/utils/string'

defineProps<{
  label: string
  value?: string | null | undefined
  desc?: string
}>()
</script>

<template>
  <div class="flex flex-col gap-1">
    <!-- label and tooltip -->
    <div class="flex items-center gap-0.5">
      <span class="text-xs font-medium text-muted">
        {{ label }}
      </span>
      <UTooltip
        v-if="desc"
        :text="desc"
        :content="{ side: 'top' }"
        :ui="{ text: 'whitespace-pre-line', content: 'h-fit' }"
      >
        <UIcon name="i-lucide-circle-question-mark" class="size-3.5 text-muted" />
      </UTooltip>
    </div>
    <!-- value: 可通过具名 slot "value" 或默认 slot 自定义渲染，未提供时回退到 props.value -->
    <div class="h-full whitespace-pre-wrap text-sm text-highlighted">
      <slot name="value">
        <slot>
          {{ isEmptyString(value) ? '—' : value }}
        </slot>
      </slot>
    </div>
  </div>
</template>
