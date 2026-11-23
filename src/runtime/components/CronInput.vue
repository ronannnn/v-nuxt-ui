<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { cronToCn } from '#v/utils/cron'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

const props = defineProps<{
  disabled?: boolean
  presets?: { label: string, value: string }[]
}>()

const modelValue = defineModel<string>({ default: '0 0 * * *' })
const { text, locale } = useLibraryLocale()

const defaultPresets = computed(() => props.presets ?? [
  { label: text('每分钟', 'Every minute'), value: '* * * * *' },
  { label: text('每小时整点', 'Hourly'), value: '0 * * * *' },
  { label: text('每天零点', 'Daily at 00:00'), value: '0 0 * * *' },
  { label: text('每周一 09:00', 'Mondays at 09:00'), value: '0 9 * * 1' },
  { label: text('每月 1 日零点', 'Monthly on 1st'), value: '0 0 1 * *' }
])

const parts = ref<string[]>(['0', '0', '*', '*', '*'])

watch(modelValue, (expr) => {
  const split = (expr || '0 0 * * *').trim().split(/\s+/)
  if (split.length === 5) parts.value = split
}, { immediate: true })

function updatePart(index: number, val: string) {
  const next = [...parts.value]
  next[index] = val.trim() || '*'
  parts.value = next
  modelValue.value = next.join(' ')
}

const fieldDefs = computed(() => [
  { index: 0, label: text('分 (0-59)', 'Minute') },
  { index: 1, label: text('时 (0-23)', 'Hour') },
  { index: 2, label: text('日 (1-31)', 'Day') },
  { index: 3, label: text('月 (1-12)', 'Month') },
  { index: 4, label: text('周 (0-6)', 'Weekday') }
])

const preview = computed(() => {
  const cn = cronToCn(modelValue.value)
  if (!cn) return { valid: false, message: text('无效的 5 段 Cron 表达式', 'Invalid 5-field cron expression') }
  return {
    valid: true,
    message: locale.value === 'en' ? 'Valid 5-field cron expression' : cn
  }
})
</script>

<template>
  <div class="space-y-3 rounded-xl border border-default bg-default p-3.5">
    <div class="flex flex-wrap items-center gap-1.5">
      <UButton
        v-for="preset in defaultPresets"
        :key="preset.value"
        size="xs"
        :color="modelValue === preset.value ? 'primary' : 'neutral'"
        :variant="modelValue === preset.value ? 'subtle' : 'outline'"
        :disabled="disabled"
        :label="preset.label"
        @click="modelValue = preset.value"
      />
    </div>
    <div class="grid grid-cols-5 gap-2">
      <div v-for="field in fieldDefs" :key="field.index" class="space-y-1">
        <label class="block text-[11px] text-muted">{{ field.label }}</label>
        <UInput
          :model-value="parts[field.index]"
          size="xs"
          :disabled="disabled"
          class="font-mono"
          @update:model-value="updatePart(field.index, String($event))"
        />
      </div>
    </div>
    <div class="flex items-center justify-between gap-2 text-xs">
      <span :class="preview.valid ? 'text-muted' : 'text-error'">
        {{ preview.message }}
      </span>
      <UBadge
        :color="preview.valid ? 'neutral' : 'error'"
        variant="subtle"
        size="sm"
        class="font-mono"
      >
        {{ modelValue }}
      </UBadge>
    </div>
  </div>
</template>
