<script setup lang="ts" generic="T">
import type { FormTemplateProps } from '#v/types'
import { isEmptyString, getColSpanClassFromResponsive } from '#v/utils'
import { useTemplateRef, computed, toValue } from 'vue'
import FormField from './field/index.vue'
import * as z from 'zod'

const props = defineProps<FormTemplateProps<T>>()

const form = useTemplateRef('form')

// 显式 required: true 时强制必填：refine 会拦截 undefined/null/空字符串/空数组（即使 zodType 自带 optional/nullable 也能生效）
function toRequiredZodType(zodType?: z.ZodType): z.ZodType {
  const base: z.ZodType = zodType ?? z.any()
  return base.refine(
    (value: unknown) => value !== undefined && value !== null
      && (typeof value !== 'string' || value.trim() !== '')
      && !(Array.isArray(value) && value.length === 0),
    { message: '该字段为必填项' }
  )
}

const schema = computed(() => {
  const schemaObj: Record<string, z.ZodType> = {}
  const requiredNames: string[] = []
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
        requiredNames.push(field.name)
      } else if (field.zodType) {
        schemaObj[field.name] = field.zodType
      }
    })
  const objSchema = z.object(schemaObj)
  // zod v4 的 z.object 会静默跳过「缺失且 schema 为 optional」的 key，这里手动兜住 required 字段 key 完全缺失的情况
  if (requiredNames.length === 0) {
    return objSchema
  }
  return objSchema.superRefine((obj, ctx) => {
    for (const name of requiredNames) {
      if (!(name in obj)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: [name], message: '该字段为必填项' })
      }
    }
  })
})

const normFields = computed(() => props.fields
  .filter(field => !field.hidden)
  .map(field => ({
    ...field,
    required: field.required === undefined
      ? (field.zodType?.safeParse(undefined).success || field.disabled ? false : true)
      : toValue(field.required)
  })))

defineExpose({
  validate: () => form.value?.validate({})
})

const onlyContentType = ['separator']
</script>

<template>
  <UForm
    ref="form"
    :schema="schema"
    :state="modelValue"
    :validate-on="['change']"
  >
    <div class="grid grid-cols-24 gap-3 sm:gap-4">
      <UFormField
        v-for="field in normFields"
        :key="field.name"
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
          @update:model-value="onUpdateModelValue"
        />
      </UFormField>
    </div>
  </UForm>
</template>
