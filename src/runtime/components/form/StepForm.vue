<script setup lang="ts" generic="T extends Record<string, any>">
import { computed, ref, useTemplateRef } from 'vue'
import type { StepperItem } from '@nuxt/ui'
import type { VFormFieldProps } from '#v/types'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import Form from './index.vue'

export interface StepFormItem extends StepperItem {
  fields: VFormFieldProps[]
}

const props = defineProps<{
  steps: StepFormItem[]
  submitting?: boolean
  submitLabel?: string
}>()

defineSlots<{
  'step-before'?: (props: { step: StepFormItem, index: number, model: T }) => unknown
  'step-after'?: (props: { step: StepFormItem, index: number, model: T }) => unknown
}>()

const emit = defineEmits<{
  submit: [model: T]
}>()

const model = defineModel<T>({ required: true })
const currentStep = ref(0)
const formRef = useTemplateRef<{ validate: () => Promise<unknown> }>('formRef')
const { text } = useLibraryLocale()

const activeStep = computed(() => props.steps[currentStep.value])
const isLastStep = computed(() => currentStep.value >= props.steps.length - 1)

function advanceStep() {
  if (isLastStep.value) {
    emit('submit', model.value)
  } else {
    currentStep.value += 1
  }
}

async function nextStep() {
  if (props.submitting) return
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  advanceStep()
}

function prevStep() {
  if (currentStep.value > 0) {
    currentStep.value -= 1
  }
}
</script>

<template>
  <div class="space-y-6">
    <UStepper
      v-model="currentStep"
      :items="steps"
      size="sm"
    />
    <slot
      v-if="activeStep"
      name="step-before"
      :step="activeStep"
      :index="currentStep"
      :model="model"
    />
    <Form
      v-if="activeStep"
      ref="formRef"
      v-model="model"
      :fields="activeStep.fields"
      @submit="advanceStep"
    />
    <slot
      v-if="activeStep"
      name="step-after"
      :step="activeStep"
      :index="currentStep"
      :model="model"
    />
    <div class="flex items-center justify-between border-t border-default pt-4">
      <UButton
        color="neutral"
        variant="outline"
        :disabled="currentStep === 0 || submitting"
        icon="i-lucide-arrow-left"
        :label="text('上一步', 'Previous')"
        @click="prevStep"
      />
      <UButton
        color="primary"
        :loading="submitting"
        :trailing-icon="isLastStep ? 'i-lucide-check' : 'i-lucide-arrow-right'"
        :label="isLastStep ? (submitLabel ?? text('提交', 'Submit')) : text('下一步', 'Next')"
        @click="nextStep"
      />
    </div>
  </div>
</template>
