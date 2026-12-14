<script setup lang="ts">
definePageMeta({
  middleware: (to) => {
    const targetSection = String(to.params.section || 'profile')
    if (targetSection === 'members') {
      return navigateTo('/examples/manage/organization', { replace: true })
    }
    const mapped = targetSection === 'general'
      ? 'profile'
      : targetSection === 'notifications'
        ? 'mail'
        : targetSection
    return navigateTo(
      {
        path: '/examples/components',
        query: { tab: 'settings', section: mapped }
      },
      { replace: true }
    )
  }
})
</script>

<template>
  <div />
</template>
