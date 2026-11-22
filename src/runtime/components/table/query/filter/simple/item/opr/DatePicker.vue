<script setup lang="ts" generic="T">
import type { WhereQueryItem, WhereQueryOpr } from '#v/types'
import type { DateRange, DateValue } from 'reka-ui'
import { computed, useTemplateRef } from 'vue'
import { useDate } from '#v/composables/useDate'
import InlineDatePicker from '#v/components/date-picker/Inline.vue'

defineProps<{
  disabled?: boolean
  roundedNone?: boolean
}>()

const whereQueryItem = defineModel<WhereQueryItem<T>>('whereQueryItem', { required: true })
const date = useDate()

// 操作符分类
const OPR_TYPES = {
  range: ['range_gt_lt', 'range_gt_lte', 'range_gte_lt', 'range_gte_lte'] as WhereQueryOpr[],
  singleStartOfDay: ['lt', 'gte'] as WhereQueryOpr[],
  singleEndOfDay: ['lte', 'gt'] as WhereQueryOpr[],
  noCalendar: ['is_null', 'is_not_null'] as WhereQueryOpr[]
}

const isRangeOpr = computed(() =>
  OPR_TYPES.range.includes(whereQueryItem.value.opr as WhereQueryOpr)
)

const isNoCalendarOpr = computed(() =>
  OPR_TYPES.noCalendar.includes(whereQueryItem.value.opr as WhereQueryOpr)
)

// 日历值计算
const calendarValue = computed<null | undefined | DateValue | DateValue[] | DateRange>({
  get() {
    const opr = whereQueryItem.value.opr as string
    const value = whereQueryItem.value.value

    if (OPR_TYPES.range.includes(opr as any)) {
      return {
        start: date.isoUtcStringToDateValue(value?.start),
        end: date.isoUtcStringToDateValue(value?.end)
      }
    }

    if ([...OPR_TYPES.singleStartOfDay, ...OPR_TYPES.singleEndOfDay].includes(opr as any)) {
      return date.isoUtcStringToDateValue(value)
    }

    return null
  },
  set(newValue) {
    const opr = whereQueryItem.value.opr as string
    let updatedValue: any = null

    if (OPR_TYPES.range.includes(opr as any)) {
      const range = newValue as DateRange
      updatedValue = {
        start: date.dateValueToDayjs(range?.start)?.startOf('day').format(),
        end: date.dateValueToDayjs(range?.end)?.endOf('day').format()
      }
    } else if (OPR_TYPES.singleStartOfDay.includes(opr as any)) {
      updatedValue = date.dateValueToDayjs(newValue as DateValue)?.startOf('day').format()
    } else if (OPR_TYPES.singleEndOfDay.includes(opr as any)) {
      updatedValue = date.dateValueToDayjs(newValue as DateValue)?.endOf('day').format()
    }

    whereQueryItem.value = { ...whereQueryItem.value, value: updatedValue }
  }
})

const picker = useTemplateRef('picker')
defineExpose({ focus: () => picker.value?.focus() })
</script>

<template>
  <span v-if="isNoCalendarOpr" />
  <InlineDatePicker
    v-else
    ref="picker"
    v-model="calendarValue"
    :range="isRangeOpr"
    :disabled="disabled"
    :rounded-none="roundedNone"
  />
</template>
