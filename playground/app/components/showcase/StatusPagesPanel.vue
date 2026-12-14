<script setup lang="ts">
const { text } = useLibraryLocale()
const toast = useToast()

type StatusKey = '403' | '404' | '500' | 'maintenance' | 'empty'
const activeStatus = ref<StatusKey>('403')

const statusTabItems = computed(() => [
  { label: text('403 无权限', '403 Forbidden'), icon: 'i-lucide-shield-ban', value: '403' },
  { label: text('404 不存在', '404 Not Found'), icon: 'i-lucide-file-question', value: '404' },
  { label: text('500 服务异常', '500 Error'), icon: 'i-lucide-server-crash', value: '500' },
  { label: text('系统维护中', 'Maintenance'), icon: 'i-lucide-wrench', value: 'maintenance' },
  { label: text('业务空状态', 'Empty'), icon: 'i-lucide-inbox', value: 'empty' }
])

const statusMeta = computed(() => {
  switch (activeStatus.value) {
    case '403':
      return {
        code: '403',
        icon: 'i-lucide-shield-ban',
        tone: 'bg-warning/12 text-warning',
        title: text('抱歉，你无权访问该资源', 'Access denied'),
        description: text('当前账号所在部门与绑定策略均未授予「财务结算表」查看权限。如需临时开通，请联系管理员发起授权审批。', 'Your role and department policies do not permit access to this resource.'),
        primaryLabel: text('申请临时权限', 'Request access'),
        primaryIcon: 'i-lucide-key-round',
        secondaryLabel: text('返回工作台', 'Back to overview')
      }
    case '404':
      return {
        code: '404',
        icon: 'i-lucide-file-question',
        tone: 'bg-primary/12 text-primary',
        title: text('抱歉，访问的页面不存在', 'Page not found'),
        description: text('该单据可能已被归档、删除，或路由参数失效。你可以使用全局命令面板 (⌘K) 快速检索最新业务模块。', 'The requested resource may have been archived or moved.'),
        primaryLabel: text('返回工作台', 'Back to overview'),
        primaryIcon: 'i-lucide-layout-dashboard',
        secondaryLabel: text('查看货代台账', 'View freight orders')
      }
    case '500':
      return {
        code: '500',
        icon: 'i-lucide-server-crash',
        tone: 'bg-error/12 text-error',
        title: text('服务端响应异常', 'Internal server error'),
        description: text('下游仓储网关连接超时（Trace ID: req_94f82c1a）。系统已自动记录异常快照，请稍后重试。', 'Downstream gateway timed out (Trace ID: req_94f82c1a).'),
        primaryLabel: text('立即重试', 'Retry request'),
        primaryIcon: 'i-lucide-rotate-cw',
        secondaryLabel: text('查看操作日志', 'Inspect audit log')
      }
    case 'maintenance':
      return {
        code: '503',
        icon: 'i-lucide-wrench',
        tone: 'bg-info/12 text-info',
        title: text('系统例行升级维护中', 'Scheduled maintenance'),
        description: text('正在升级 7 层策略编译引擎与冷链 WMS 同步队列，预计耗时 10 分钟，期间只读查询不受影响。', 'Policy compiler & WMS sync maintenance is underway. Read-only views remain available.'),
        primaryLabel: text('刷新服务状态', 'Check status'),
        primaryIcon: 'i-lucide-activity',
        secondaryLabel: text('查看策略列表', 'Open policies')
      }
    default:
      return {
        code: 'EMPTY',
        icon: 'i-lucide-inbox',
        tone: 'bg-muted text-muted',
        title: text('暂无待处理的进口货代委托', 'No pending freight orders'),
        description: text('当前港区波次全部单证与提箱任务已办结，你可以立即新建进口货代委托单或前往复杂表格查看台账。', 'All freight dispatches in this wave are complete. Create a new order to begin.'),
        primaryLabel: text('新建进口货代单', 'New import order'),
        primaryIcon: 'i-lucide-plus',
        secondaryLabel: text('浏览全部订单', 'Browse all orders')
      }
  }
})

function onPrimaryAction() {
  if (activeStatus.value === '404') {
    void navigateTo('/')
    return
  }
  if (activeStatus.value === 'empty') {
    void navigateTo('/examples/freight/import/new')
    return
  }
  toast.add({
    title: text(`已触发「${statusMeta.value.primaryLabel}」演示动作`, `Triggered "${statusMeta.value.primaryLabel}"`),
    color: 'success'
  })
}

function onSecondaryAction() {
  if (activeStatus.value === '404' || activeStatus.value === 'empty') void navigateTo('/examples/components?tab=table')
  else if (activeStatus.value === '500') void navigateTo('/examples/manage/audit')
  else if (activeStatus.value === 'maintenance') void navigateTo('/examples/manage/policies')
  else void navigateTo('/')
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden bg-default">
    <div class="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-default bg-default px-4 py-2.5">
      <div class="flex items-center gap-2.5">
        <span class="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <UIcon name="i-lucide-triangle-alert" class="size-4" />
        </span>
        <div>
          <h2 class="text-sm font-semibold text-highlighted">
            {{ text('异常状态与空状态模板', 'Status & empty state templates') }}
          </h2>
          <p class="text-xs text-muted">
            {{ text('基于 ProStatusPage 统一 403 / 404 / 500 / 维护中与业务空状态规范。', 'Standardized 403, 404, 500, maintenance and empty states via ProStatusPage.') }}
          </p>
        </div>
      </div>

      <UTabs
        v-model="activeStatus"
        size="xs"
        variant="pill"
        :content="false"
        :items="statusTabItems"
      />
    </div>

    <ProScrollArea
      class="min-h-0 flex-1"
      viewport-class="bg-default [&>div]:!flex [&>div]:min-h-full [&>div]:flex-col"
      :enable-horizontal="false"
    >
      <ProStatusPage
        card
        :status="activeStatus"
        :code="statusMeta.code"
        :icon="statusMeta.icon"
        :tone-class="statusMeta.tone"
        :title="statusMeta.title"
        :description="statusMeta.description"
      >
        <template #actions>
          <UButton
            color="primary"
            size="sm"
            :icon="statusMeta.primaryIcon"
            :label="statusMeta.primaryLabel"
            @click="onPrimaryAction"
          />
          <UButton
            color="neutral"
            variant="outline"
            size="sm"
            :label="statusMeta.secondaryLabel"
            @click="onSecondaryAction"
          />
        </template>
      </ProStatusPage>
    </ProScrollArea>
  </div>
</template>
