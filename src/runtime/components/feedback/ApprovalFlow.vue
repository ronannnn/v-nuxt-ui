<script setup lang="ts">
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

export interface ApprovalFlowStep {
  id: string
  label: string
  assignee?: string
  role?: string
  status: 'approved' | 'current' | 'rejected' | 'pending'
  time?: string
  comment?: string
}

withDefaults(defineProps<{
  steps: ApprovalFlowStep[]
  compact?: boolean
}>(), {
  compact: false
})

const { text } = useLibraryLocale()

function stepIcon(status: ApprovalFlowStep['status']): string {
  if (status === 'approved') return 'i-lucide-check'
  if (status === 'rejected') return 'i-lucide-x'
  if (status === 'current') return 'i-lucide-clock-3'
  return 'i-lucide-circle-dashed'
}

function nodeClass(status: ApprovalFlowStep['status']): string {
  if (status === 'approved') return 'border-success bg-success/12 text-success'
  if (status === 'rejected') return 'border-error bg-error/12 text-error'
  if (status === 'current') return 'border-primary bg-primary/12 text-primary ring-2 ring-primary/20'
  return 'border-default bg-muted/40 text-dimmed'
}

function lineClass(status: ApprovalFlowStep['status']): string {
  if (status === 'approved') return 'bg-success/55'
  if (status === 'rejected') return 'bg-error/55'
  return 'bg-default'
}
</script>

<template>
  <div class="@container w-full">
    <ol class="flex w-full flex-col gap-3 @md:flex-row @md:flex-nowrap @md:items-start">
      <li
        v-for="(step, idx) in steps"
        :key="step.id"
        class="flex min-w-0 flex-1 items-start"
      >
        <div class="flex min-w-0 flex-1 flex-row items-center gap-2.5 @md:flex-col @md:items-start @md:gap-1.5 @md:pe-2">
          <div class="flex shrink-0 items-center gap-2 @md:w-full">
            <span
              class="flex size-6 shrink-0 items-center justify-center rounded-full border"
              :class="nodeClass(step.status)"
            >
              <UIcon :name="stepIcon(step.status)" class="size-3.5" />
            </span>
            <div
              v-if="idx < steps.length - 1"
              class="hidden h-px min-w-6 flex-1 @md:block"
              :class="lineClass(step.status)"
            />
          </div>

          <div class="min-w-0 flex-1 space-y-0.5">
            <div class="flex flex-wrap items-center gap-1.5">
              <span
                class="truncate text-xs font-medium"
                :class="step.status === 'pending' ? 'text-muted' : 'text-highlighted'"
              >
                {{ step.label }}
              </span>
              <UBadge
                v-if="step.status === 'current'"
                :label="text('当前', 'Active')"
                color="primary"
                variant="subtle"
                size="xs"
              />
            </div>
            <p
              v-if="!compact && (step.assignee || step.role)"
              class="truncate text-[11px] text-muted"
            >
              {{ [step.assignee, step.role].filter(Boolean).join(' · ') }}
            </p>
            <p
              v-if="!compact && step.time"
              class="font-mono text-[10px] tabular-nums text-dimmed"
            >
              {{ step.time }}
            </p>
          </div>
        </div>
      </li>
    </ol>
  </div>
</template>
