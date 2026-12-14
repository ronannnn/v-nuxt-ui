<script setup lang="ts">
import { computed, ref } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import CopyableText from './CopyableText.vue'

const props = withDefaults(defineProps<{
  value: string
  maskStrategy?: 'middle' | 'tail' | 'full' | 'phone' | 'email'
  copyable?: boolean
  mono?: boolean
  defaultVisible?: boolean
}>(), {
  maskStrategy: 'middle',
  copyable: true,
  mono: true,
  defaultVisible: false
})

const { text } = useLibraryLocale()
const revealed = ref(props.defaultVisible)

const maskedValue = computed(() => {
  const val = props.value ?? ''
  if (!val) return ''
  if (props.maskStrategy === 'full') return '••••••••••••'
  if (props.maskStrategy === 'email') {
    const at = val.indexOf('@')
    if (at <= 1) return `***${at >= 0 ? val.slice(at) : ''}`
    return `${val.slice(0, 2)}****${val.slice(at)}`
  }
  if (props.maskStrategy === 'phone') {
    if (val.length < 7) return `${val.slice(0, 2)}***`
    return `${val.slice(0, 3)}****${val.slice(-4)}`
  }
  if (props.maskStrategy === 'tail') {
    return val.length <= 6 ? `${val.slice(0, 2)}****` : `${val.slice(0, 6)}••••••••`
  }
  if (val.length <= 6) return `${val.slice(0, 1)}***${val.slice(-1)}`
  return `${val.slice(0, 4)}••••••••${val.slice(-4)}`
})

const currentDisplay = computed(() => (revealed.value ? props.value : maskedValue.value))
</script>

<template>
  <span class="inline-flex max-w-full items-center gap-1">
    <CopyableText
      v-if="copyable"
      :value="value"
      :display="currentDisplay"
      :mono="mono"
      always-show-icon
    />
    <span
      v-else
      class="truncate"
      :class="mono ? 'font-mono tabular-nums' : ''"
    >
      {{ currentDisplay }}
    </span>
    <UButton
      type="button"
      size="xs"
      color="neutral"
      variant="ghost"
      square
      :icon="revealed ? 'i-lucide-eye-off' : 'i-lucide-eye'"
      :aria-label="revealed ? text('隐藏内容', 'Hide value') : text('显示明文', 'Reveal value')"
      @click="revealed = !revealed"
    />
  </span>
</template>
