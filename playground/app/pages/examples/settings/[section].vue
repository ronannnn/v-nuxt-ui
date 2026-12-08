<script setup lang="ts">
definePageMeta({
  middleware: (to) => {
    const targetSection = String(to.params.section || 'general')
    if (targetSection === 'members') {
      return navigateTo('/examples/manage/organization', { replace: true })
    }
    if (['general', 'notifications', 'security'].includes(targetSection)) {
      return navigateTo(
        {
          path: '/examples/settings',
          query: targetSection === 'general' ? undefined : { section: targetSection }
        },
        { replace: true }
      )
    }
    return navigateTo('/examples/settings', { replace: true })
  }
})
</script>

<template>
  <div />
</template>
