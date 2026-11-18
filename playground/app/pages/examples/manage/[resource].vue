<script setup lang="ts">
import { adminResources } from '../../../../shared/resources'

definePageMeta({ layout: 'examples' })
const route = useRoute()
const resource = computed(() => String(route.params.resource))
if (!adminResources[resource.value])
  throw createError({ statusCode: 404, statusMessage: 'Resource not found' })
</script>

<template>
  <DashboardResourceManager :key="resource" :resource="resource" />
</template>
