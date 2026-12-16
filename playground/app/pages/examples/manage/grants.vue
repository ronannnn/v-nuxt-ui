<script setup lang="ts">
definePageMeta({ layout: 'examples' })

const a = useDemoAccessManagement()
const { text } = a
</script>

<template>
  <ProAccessGrants :manager="a">
    <template #readonly-banner-action>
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
  </ProAccessGrants>
</template>
