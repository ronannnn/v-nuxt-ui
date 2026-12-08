<script setup lang="ts">
import { useToast } from '#imports'
import { inject, computed } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

interface Props {
  permission?: string | string[]
  allowed?: boolean
  mode?: 'hide' | 'disable'
  fallback?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  permission: undefined,
  allowed: undefined,
  mode: 'disable',
  fallback: false
})

// Use the consuming app's hasPermissions function via provide/inject.
// The consuming app should provide('vui:hasPermissions', (perms) => boolean).
// Missing providers deny; menu hints do not replace API authorization.
const hasPermissionsFn = inject<(perms: string | string[]) => boolean>('vui:hasPermissions', () => false)

const hasPerm = computed(() => {
  if (props.allowed !== undefined) return Boolean(props.allowed)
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

const { text } = useLibraryLocale()
const toast = useToast()
const handleClick = (e: Event) => {
  if (shouldDisable.value) {
    e.stopPropagation()
    e.preventDefault()
    toast.add({
      title: text('没有权限', 'Permission denied'),
      description: text('您没有执行此操作的权限', 'You do not have permission to perform this action'),
      color: 'warning'
    })
  }
}
const handleKeyDown = (e: KeyboardEvent) => {
  if (shouldDisable.value && (e.key === 'Enter' || e.key === ' ')) {
    handleClick(e)
  }
}
</script>

<template>
  <div
    v-if="shouldShow"
    @click.capture="handleClick"
    @keydown.capture="handleKeyDown"
  >
    <slot />
  </div>
  <div v-else-if="fallback">
    <slot name="fallback">
      <div class="text-gray-400 text-sm">
        {{ text('无权限', 'No permission') }}
      </div>
    </slot>
  </div>
</template>
