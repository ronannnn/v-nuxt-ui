<script setup lang="ts">
withDefaults(defineProps<{
  title?: string
  description?: string
  compact?: boolean
  variant?: 'card' | 'plain'
  unboxed?: boolean
}>(), {
  title: undefined,
  description: undefined,
  compact: false,
  variant: 'card',
  unboxed: false
})
</script>

<template>
  <section :class="compact ? 'space-y-1.5' : (variant === 'plain' ? 'space-y-3' : 'space-y-2.5')">
    <div
      v-if="title || description || $slots.actions"
      class="flex items-start justify-between gap-3"
    >
      <div
        v-if="title || description"
        class="min-w-0"
      >
        <h2
          v-if="title"
          :class="compact
            ? 'text-xs font-medium text-muted'
            : (variant === 'plain' ? 'text-sm font-semibold text-highlighted' : 'text-sm font-medium text-muted')"
        >
          {{ title }}
        </h2>
        <p
          v-if="description"
          :class="variant === 'plain' ? 'mt-0.5 text-xs leading-5 text-muted' : 'mt-1 text-xs leading-5 text-muted'"
        >
          {{ description }}
        </p>
      </div>
      <div
        v-if="$slots.actions"
        class="shrink-0"
      >
        <slot name="actions" />
      </div>
    </div>
    <div
      v-if="variant === 'plain'"
      class="bg-transparent"
      :class="unboxed ? 'pt-1' : 'divide-y divide-default/70 border-t border-default'"
    >
      <slot />
      <div
        v-if="$slots.footer"
        class="flex flex-wrap justify-end gap-2 pt-4"
      >
        <slot name="footer" />
      </div>
    </div>
    <div
      v-else
      class="bg-default"
      :class="compact
        ? 'rounded-lg border border-default p-1'
        : 'divide-y divide-default/60 rounded-xl border border-default px-4 sm:px-5'"
    >
      <slot />
      <div v-if="$slots.footer" class="flex flex-wrap justify-end gap-2 py-4">
        <slot name="footer" />
      </div>
    </div>
  </section>
</template>
