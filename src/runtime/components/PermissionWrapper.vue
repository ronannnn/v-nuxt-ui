<script setup lang="ts">
import { useToast } from '@nuxt/ui/composables'
import { inject, computed } from 'vue'

interface Props {
  permission: string | string[]
  mode?: 'hide' | 'disable'
  fallback?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  mode: 'disable',
  fallback: false
})

// Use the consuming app's hasPermissions function via provide/inject.
// The consuming app should provide('vui:hasPermissions', (perms) => boolean).
// Missing providers deny; menu hints do not replace API authorization.
const hasPermissionsFn = inject<(perms: string | string[]) => boolean>('vui:hasPermissions', () => false)

const hasPerm = computed(() => {
  if (!props.permission || (Array.isArray(props.permission) && !props.permission.length)) return false
  return hasPermissionsFn(props.permission)
})

const shouldShow = computed(() => {
  if (props.mode === 'hide') {
    return hasPerm.value
  }
  return true
})

const shouldDisable = computed(() => {
  return props.mode === 'disable' && !hasPerm.value
})

const toast = useToast()
const handleClick = (e: Event) => {
  if (shouldDisable.value) {
    e.stopPropagation()
    e.preventDefault()
    toast.add({
      title: '没有权限',
      description: '您没有执行此操作的权限',
      color: 'warning'
    })
  }
}
</script>

<template>
  <div
    v-if="shouldShow"
    @click.capture="handleClick"
  >
    <slot />
  </div>
  <div v-else-if="fallback">
    <slot name="fallback">
      <div class="text-gray-400 text-sm">
        No permission
      </div>
    </slot>
  </div>
</template>
