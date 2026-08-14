<script setup lang="ts">
definePageMeta({
  layout: 'examples'
})

const testProgrammaticNavigation = () => navigateTo('/examples/users')
</script>

<template>
  <div class="flex h-full min-h-0 flex-col gap-3 p-4">
    <div class="flex items-center gap-3">
      <UButton
        icon="i-lucide-send"
        label="测试跳转并展开菜单"
        @click="testProgrammaticNavigation"
      />
      <span class="text-sm text-muted">跳转至“菜单展开测试 / 用户列表”，验证父菜单是否自动展开。</span>
    </div>

    <ProSysMenuTable class="min-h-0 flex-1" />
  </div>
</template>
