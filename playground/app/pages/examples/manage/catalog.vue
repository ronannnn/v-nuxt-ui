<script setup lang="ts">
definePageMeta({ layout: 'examples' })

const a = useDemoAccessManagement()
const { text, capabilities } = a
</script>

<template>
  <ProAccessCatalog :manager="a">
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

    <template #no-access-actions>
      <UButton
        icon="i-lucide-shield-check"
        :label="text('切换回管理员视角', 'Switch to Administrator')"
        @click="a.switchToAdmin()"
      />
    </template>
  </ProAccessCatalog>
</template>
