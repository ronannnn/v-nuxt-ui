<script setup lang="ts">
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

import { parseDateStrict } from '#v/utils/date'
import { computed, useTemplateRef, nextTick, ref } from 'vue'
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
  range?: boolean
  placeholder?: string
  timeUnit?: TimeUnit
  leadingIcon?: ButtonProps['leadingIcon']
  shortcuts?: DateShortcut[]
  peerButtons?: ButtonProps[]
}>()

const modelValue = defineModel<DateValue | DateValue[] | DateRange | null | undefined>('modelValue')

const app = useApp()

// range input
const startDateStrValueInput = useTemplateRef('startDateStrValueInput')
const startDateStrValue = computed<string | undefined>({
  get() {
    return useDate().dateValueToDayjs((modelValue.value as DateRange)?.start)?.format(dateFormat) ?? undefined
  },
  set(newValue) {
    if (!newValue) {
      modelValue.value = {
        ...(modelValue.value as DateRange),
        start: undefined
      }
      return
    }
    const formattedDayjs = parseDateStrict(newValue, dateFormat)
    if (formattedDayjs.isValid()) {
      modelValue.value = {
        ...(modelValue.value as DateRange),
        start: useDate().dayjsToDateValue(formattedDayjs) ?? undefined
      }
    }
  }
})
const endDateStrValue = computed<string | undefined>({
  get() {
    return useDate().dateValueToDayjs((modelValue.value as DateRange)?.end)?.format(dateFormat) ?? undefined
  },
  set(newValue) {
    if (!newValue) {
      modelValue.value = {
        ...(modelValue.value as DateRange),
        end: undefined
      }
      return
    }
    const formattedDayjs = parseDateStrict(newValue, dateFormat)
    if (formattedDayjs.isValid()) {
      modelValue.value = {
        ...(modelValue.value as DateRange),
        end: useDate().dayjsToDateValue(formattedDayjs) ?? undefined
      }
    }
  }
})

// single input
const singleDateStrValueInput = useTemplateRef('singleDateStrValueInput')
const singleDateStrValue = computed<string | undefined>({
  get() {
    return useDate().dateValueToDayjs(modelValue.value as DateValue)?.format(dateFormat) ?? undefined
  },
  set(newValue) {
    if (!newValue) {
      modelValue.value = undefined
      return
    }
    const formattedDayjs = parseDateStrict(newValue, dateFormat)
    if (formattedDayjs.isValid()) {
      modelValue.value = useDate().dayjsToDateValue(formattedDayjs)
    }
  }
})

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
    const dateStrList: (string | null)[] = []
    if (props.timeUnit) {
      dateStrList.push(useDate().formatTimeUnit((modelValue.value as DateRange)?.start, props.timeUnit))
      dateStrList.push(useDate().formatTimeUnit((modelValue.value as DateRange)?.end, props.timeUnit))
    } else {
      dateStrList.push(useDate().dateValueToDayjs((modelValue.value as DateRange)?.start)?.format(dateFormat) ?? null)
      dateStrList.push(useDate().dateValueToDayjs((modelValue.value as DateRange)?.end)?.format(dateFormat) ?? null)
    }
    return stringsJoin(dateStrList, ' - ')
  } else {
    return useDate().dateValueToDayjs(modelValue.value as DateValue)?.format(dateFormat) ?? ''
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
      popoverOpen = newOpen
      if (newOpen) {
        dateStrInputFocus()
      }
    }"
  >
    <UFieldGroup v-if="peerButtons && peerButtons.length > 0">
      <UButton
        color="neutral"
        variant="outline"
        :leading-icon="leadingIcon ?? 'i-lucide-calendar'"
        trailing-icon="i-lucide-chevron-down"
        :loading="loading"
        :size="size"
      >
        <div class="flex items-center gap-1">
          <span>{{ displayValue }}</span>
        </div>
      </UButton>
      <UButton v-for="(btnProps, idx) in peerButtons" :key="idx" v-bind="btnProps" />
    </UFieldGroup>
    <!-- TODO: vueuse -->
    <UButton
      v-else
      color="neutral"
      variant="outline"
      :leading-icon="leadingIcon ?? 'i-lucide-calendar'"
      trailing-icon="i-lucide-chevron-down"
      :loading="loading"
      :size="size"
    >
      <div class="flex items-center gap-1">
        <span>{{ displayValue }}</span>
      </div>
    </UButton>

    <template #content>
      <div class="p-3 flex flex-col gap-2">
        <div v-if="range" class="flex flex-col sm:flex-row items-center gap-2">
          <DatePickerInput
            ref="startDateStrValueInput"
            v-model:value="startDateStrValue"
            :placeholder="translate('YYYY-MM-DD 开始日期', 'YYYY-MM-DD Start date')"
          />
          <DatePickerInput
            ref="endDateStrValueInput"
            v-model:value="endDateStrValue"
            :placeholder="translate('YYYY-MM-DD 结束日期', 'YYYY-MM-DD End date')"
          />
        </div>
        <DatePickerInput
          v-else
          ref="singleDateStrValueInput"
          v-model:value="singleDateStrValue"
          :placeholder="translate('YYYY-MM-DD 日期', 'YYYY-MM-DD Date')"
        />
        <UCalendar
          :model-value="modelValue"
          :size="size"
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
