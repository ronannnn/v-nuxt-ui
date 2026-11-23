<script setup lang="ts">
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { computed, useTemplateRef, nextTick, ref } from 'vue'
import { createReusableTemplate } from '@vueuse/core'
import type { ButtonProps } from '@nuxt/ui'
import type { DateRange, DateValue } from 'reka-ui'
import { now } from '@internationalized/date'
import { useApp } from '#v/composables/useApp'
import { useDate } from '#v/composables/useDate'
import { dateFormat, TIME_ZONE } from '#v/constants/time'
import { stringsJoin } from '#v/utils/string'
import type { DateShortcut, TimeUnit } from '#v/types'
import DatePickerInput from './Input.vue'

const { text: translate } = useLibraryLocale()

const props = defineProps<{
  size?: ButtonProps['size']
  loading?: ButtonProps['loading']
  disabled?: boolean
  range?: boolean
  placeholder?: string
  timeUnit?: TimeUnit
  leadingIcon?: ButtonProps['leadingIcon']
  shortcuts?: DateShortcut[]
  peerButtons?: ButtonProps[]
}>()

const modelValue = defineModel<DateValue | DateValue[] | DateRange | null | undefined>('modelValue')

const app = useApp()
const date = useDate()
const [DefineTriggerButton, ReuseTriggerButton] = createReusableTemplate()

const startDateStrValueInput = useTemplateRef('startDateStrValueInput')
const singleDateStrValueInput = useTemplateRef('singleDateStrValueInput')

const startDateStrValue = date.createDateStringModel(modelValue, 'start')
const endDateStrValue = date.createDateStringModel(modelValue, 'end')
const singleDateStrValue = date.createDateStringModel(modelValue)

const isValueEmpty = computed(() => {
  if (props.range) {
    const range = modelValue.value as DateRange
    return !range?.start && !range?.end
  } else {
    return !modelValue.value
  }
})

const displayValue = computed(() => {
  if (isValueEmpty.value) {
    return props.placeholder ?? translate('请选择日期', 'Select a date')
  }
  if (props.range) {
    const range = modelValue.value as DateRange | undefined
    const dateStrList: (string | null)[] = []
    if (props.timeUnit) {
      dateStrList.push(date.formatTimeUnit(range?.start, props.timeUnit))
      dateStrList.push(date.formatTimeUnit(range?.end, props.timeUnit))
    } else {
      dateStrList.push(date.dateValueToDayjs(range?.start)?.format(dateFormat) ?? null)
      dateStrList.push(date.dateValueToDayjs(range?.end)?.format(dateFormat) ?? null)
    }
    return stringsJoin(dateStrList, ' - ')
  } else {
    return date.dateValueToDayjs(modelValue.value as DateValue)?.format(dateFormat) ?? ''
  }
})

const dateStrInputFocus = () => {
  nextTick(() => {
    if (props.range) {
      startDateStrValueInput.value?.focus()
    } else {
      singleDateStrValueInput.value?.focus()
    }
  })
}
const popoverOpen = ref(false)
defineExpose({
  open: () => {
    if (props.disabled) return
    popoverOpen.value = true
    dateStrInputFocus()
  }
})
</script>

<template>
  <UPopover
    :open="popoverOpen"
    :content="{ align: 'start' }"
    @update:open="newOpen => {
      if (disabled) return
      popoverOpen = newOpen
      if (newOpen) {
        dateStrInputFocus()
      }
    }"
  >
    <DefineTriggerButton>
      <UButton
        color="neutral"
        variant="outline"
        :leading-icon="leadingIcon ?? 'i-lucide-calendar'"
        trailing-icon="i-lucide-chevron-down"
        :loading="loading"
        :disabled="disabled"
        :size="size"
      >
        <div class="flex items-center gap-1">
          <span>{{ displayValue }}</span>
        </div>
      </UButton>
    </DefineTriggerButton>

    <UFieldGroup v-if="peerButtons && peerButtons.length > 0">
      <ReuseTriggerButton />
      <UButton v-for="(btnProps, idx) in peerButtons" :key="idx" v-bind="btnProps" />
    </UFieldGroup>
    <ReuseTriggerButton v-else />

    <template #content>
      <div class="p-3 flex flex-col gap-2">
        <div v-if="range" class="flex flex-col sm:flex-row items-center gap-2">
          <DatePickerInput
            ref="startDateStrValueInput"
            v-model:value="startDateStrValue"
            :disabled="disabled"
            :placeholder="translate('YYYY-MM-DD 开始日期', 'YYYY-MM-DD Start date')"
          />
          <DatePickerInput
            ref="endDateStrValueInput"
            v-model:value="endDateStrValue"
            :disabled="disabled"
            :placeholder="translate('YYYY-MM-DD 结束日期', 'YYYY-MM-DD End date')"
          />
        </div>
        <DatePickerInput
          v-else
          ref="singleDateStrValueInput"
          v-model:value="singleDateStrValue"
          :disabled="disabled"
          :placeholder="translate('YYYY-MM-DD 日期', 'YYYY-MM-DD Date')"
        />
        <UCalendar
          :model-value="modelValue"
          :size="size"
          :disabled="disabled"
          :number-of-months="app.isMobile.value || !range ? 1 : 2"
          :range="range"
          @update:model-value="(newValue) => {
            modelValue = newValue
            if (!range) {
              popoverOpen = false
            }
          }"
        />
        <div class="flex flex-wrap items-center gap-1">
          <UButton
            :label="translate('清空', 'Clear')"
            size="xs"
            color="neutral"
            variant="outline"
            :disabled="disabled"
            class="mr-auto"
            @click="() => {
              modelValue = range ? { start: undefined, end: undefined } : null
            }"
          />
          <UButton
            v-for="shortcut in shortcuts"
            :key="shortcut.label"
            :label="shortcut.label"
            size="xs"
            color="neutral"
            variant="outline"
            :disabled="disabled"
            @click="() => {
              modelValue = shortcut.dateFn?.()
              popoverOpen = false
            }"
          />
          <UButton
            v-if="!range"
            :label="translate('今天', 'Today')"
            size="xs"
            color="neutral"
            variant="outline"
            :disabled="disabled"
            class="ml-auto"
            @click="() => {
              modelValue = now(TIME_ZONE)
              popoverOpen = false
            }"
          />
        </div>
      </div>
    </template>
  </UPopover>
</template>
