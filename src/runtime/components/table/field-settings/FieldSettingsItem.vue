<script setup lang="ts">
withDefaults(defineProps<{
  fieldKey: string
  label: string
  visible?: boolean
  visibilityLabel: string
  visibilityDisabled?: boolean
  visibilityTooltip?: boolean
  handleLabel?: string
  keyboardSort?: boolean
}>(), { visible: true })
const emit = defineEmits<{ toggle: [event: MouseEvent], reorder: [delta: number] }>()
</script>

<template>
  <div
    :data-field-settings-key="fieldKey"
    class="group flex min-h-8 items-center gap-2 rounded-md py-0.5 pe-1.5 ps-2.5 transition-colors hover:bg-elevated/70"
    :class="!visible && 'text-neutral-400 dark:text-neutral-500'"
  >
    <component
      :is="handleLabel ? 'button' : 'span'"
      data-field-settings-handle
      :type="handleLabel ? 'button' : undefined"
      :aria-label="handleLabel"
      :aria-hidden="handleLabel ? undefined : true"
      :aria-keyshortcuts="keyboardSort ? 'Alt+ArrowUp Alt+ArrowDown' : undefined"
      class="inline-flex size-3.5 shrink-0 touch-none cursor-grab rounded-sm text-dimmed hover:text-highlighted focus-visible:outline-2 focus-visible:outline-primary active:cursor-grabbing"
      @keydown.alt.up.prevent="keyboardSort && emit('reorder', -1)"
      @keydown.alt.down.prevent="keyboardSort && emit('reorder', 1)"
    >
      <UIcon name="i-lucide-grip-vertical" class="size-full" />
    </component>
    <span class="min-w-0 flex-1 truncate text-xs font-medium">{{ label }}</span>
    <slot name="details" />
    <div class="flex shrink-0 items-center gap-0.5">
      <UTooltip :disabled="!visibilityTooltip" :text="visibilityLabel">
        <UButton
          data-field-settings-visibility
          :icon="visible ? 'i-lucide-eye' : 'i-lucide-eye-off'"
          :aria-label="visibilityLabel"
          :disabled="visibilityDisabled"
          variant="ghost"
          size="xs"
          color="neutral"
          @click="emit('toggle', $event)"
        />
      </UTooltip>
      <slot name="actions" />
    </div>
  </div>
</template>
