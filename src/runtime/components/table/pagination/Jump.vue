<script setup lang="ts">
import { computed, ref, useId, useTemplateRef } from 'vue'
import type { Size } from '#v/types'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { tableControlTextSize } from '#v/constants/tableSizes'

const props = defineProps<{
  page: number
  pageCount: number
  size: NonNullable<Size>
  disabled?: boolean
}>()
const emit = defineEmits<{ jump: [page: number] }>()
const { text, number } = useLibraryLocale()
const inputId = useId()
const input = useTemplateRef('input')
const value = ref('')
const targetPage = computed(() => {
  const raw = value.value.trim()
  const page = Number(raw)
  return /^\d+$/.test(raw) && Number.isSafeInteger(page) && page >= 1 && page <= props.pageCount ? page : undefined
})
const invalid = computed(() => !!value.value.trim() && targetPage.value === undefined)
const rangeHint = computed(() => text(
  `输入 1–${number(props.pageCount)} 之间的整数，按回车跳转。`,
  `Enter a whole number from 1 to ${number(props.pageCount)}, then press Enter.`
))

function jump() {
  const page = targetPage.value
  if (props.disabled || page === undefined) return
  input.value?.inputRef?.focus({ preventScroll: true })
  value.value = ''
  if (page !== props.page) emit('jump', page)
}

function onEnter(event: KeyboardEvent) {
  if (event.isComposing) return
  event.preventDefault()
  event.stopPropagation()
  jump()
}
</script>

<template>
  <div class="flex shrink-0 items-center gap-1.5" :class="tableControlTextSize[size]">
    <label :for="inputId" class="sr-only text-muted @min-[28rem]:not-sr-only">{{ text('跳至', 'Go to') }}</label>
    <UInput
      :id="inputId"
      ref="input"
      v-model="value"
      type="text"
      inputmode="numeric"
      enterkeyhint="go"
      autocomplete="off"
      :size="size"
      :disabled="pageCount <= 1"
      :readonly="disabled"
      :placeholder="text('页码', 'Page')"
      :aria-label="text('跳至页码', 'Go to page')"
      :aria-invalid="invalid"
      :aria-describedby="`${inputId}-range`"
      :title="rangeHint"
      :color="invalid ? 'error' : 'primary'"
      :highlight="invalid"
      class="w-14 @min-[28rem]:w-16"
      :ui="{ base: ['ps-1.5 pe-5 tabular-nums', tableControlTextSize[size]], trailing: 'pe-0.5' }"
      @keydown.enter="onEnter"
    >
      <template #trailing>
        <UButton
          type="button"
          icon="i-lucide-corner-down-left"
          color="neutral"
          variant="ghost"
          size="xs"
          :disabled="disabled || targetPage === undefined"
          :aria-label="text('跳转', 'Go')"
          class="size-4.5 justify-center p-0 text-muted"
          :ui="{ leadingIcon: 'size-3' }"
          @click="jump"
        />
      </template>
    </UInput>
    <span :id="`${inputId}-range`" class="sr-only">{{ rangeHint }}</span>
  </div>
</template>
