<script setup lang="ts" generic="T extends Record<string, any>">
import { computed, ref, useTemplateRef } from 'vue'
import type { StepperItem } from '@nuxt/ui'
import type { VFormFieldProps } from '#v/types'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import Form from './index.vue'

export interface StepFormItem extends StepperItem {
  fields: VFormFieldProps[]
}

const props = withDefaults(defineProps<{
  steps: StepFormItem[]
  orientation?: 'horizontal' | 'vertical'
  stickyFooter?: boolean
  submitting?: boolean
  submitLabel?: string
}>(), {
  orientation: 'horizontal',
  stickyFooter: false
})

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
  <div :class="orientation === 'vertical' ? 'grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]' : 'space-y-6'">
    <div :class="orientation === 'vertical' ? 'lg:border-e lg:border-default lg:pe-5' : ''">
      <UStepper
        v-model="currentStep"
        :items="steps"
        :orientation="orientation"
        size="sm"
      />
    </div>
    <div class="min-w-0 space-y-6">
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
      <div
        class="flex items-center justify-between border-t border-default pt-4"
        :class="stickyFooter ? 'sticky bottom-0 z-10 -mx-1 bg-default/95 px-1 pb-2 backdrop-blur-sm' : ''"
      >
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
  </div>
</template>
