<script setup lang="ts">
import { isEmptyString } from '#v/utils/string'

defineProps<{
  label: string
  value?: string | null | undefined
  desc?: string
  definition?: boolean
}>()
</script>

<template>
  <div class="flex min-w-0 flex-col gap-1">
    <!-- label and tooltip -->
    <component :is="definition ? 'dt' : 'div'" class="flex items-center gap-0.5">
      <span class="wrap-anywhere text-xs font-medium text-muted">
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
    </component>
    <!-- value: 可通过具名 slot "value" 或默认 slot 自定义渲染，未提供时回退到 props.value -->
    <component :is="definition ? 'dd' : 'div'" class="h-full wrap-anywhere whitespace-pre-wrap text-sm text-highlighted">
      <slot name="value">
        <slot>
          {{ isEmptyString(value) ? '—' : value }}
        </slot>
      </slot>
    </component>
  </div>
</template>
