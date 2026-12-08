<script setup lang="ts">
import RuleCatalogPanel from '../../../components/access/RuleCatalogPanel.vue'

definePageMeta({ layout: 'examples' })

const a = useAccessManagement()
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
        <template
          v-if="!capabilities.policies.edit"
          #header-end
        >
          <UButton
            size="xs"
            color="warning"
            variant="outline"
            icon="i-lucide-rotate-ccw"
            :label="text('恢复管理员视角', 'Restore Admin')"
            @click="a.switchToAdmin()"
          />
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
          :description="text('该演示角色未授予权限策略查看能力。', 'This demo role lacks permission to view policies and rule catalog.')"
        >
          <template #actions>
            <UButton
              icon="i-lucide-shield-check"
              :label="text('切换回管理员视角', 'Switch to Administrator')"
              @click="a.switchToAdmin()"
            />
          </template>
        </UEmpty>
      </div>
    </template>
  </div>
</template>
