<script setup lang="ts">
definePageMeta({ layout: 'examples' })
const { settingLinks } = useDashboardNavigation()
const { text } = useLibraryLocale()
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <!-- Keep toolbar in the parent route so it stays mounted across child settings tabs. -->
    <ProPageToolbar
      :items="settingLinks"
      variant="link"
      :aria-label="text('系统设置导航', 'Settings navigation')"
    />
    <ProScrollArea class="min-h-0 flex-1" viewport-class="bg-muted/40">
      <NuxtPage :transition="false" />
    </ProScrollArea>
  </div>
</template>
