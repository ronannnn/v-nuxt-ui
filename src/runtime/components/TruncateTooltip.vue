<script setup lang="ts">
import { shallowRef, useTemplateRef, watch } from 'vue'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<{
  text: string
  content?: Record<string, unknown>
  delayDuration?: number
  focusable?: boolean
}>(), {
  delayDuration: 0,
  focusable: false
})

const textRef = useTemplateRef<HTMLElement>('textRef')
const truncated = shallowRef(false)

function checkTruncation() {
  const el = textRef.value
  truncated.value = !!el && el.scrollWidth > el.clientWidth + 1
}

watch(
  () => props.text,
  () => {
    truncated.value = false
  }
)
</script>

<template>
  <UTooltip
    :disabled="!truncated"
    :delay-duration="delayDuration"
    :text="text"
    :content="content ?? { side: 'top' }"
    :ui="{ content: 'h-auto max-w-[min(24rem,calc(100vw-2rem))]', text: 'whitespace-normal wrap-anywhere' }"
  >
    <span
      ref="textRef"
      :tabindex="focusable ? 0 : undefined"
      v-bind="$attrs"
      class="block w-full min-w-0 max-w-full truncate"
      @focus="checkTruncation"
      @pointerenter="checkTruncation"
    >
      {{ text }}
    </span>
  </UTooltip>
</template>
