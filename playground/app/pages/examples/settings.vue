<script setup lang="ts">
definePageMeta({ layout: 'examples' })
const { settingLinks } = useDashboardNavigation()
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <!-- nuxt-ui-templates/dashboard app/pages/settings.vue: keep toolbar in the parent route. -->
    <UDashboardToolbar>
      <UNavigationMenu
        :items="settingLinks"
        highlight
        class="-mx-1 flex-1"
        aria-label="系统设置导航"
      />
    </UDashboardToolbar>
    <div class="min-h-0 flex-1 overflow-auto bg-muted/40">
      <NuxtPage :transition="false" />
    </div>
  </div>
</template>
