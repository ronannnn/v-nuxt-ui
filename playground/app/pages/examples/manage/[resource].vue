<script setup lang="ts">
import { adminResources } from '../../../../shared/resources'

definePageMeta({
  layout: 'examples',
  middleware: [
    (to) => {
      const res = String(to.params.resource ?? '')
      if (res === 'users' || res === 'departments') {
        return navigateTo('/examples/manage/organization', { replace: true })
      }
      if (res === 'roles') {
        return navigateTo('/examples/manage/grants', { replace: true })
      }
      if (res === 'orders') {
        return navigateTo('/examples/components?tab=table', { replace: true })
      }
      if (!adminResources[res]) {
        return abortNavigation(createError({ statusCode: 404, statusMessage: 'Resource not found' }))
      }
    }
  ]
})

const route = useRoute()
const resource = computed(() => typeof route.params.resource === 'string' ? route.params.resource : '')
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden">
    <DashboardResourceManager
      v-if="resource && adminResources[resource]"
      :key="resource"
      :resource="resource"
    />
  </div>
</template>
