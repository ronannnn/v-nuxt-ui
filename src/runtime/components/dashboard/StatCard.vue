<script setup lang="ts">
defineProps<{
  label: string
  value: string | number
  icon?: string
  integrated?: boolean
  change?: string
  description?: string
  negative?: boolean
}>()
</script>

<template>
  <section :class="integrated ? 'px-5 py-5 sm:px-6' : 'rounded-xl border border-default p-5 bg-default'">
    <div class="flex items-center justify-between gap-3 text-sm text-muted">
      <span>{{ label }}</span><UIcon v-if="icon" :name="icon" class="size-4" />
    </div>
    <div class="mt-3 flex flex-wrap items-baseline gap-3">
      <strong
        class="text-[1.75rem] leading-tight tracking-tight tabular-nums font-semibold text-highlighted"
      >{{ value }}</strong>
      <UBadge
        v-if="change"
        :color="negative ? 'error' : 'success'"
        variant="soft"
        size="sm"
      >
        {{ change }}
      </UBadge>
    </div>
    <p v-if="description" class="mt-2 text-xs text-muted">
      {{ description }}
    </p>
  </section>
</template>
