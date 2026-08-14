<script setup lang="ts">
definePageMeta({
  layout: 'examples'
})

const testProgrammaticNavigation = (path: string) => navigateTo(path)
</script>

<template>
  <div class="flex h-full min-h-0 flex-col gap-3 p-4">
    <div class="flex flex-wrap items-center gap-3">
      <UButton
        icon="i-lucide-send"
        label="测试四级目录：用户列表"
        @click="testProgrammaticNavigation('/examples/users')"
      />
      <UButton
        color="neutral"
        icon="i-lucide-send"
        label="测试四级目录：流程列表"
        @click="testProgrammaticNavigation('/examples/flows')"
      />
      <span class="text-sm text-muted">验证“菜单展开测试 / 二级目录 / 三级目录 / 页面”会完整自动展开。</span>
    </div>

    <ProSysMenuTable class="min-h-0 flex-1" />
  </div>
</template>
