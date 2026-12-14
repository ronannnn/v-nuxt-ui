<script setup lang="ts">
import { computed, ref } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import ScrollArea from '#v/components/common/ScrollArea.vue'

export interface BatchTaskItem {
  id: string
  label: string
  detail?: string
  status: 'pending' | 'running' | 'success' | 'failed'
  error?: string
}

const props = withDefaults(defineProps<{
  tasks: BatchTaskItem[]
  title?: string
  running?: boolean
}>(), {
  title: undefined,
  running: false
})

const emit = defineEmits<{
  'retry-failed': []
  'clear': []
}>()

const open = defineModel<boolean>('open', { default: false })
const statusFilter = ref<'all' | 'failed' | 'pending' | 'success'>('all')
const { text } = useLibraryLocale()

const counts = computed(() => {
  let success = 0
  let failed = 0
  let pending = 0
  let running = 0
  for (const t of props.tasks) {
    if (t.status === 'success') success++
    else if (t.status === 'failed') failed++
    else if (t.status === 'running') running++
    else pending++
  }
  const total = props.tasks.length
  const completed = success + failed
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0
  return { total, success, failed, pending, running, completed, percent }
})

const filteredTasks = computed(() => {
  if (statusFilter.value === 'all') return props.tasks
  if (statusFilter.value === 'pending') return props.tasks.filter(t => t.status === 'pending' || t.status === 'running')
  return props.tasks.filter(t => t.status === statusFilter.value)
})

function statusIcon(status: BatchTaskItem['status']): string {
  if (status === 'success') return 'i-lucide-circle-check'
  if (status === 'failed') return 'i-lucide-circle-x'
  if (status === 'running') return 'i-lucide-loader-circle'
  return 'i-lucide-circle-dashed'
}

function statusClass(status: BatchTaskItem['status']): string {
  if (status === 'success') return 'text-success'
  if (status === 'failed') return 'text-error'
  if (status === 'running') return 'text-primary motion-safe:animate-spin'
  return 'text-dimmed'
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="title ?? text('批量任务处理中心', 'Batch task center')"
    :description="text(`总计 ${counts.total} 项 · 成功 ${counts.success} · 失败 ${counts.failed}`, `${counts.total} tasks · ${counts.success} succeeded · ${counts.failed} failed`)"
    :ui="{
      content: 'sm:max-w-lg',
      body: 'p-0 sm:p-0 flex flex-1 flex-col overflow-hidden'
    }"
  >
    <template #body>
      <div class="space-y-3 border-b border-default bg-muted/20 px-4 py-3">
        <div class="flex items-center justify-between text-xs">
          <span class="font-medium text-highlighted">
            {{ running ? text('正在执行批量任务...', 'Processing batch tasks...') : text('任务进度', 'Overall progress') }}
          </span>
          <span class="font-mono tabular-nums text-muted">
            {{ counts.completed }} / {{ counts.total }} ({{ counts.percent }}%)
          </span>
        </div>
        <UProgress
          :model-value="counts.percent"
          :color="counts.failed > 0 ? 'warning' : 'primary'"
          size="sm"
        />

        <UTabs
          v-model="statusFilter"
          :items="[
            { label: text(`全部 (${counts.total})`, `All (${counts.total})`), value: 'all' },
            { label: text(`失败 (${counts.failed})`, `Failed (${counts.failed})`), value: 'failed' },
            { label: text(`进行中 (${counts.pending + counts.running})`, `Active (${counts.pending + counts.running})`), value: 'pending' },
            { label: text(`成功 (${counts.success})`, `Done (${counts.success})`), value: 'success' }
          ]"
          :content="false"
          size="xs"
          color="neutral"
          :ui="{ list: 'bg-muted/70 p-0.5', trigger: 'text-xs' }"
        />
      </div>

      <ScrollArea :enable-horizontal="false" class="min-h-0 flex-1">
        <div v-if="!filteredTasks.length" class="px-4 py-12">
          <UEmpty
            icon="i-lucide-list-checks"
            size="sm"
            :title="text('当前分类下没有任务', 'No tasks match this filter')"
          />
        </div>
        <ul v-else class="divide-y divide-default/80">
          <li
            v-for="task in filteredTasks"
            :key="task.id"
            class="flex items-start gap-2.5 px-4 py-3"
          >
            <UIcon
              :name="statusIcon(task.status)"
              class="mt-0.5 size-4 shrink-0"
              :class="statusClass(task.status)"
            />
            <div class="min-w-0 flex-1 space-y-0.5">
              <div class="flex items-center justify-between gap-2">
                <span class="truncate text-xs font-medium text-highlighted">{{ task.label }}</span>
                <UBadge
                  :label="task.status === 'success'
                    ? text('成功', 'Done')
                    : task.status === 'failed'
                      ? text('失败', 'Failed')
                      : task.status === 'running'
                        ? text('执行中', 'Running')
                        : text('排队', 'Queued')"
                  :color="task.status === 'success' ? 'success' : task.status === 'failed' ? 'error' : task.status === 'running' ? 'primary' : 'neutral'"
                  variant="subtle"
                  size="xs"
                />
              </div>
              <p v-if="task.detail" class="text-[11px] text-muted">
                {{ task.detail }}
              </p>
              <p v-if="task.error" class="text-[11px] text-error">
                {{ task.error }}
              </p>
            </div>
          </li>
        </ul>
      </ScrollArea>
    </template>

    <template #footer>
      <div class="flex w-full items-center justify-between gap-2">
        <UButton
          size="xs"
          color="neutral"
          variant="ghost"
          :disabled="running || !tasks.length"
          :label="text('清空已完成', 'Clear')"
          @click="emit('clear')"
        />
        <div class="flex items-center gap-2">
          <UButton
            v-if="counts.failed > 0"
            size="xs"
            color="warning"
            variant="soft"
            icon="i-lucide-rotate-cw"
            :loading="running"
            :label="text(`重试 ${counts.failed} 项失败任务`, `Retry ${counts.failed} failed`)"
            @click="emit('retry-failed')"
          />
          <UButton
            size="xs"
            :label="text('关闭', 'Close')"
            @click="open = false"
          />
        </div>
      </div>
    </template>
  </USlideover>
</template>
