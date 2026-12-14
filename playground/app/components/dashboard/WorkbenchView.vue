<script setup lang="ts">
import type { FreightOrderRecord } from '../../composables/useFreightOrders'

defineProps<{
  todoItems: Array<{ id: string, title: [string, string], meta: [string, string], priority: 'high' | 'medium', done: boolean, to?: string }>
  importOrders: FreightOrderRecord[]
  liveOrderCount: number
  shortcuts: Array<{ label: string, desc: string, icon: string, to: string }>
}>()

const emit = defineEmits<{
  'complete-todo': [item: { id: string, title: [string, string], meta: [string, string], priority: 'high' | 'medium', done: boolean, to?: string }, action: 'approve' | 'reject']
}>()

const { text } = useLibraryLocale()
</script>

<template>
  <div class="dashboard-page flex-1 bg-muted/25">
    <div class="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-default bg-default px-5 py-4 sm:px-6">
      <div class="flex items-center gap-3.5">
        <span class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
          <UIcon name="i-lucide-sparkles" class="size-5" />
        </span>
        <div>
          <h2 class="text-sm font-semibold text-highlighted sm:text-base">
            {{ text('下午好，欢迎回到运营与权限工作台', 'Good afternoon, welcome to your operations workbench') }}
          </h2>
          <p class="mt-0.5 text-xs text-muted">
            {{ text(`当前待办 ${todoItems.filter(t => !t.done).length} 项 · 进口货代 ${importOrders.length} 单 · 实时订单 ${liveOrderCount} 笔`, `${todoItems.filter(t => !t.done).length} pending tasks · ${importOrders.length} import freight · ${liveOrderCount} live orders`) }}
          </p>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <UButton
          to="/examples/freight/import/new"
          size="xs"
          color="primary"
          icon="i-lucide-file-plus-2"
          :label="text('新建进口货代单', 'New import order')"
        />
        <UButton
          to="/examples/manage/grants"
          size="xs"
          color="neutral"
          variant="outline"
          icon="i-lucide-shield-check"
          :label="text('授权管理', 'Access grants')"
        />
      </div>
    </div>

    <div class="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div class="space-y-5">
        <ProAnalyticsPanel
          :title="text('我的待办审批', 'Pending approvals')"
          :description="text('支持直接审批通过或退回，实时更新待办计数。', 'Approve or return items inline.')"
        >
          <div class="divide-y divide-default border-t border-default">
            <div
              v-for="item in todoItems"
              :key="item.id"
              class="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 sm:px-6"
              :class="item.done && 'opacity-50'"
            >
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2">
                  <UBadge
                    :label="item.done ? text('已处理', 'Done') : (item.priority === 'high' ? text('紧急', 'Urgent') : text('常规', 'Normal'))"
                    :color="item.done ? 'neutral' : (item.priority === 'high' ? 'warning' : 'info')"
                    variant="subtle"
                    size="xs"
                  />
                  <NuxtLink
                    v-if="item.to"
                    :to="item.to"
                    class="truncate text-sm font-medium text-highlighted hover:text-primary hover:underline"
                  >
                    {{ text(...item.title) }}
                  </NuxtLink>
                  <span v-else class="truncate text-sm font-medium text-highlighted">{{ text(...item.title) }}</span>
                </div>
                <p class="mt-0.5 text-xs text-muted">
                  {{ text(...item.meta) }}
                </p>
              </div>
              <div
                v-if="!item.done"
                class="flex shrink-0 items-center gap-1.5"
              >
                <UButton
                  size="xs"
                  color="neutral"
                  variant="outline"
                  :label="text('退回', 'Return')"
                  @click="emit('complete-todo', item, 'reject')"
                />
                <UButton
                  size="xs"
                  color="primary"
                  :label="text('通过', 'Approve')"
                  @click="emit('complete-todo', item, 'approve')"
                />
              </div>
            </div>
          </div>
        </ProAnalyticsPanel>

        <ProAnalyticsPanel
          :title="text('最近进口货代订单', 'Recent import freight orders')"
          :description="text('点击单号直接在独立新页签中打开编辑。', 'Click any order to edit in a dedicated tab.')"
        >
          <template #actions>
            <UButton
              to="/examples/components?tab=table"
              size="xs"
              color="neutral"
              variant="ghost"
              trailing-icon="i-lucide-arrow-up-right"
              :label="text('复杂表格台账', 'Freight table')"
            />
          </template>
          <div class="divide-y divide-default border-t border-default">
            <NuxtLink
              v-for="ord in importOrders.slice(0, 4)"
              :key="ord.id"
              :to="`/examples/freight/import/${ord.id}`"
              class="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-muted/40 sm:px-6"
            >
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <span class="font-mono text-xs font-semibold text-primary">{{ ord.orderNo }}</span>
                  <UBadge
                    :label="ord.declarationType"
                    color="neutral"
                    variant="outline"
                    size="xs"
                  />
                </div>
                <p class="mt-0.5 truncate text-xs text-muted">
                  {{ ord.customerName }} · {{ ord.containerNorm }}
                </p>
              </div>
              <div class="text-end text-xs tabular-nums">
                <span class="font-semibold text-highlighted">{{ ord.customsStatus }}</span>
                <span class="block text-[11px] text-dimmed">{{ ord.arriveDate || '—' }}</span>
              </div>
            </NuxtLink>
          </div>
        </ProAnalyticsPanel>
      </div>

      <ProAnalyticsPanel :title="text('工作区快捷入口', 'Quick navigation')">
        <nav :aria-label="text('工作区快捷入口', 'Workspace shortcuts')" class="divide-y divide-default border-t border-default">
          <NuxtLink
            v-for="item in shortcuts"
            :key="item.to"
            :to="item.to"
            class="group flex items-center gap-3 px-5 py-3 hover:bg-muted/50 sm:px-6"
          >
            <span class="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted transition-colors group-hover:bg-primary/10 group-hover:text-primary">
              <UIcon :name="item.icon" class="size-4" />
            </span>
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm font-medium text-highlighted">
                {{ item.label }}
              </p>
              <p class="truncate text-xs text-muted">
                {{ item.desc }}
              </p>
            </div>
            <UIcon name="i-lucide-arrow-up-right" class="size-3.5 shrink-0 text-dimmed group-hover:text-default" />
          </NuxtLink>
        </nav>
      </ProAnalyticsPanel>
    </div>
  </div>
</template>
