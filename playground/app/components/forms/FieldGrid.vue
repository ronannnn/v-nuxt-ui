<script setup lang="ts">
export interface FieldGridItem {
  key: string
  label?: string
  kind?: 'text' | 'date' | 'datetime-local' | 'number' | 'select' | 'toggle' | 'textarea' | 'pair' | 'slot'
  required?: boolean
  error?: string
  spanClass?: string
  inputClass?: string
  placeholder?: string
  items?: any[]
  min?: number
  step?: number
  rows?: number
  activeColor?: 'primary' | 'neutral' | 'info'
  activeVariant?: 'soft' | 'outline'
  pair?: { leftKey: string, rightKey: string, leftPlaceholder?: string, rightPlaceholder?: string }
}

withDefaults(defineProps<{
  fields: FieldGridItem[]
  errors?: Record<string, string | undefined>
  gridClass?: string
}>(), {
  errors: () => ({}),
  gridClass: 'grid min-w-0 grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
})

const model = defineModel<Record<string, any>>({ required: true })
</script>

<template>
  <div :class="gridClass">
    <template
      v-for="f in fields"
      :key="f.key"
    >
      <slot
        v-if="f.kind === 'slot'"
        :name="`field-${f.key}`"
        :field="f"
      />
      <UFormField
        v-else
        :label="f.label"
        :required="f.required"
        :error="f.error ?? errors[f.key]"
        :class="f.spanClass"
      >
        <div
          v-if="f.kind === 'pair' && f.pair"
          class="flex gap-2"
        >
          <UInput
            v-model="model[f.pair.leftKey]"
            class="w-24 shrink-0"
            :placeholder="f.pair.leftPlaceholder"
          />
          <UInput
            v-model="model[f.pair.rightKey]"
            class="min-w-0 flex-1 font-mono text-xs"
            :placeholder="f.pair.rightPlaceholder"
          />
        </div>
        <UToggleGroup
          v-else-if="f.kind === 'toggle'"
          :model-value="model[f.key]"
          :items="f.items ?? []"
          size="xs"
          color="neutral"
          :active-color="f.activeColor ?? 'primary'"
          :active-variant="f.activeVariant ?? 'soft'"
          class="gap-0.5 rounded-md bg-muted p-0.5"
          @update:model-value="v => { if (v !== undefined && v !== null) model[f.key] = v }"
        />
        <USelect
          v-else-if="f.kind === 'select'"
          v-model="model[f.key]"
          :items="f.items ?? []"
          :placeholder="f.placeholder"
          :class="['w-full', f.inputClass]"
        />
        <UTextarea
          v-else-if="f.kind === 'textarea'"
          v-model="model[f.key]"
          :rows="f.rows ?? 2"
          :placeholder="f.placeholder"
          :class="['w-full', f.inputClass]"
        />
        <UInput
          v-else-if="f.kind === 'number'"
          v-model.number="model[f.key]"
          type="number"
          :min="f.min ?? 0"
          :step="f.step"
          :placeholder="f.placeholder"
          :class="['w-full tabular-nums', f.inputClass]"
        />
        <UInput
          v-else
          v-model="model[f.key]"
          :type="f.kind === 'date' || f.kind === 'datetime-local' ? f.kind : undefined"
          :placeholder="f.placeholder"
          :class="['w-full', f.inputClass]"
        />
      </UFormField>
    </template>
    <slot name="extra" />
  </div>
</template>
