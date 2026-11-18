<script setup lang="ts" generic="T">
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

import { parseDateStrict } from '#v/utils/date'
import { ref, computed, useTemplateRef, nextTick, inject } from 'vue'
import type { ButtonProps } from '@nuxt/ui'
import type { DateValue } from 'reka-ui'
import { useDate } from '#v/composables/useDate'
import { dateFormat } from '#v/constants/time'
import DatePickerInput from '#v/components/date-picker/Input.vue'
import { formFieldInjectionKey } from '@nuxt/ui/composables'

const { text: translate } = useLibraryLocale()

defineProps<{
  disabled?: boolean
  peerButtons?: ButtonProps[]
}>()

const modelValue = defineModel<string | null | undefined>('modelValue', { required: true })

const open = ref(false)

// ISO UTC String <-> DateValue
const dateValue = computed<DateValue | undefined | null>({
  get() {
    return useDate().isoUtcStringToDateValue(modelValue.value)
  },
  set(newVal) {
    modelValue.value = useDate().dateValueToDayjs(newVal)?.toISOString()
  }
})
// DateValue <-> YYYY-MM-DD
const dateStrValue = computed<string | undefined>({
  get() {
    return useDate().dateValueToDayjs(dateValue.value)?.format(dateFormat) ?? undefined
  },
  set(newValue) {
    if (!newValue) {
      dateValue.value = undefined
      return
    }
    const formattedDayjs = parseDateStrict(newValue, dateFormat)
    if (formattedDayjs.isValid()) {
      dateValue.value = useDate().dayjsToDateValue(formattedDayjs)
    }
  }
})
const dateStrValueInput = useTemplateRef('dateStrValueInput')

// 表单错误状态：UButton 不像 UInput 会自动消费表单错误，这里直接注入表单字段上下文
const formField = inject(formFieldInjectionKey, undefined)
const hasFormError = computed(() => !!formField?.value?.error)

const dateStrInputFocus = () => {
  nextTick(() => {
    dateStrValueInput.value?.focus()
  })
}
</script>

<template>
  <UFieldGroup class="w-full">
    <UPopover
      :open="open"
      :content="{ align: 'start' }"
      @update:open="newOpen => {
        open = newOpen
        if (newOpen) {
          dateStrInputFocus()
        }
      }"
    >
      <UButton
        :label="dateStrValue || translate('选择日期', 'Select a date')"
        :color="hasFormError ? 'error' : 'neutral'"
        variant="outline"
        leading-icon="i-lucide-calendar"
        trailing-icon="i-lucide-chevron-down"
        :disabled="disabled"
        block
        :ui="{
          leadingIcon: 'text-dimmed',
          trailingIcon: 'text-dimmed'
        }"
      />
      <template #content>
        <div class="p-3 flex flex-col gap-2">
          <DatePickerInput
            ref="dateStrValueInput"
            v-model:value="dateStrValue"
            :placeholder="translate('YYYY-MM-DD 日期', 'YYYY-MM-DD Date')"
          />
          <UCalendar
            :model-value="dateValue"
            size="sm"
            @update:model-value="(newValue) => {
              dateValue = newValue as DateValue | undefined | null
              open = false
            }"
          />
        </div>
      </template>
    </UPopover>
    <UButton v-for="(btnProps, idx) in peerButtons" :key="idx" v-bind="btnProps" />
  </UFieldGroup>
</template>
