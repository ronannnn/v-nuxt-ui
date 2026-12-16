<script setup lang="ts">
import type { AccessManagementAdapter } from '../adapter'
import { type AccessManagementState, resolveAccessManager } from '../useAccessManagement'
import RuleCatalogPanel from './RuleCatalogPanel.vue'

const props = defineProps<{
  manager?: AccessManagementState
  adapter?: AccessManagementAdapter
}>()

const a = resolveAccessManager(props, 'AccessCatalog')

const {
  text,
  context,
  capabilities,
  loading,
  error
} = a
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden bg-default">
    <template v-if="context && capabilities.policies.view">
      <RuleCatalogPanel
        :context="context"
        :action-label="a.actionLabel"
      >
        <template #header-end>
          <slot name="header-end" :manager="a" />
        </template>
      </RuleCatalogPanel>
    </template>

    <template v-else>
      <UAlert
        v-if="error"
        :title="error"
        color="error"
        variant="soft"
        class="m-4 shrink-0"
      />

      <div
        v-if="!context && loading"
        class="flex flex-1 items-center justify-center"
      >
        <UIcon name="i-lucide-loader-circle" class="size-6 animate-spin text-muted" />
      </div>

      <div
        v-else-if="context"
        class="flex flex-1 items-center justify-center p-6"
      >
        <UEmpty
          icon="i-lucide-shield-off"
          :title="text('当前身份无权限访问规则库', 'No access to Rule catalog')"
          :description="text('当前身份未授予权限策略查看能力。', 'Current identity lacks permission to view policies and rule catalog.')"
        >
          <template #actions>
            <slot name="no-access-actions" :manager="a" />
          </template>
        </UEmpty>
      </div>
    </template>
  </div>
</template>
