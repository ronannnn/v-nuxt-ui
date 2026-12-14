<script setup lang="ts">
definePageMeta({
  middleware: (to) => {
    const rawSection = typeof to.query.section === 'string' ? to.query.section : undefined
    const section = rawSection === 'general'
      ? 'profile'
      : rawSection === 'notifications'
        ? 'mail'
        : rawSection
    return navigateTo(
      {
        path: '/examples/components',
        query: section ? { tab: 'settings', section } : { tab: 'settings' }
      },
      { replace: true }
    )
  }
})
</script>

<template>
  <div />
</template>
