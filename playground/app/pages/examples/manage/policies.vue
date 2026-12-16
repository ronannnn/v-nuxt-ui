<script setup lang="ts">
definePageMeta({
  layout: 'examples',
  middleware: [
    (to) => {
      const legacyTab = String(to.query.tab ?? '')
      if (legacyTab === 'catalog') {
        return navigateTo('/examples/manage/catalog', { replace: true })
      }
      if (['roles', 'bindings', 'grants', 'preview'].includes(legacyTab)) {
        const query: Record<string, string> = {}
        if (to.query.role) query.role = String(to.query.role)
        if (to.query.department) query.department = String(to.query.department)
        if (to.query.user) query.user = String(to.query.user)
        return navigateTo({ path: '/examples/manage/grants', query }, { replace: true })
      }
    }
  ]
})

const a = useDemoAccessManagement()
const { text, capabilities } = a
</script>

<template>
  <ProAccessPolicies :manager="a">
    <template
      v-if="!capabilities.policies.edit"
      #toolbar-start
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

    <template #no-access-actions>
      <UButton
        icon="i-lucide-shield-check"
        :label="text('切换回管理员视角', 'Switch to Administrator')"
        @click="a.switchToAdmin()"
      />
    </template>
  </ProAccessPolicies>
</template>
