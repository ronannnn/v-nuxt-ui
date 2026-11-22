<script setup lang="ts" generic="T">
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

import type { FormErrorEvent, FormSubmitEvent } from '@nuxt/ui'
import type { FormTemplateProps } from '#v/types'
import { isEmptyString } from '#v/utils/string'
import { getColSpanClassFromResponsive } from '#v/utils/form'
import { useTemplateRef, computed, toValue } from 'vue'
import FormField from './field/index.vue'
import * as z from 'zod'

const { text: translate } = useLibraryLocale()

const props = defineProps<FormTemplateProps<T>>()

const emit = defineEmits<{ submit: [event: FormSubmitEvent<T>], error: [event: FormErrorEvent] }>()

const form = useTemplateRef('form')

// 显式 required 时强制必填：
// 用 pipe 包裹，第一段拦截 undefined/null/空字符串/空数组（自定义消息），第二段保留原 zodType 的类型校验（min/enum 等）。
// pipe 的可选特性由第一段（z.any()）决定，所以 z.object 不会把缺失的 key 静默跳过，各字段独立报错。
function toRequiredZodType(zodType?: z.ZodType): z.ZodType {
  return z.pipe(
    z.any().superRefine((value: unknown, ctx) => {
      if (value === undefined || value === null
        || (typeof value === 'string' && value.trim() === '')
        || (Array.isArray(value) && value.length === 0)) {
        ctx.addIssue({ code: 'custom', message: translate('该字段为必填项', 'This field is required') })
      }
    }),
    zodType ?? z.any()
  )
}

const schema = computed(() => {
  const schemaObj: Record<string, z.ZodType> = {}
  props.fields
    .filter(field => !field.hidden && !field.disabled)
    .forEach((field) => {
      if (!field.name) {
        return
      }
      const required = toValue(field.required) // 解包 ref/computed，普通数组中传入的 computed 不会自动解包
      if (required === false) { // 这里不能用!required，undefined的情况不去设置optional
        schemaObj[field.name] = field.zodType?.optional() ?? z.any().optional()
      } else if (required) {
        schemaObj[field.name] = toRequiredZodType(field.zodType)
      } else if (field.zodType) {
        schemaObj[field.name] = field.zodType
      }
    })
  return z.object(schemaObj)
})

const normFields = computed(() => props.fields
  .filter(field => !field.hidden)
  .map(field => ({
    ...field,
    required: field.required === undefined
      ? (field.disabled || !field.zodType ? false : !field.zodType.safeParse(undefined).success)
      : toValue(field.required)
  })))

defineExpose({
  validate: () => form.value?.validate({}),
  clear: (name?: string) => form.value?.clear(name),
  getErrors: (name?: string) => form.value?.getErrors(name),
  setErrors: (errors: Parameters<NonNullable<typeof form.value>['setErrors']>[0], name?: string) => form.value?.setErrors(errors, name),
  dirty: computed(() => form.value?.dirty ?? false)
})

const onlyContentType = ['separator']
</script>

<template>
  <UForm
    ref="form"
    v-bind="formProps"
    :schema="schema"
    :state="modelValue"
    :validate-on="formProps?.validateOn ?? ['change']"
    @submit="event => emit('submit', event as FormSubmitEvent<T>)"
    @error="event => emit('error', event)"
  >
    <div class="grid grid-cols-24 gap-3 sm:gap-4">
      <UFormField
        v-for="(field, index) in normFields"
        :key="field.name ?? `${field.type}-${index}`"
        :name="field.name"
        :label="field.label"
        :help="field.help"
        :error="field.error"
        :required="field.required"
        :class="getColSpanClassFromResponsive(field.colSpan ?? '24')"
        :ui="{
          label: field.disabled ? 'text-dimmed flex items-center' : 'flex items-center'
        }"
      >
        <template v-if="!onlyContentType.includes(field.type)" #label>
          <span>{{ field.label }}</span>
          <UTooltip
            v-if="!isEmptyString(field.annotation)"
            :text="field.annotation"
            :ui="{ text: 'whitespace-pre-line', content: 'h-fit' }"
            :content="{ side: 'top' }"
          >
            <UIcon name="i-lucide-circle-question-mark" class="mx-px" />
          </UTooltip>
        </template>
        <FormField
          :field="field"
          :model-value="modelValue"
          @trigger-submit="onTriggerSubmit"
          @update:model-value="val => onUpdateModelValue?.(val)"
        />
      </UFormField>
    </div>
  </UForm>
</template>
