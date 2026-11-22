<script setup lang="ts">
import { useTableAppearance } from '#v/composables/table/useTableAppearance'
import type { DateRange, DateValue } from 'reka-ui'
import { computed, ref, useTemplateRef } from 'vue'
import { now, parseDate } from '@internationalized/date'
import { useDate } from '#v/composables/useDate'
import { useApp } from '#v/composables/useApp'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { TIME_ZONE } from '#v/constants/time'
import { parseDateStrict } from '#v/utils/date'
import DatePickerInput from './Input.vue'

const tableAppearance = useTableAppearance()

const props = defineProps<{
  range?: boolean
  multiple?: boolean
  disabled?: boolean
  roundedNone?: boolean
  joinOnStart?: boolean
}>()
const calendarValue = defineModel<DateValue | DateValue[] | DateRange | null | undefined>({ required: true })
const app = useApp()
const { text } = useLibraryLocale()
const date = useDate()
const selectedDates = computed(() => Array.isArray(calendarValue.value) ? calendarValue.value : [])
const startDateStrValueInput = useTemplateRef('startDateStrValueInput')
const singleDateStrValueInput = useTemplateRef('singleDateStrValueInput')

function dateInput(bound?: 'start' | 'end') {
  return computed({
    get: () => date.dateValueToDayjs(bound ? (calendarValue.value as DateRange)?.[bound] : calendarValue.value as DateValue)?.format('YYYY-MM-DD'),
    set: (value) => {
      if (value && !parseDateStrict(value).isValid()) return
      const selected = value ? parseDate(value) : undefined
      calendarValue.value = bound ? { ...calendarValue.value as DateRange, [bound]: selected } : selected
    }
  })
}
const startDateStrValue = dateInput('start')
const endDateStrValue = dateInput('end')
const singleDateStrValue = dateInput()
const popoverOpen = ref(false)
function onOpenCalendar() {
  if (!props.disabled) popoverOpen.value = true
}
function onCloseCalendar() {
  popoverOpen.value = false
}
defineExpose({
  focus: () => (props.range ? startDateStrValueInput.value : singleDateStrValueInput.value)?.focus({
    onFocus: onOpenCalendar,
    waitForStablePosition: true
  })
})
const dateRangeShortcuts = [date.lastWeekDateShortcut, date.lastMonthDateShortcut, date.currentWeekDateShortcut, date.currentMonthDateShortcut]
</script>

<template>
  <UPopover
    v-model:open="popoverOpen"
    :dismissible="multiple"
    :content="{
      align: 'start',
      onCloseAutoFocus: (e: Event) => { if (!multiple) e.preventDefault() },
      onOpenAutoFocus: (e: Event) => { if (!multiple) e.preventDefault() }
    }"
  >
    <UButton
      v-if="multiple"
      data-filter-value
      :size="tableAppearance.size"
      color="neutral"
      variant="outline"
      icon="i-lucide-calendar"
      :disabled="disabled"
      :label="selectedDates.length ? text(`已选 ${selectedDates.length} 天`, `${selectedDates.length} selected`) : text('选择日期', 'Select dates')"
      :aria-label="text('选择多个日期', 'Select multiple dates')"
      class="min-w-0 flex-1"
    />
    <!--
      使用 anchor 插槽而非默认（trigger）插槽来承载输入框：
      UPopover 的 trigger（mode="click"）会把 onClick 切换逻辑及 aria 属性
      合并到插槽根元素上，若输入框直接作为根元素，会与 focus 打开逻辑冲突
      （弹层一闪即关）并污染 input。anchor 只负责定位，不带点击切换。
    -->
    <template v-if="!multiple" #anchor>
      <UFieldGroup
        v-if="range"
        class="w-full min-w-0"
        :class="joinOnStart && 'flex-1'"
        :size="tableAppearance.size"
      >
        <DatePickerInput
          ref="startDateStrValueInput"
          v-model:value="startDateStrValue"
          :size="tableAppearance.size"
          :aria-label="text('开始日期', 'Start date')"
          :disabled="disabled"
          icon=""
          input-class="min-w-0 flex-1"
          :rounded-none="joinOnStart || roundedNone"
          placeholder="YYYY-MM-DD"
          @focus="onOpenCalendar"
          @blur="onCloseCalendar"
        />
        <UBadge :size="tableAppearance.size" variant="outline" color="neutral">
          ~
        </UBadge>
        <DatePickerInput
          ref="endDateStrValueInput"
          v-model:value="endDateStrValue"
          :size="tableAppearance.size"
          :aria-label="text('结束日期', 'End date')"
          :disabled="disabled"
          icon=""
          input-class="min-w-0 flex-1"
          :rounded-none="joinOnStart || roundedNone"
          placeholder="YYYY-MM-DD"
          @focus="onOpenCalendar"
          @blur="onCloseCalendar"
        />
      </UFieldGroup>

      <DatePickerInput
        v-else
        ref="singleDateStrValueInput"
        v-model:value="singleDateStrValue"
        :size="tableAppearance.size"
        :aria-label="text('日期', 'Date')"
        :disabled="disabled"
        icon=""
        :input-class="joinOnStart ? 'min-w-0 flex-1' : 'w-full min-w-0'"
        :rounded-none="roundedNone"
        placeholder="YYYY-MM-DD"
        @focus="onOpenCalendar"
        @blur="onCloseCalendar"
      />
    </template>

    <template #content>
      <div
        class="flex flex-col gap-2 p-3"
        @mousedown="event => { if (!multiple) event.preventDefault() }"
      >
        <UCalendar
          :model-value="calendarValue"
          :range="range"
          :multiple="multiple"
          :size="tableAppearance.size"
          variant="subtle"
          :disabled="disabled"
          :number-of-months="app.isMobile.value || !range ? 1 : 2"
          @update:model-value="(newValue) => calendarValue = newValue ?? null"
        />

        <div v-if="multiple" class="flex justify-end gap-2">
          <UButton
            :size="tableAppearance.size"
            color="neutral"
            variant="ghost"
            :label="text('清空', 'Clear')"
            :disabled="!selectedDates.length"
            @click="calendarValue = []"
          />
          <UButton :size="tableAppearance.size" :label="text('完成', 'Done')" @click="popoverOpen = false" />
        </div>
        <UFieldGroup v-else class="ml-auto">
          <UButton
            v-for="shortcut in range ? dateRangeShortcuts : []"
            :key="shortcut.label"
            :label="shortcut.label"
            :size="tableAppearance.size"
            color="neutral"
            variant="outline"
            :disabled="disabled"
            :tabindex="-1"
            @click="calendarValue = shortcut.dateFn()"
          />
          <UButton
            v-if="!range"
            :label="text('今天', 'Today')"
            :size="tableAppearance.size"
            color="neutral"
            variant="outline"
            :tabindex="-1"
            @click="() => {
              calendarValue = now(TIME_ZONE)
            }"
          />
        </UFieldGroup>
      </div>
    </template>
  </UPopover>
</template>
