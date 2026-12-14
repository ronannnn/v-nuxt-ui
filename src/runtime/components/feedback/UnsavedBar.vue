<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

const props = withDefaults(defineProps<{
  dirty: boolean
  saving?: boolean
  changeCount?: number
  message?: string
  showDiffButton?: boolean
  saveShortcut?: boolean
  position?: 'fixed' | 'sticky'
}>(), {
  saving: false,
  changeCount: undefined,
  message: undefined,
  showDiffButton: false,
  saveShortcut: true,
  position: 'fixed'
})

const emit = defineEmits<{
  save: []
  discard: []
  diff: []
}>()

const { text } = useLibraryLocale()

function onKeydown(event: KeyboardEvent) {
  if (!props.dirty || !props.saveShortcut || props.saving || event.defaultPrevented) return
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
    event.preventDefault()
    emit('save')
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <Transition
    enter-active-class="transition duration-200 ease-out"
    enter-from-class="translate-y-4 opacity-0"
    enter-to-class="translate-y-0 opacity-100"
    leave-active-class="transition duration-150 ease-in"
    leave-from-class="translate-y-0 opacity-100"
    leave-to-class="translate-y-3 opacity-0"
  >
    <div
      v-if="dirty"
      role="status"
      :class="position === 'sticky'
        ? 'sticky bottom-4 z-40 mx-auto w-fit max-w-full px-3'
        : 'fixed bottom-5 start-1/2 z-40 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2'"
    >
      <div class="flex flex-wrap items-center gap-2 rounded-full border border-default bg-default/95 py-1.5 ps-3.5 pe-2 shadow-lg backdrop-blur-md">
        <span class="relative flex size-2 shrink-0">
          <span class="size-2 rounded-full bg-warning" />
        </span>
        <span class="text-xs font-medium text-highlighted">
          {{ message ?? text('有未保存的更改', 'Careful — you have unsaved changes') }}
        </span>
        <UBadge
          v-if="changeCount && changeCount > 0"
          :label="text(`${changeCount} 项`, `${changeCount}`)"
          color="warning"
          variant="subtle"
          size="xs"
          class="tabular-nums"
        />

        <USeparator orientation="vertical" class="mx-0.5 h-4" />

        <UButton
          v-if="showDiffButton"
          size="xs"
          color="neutral"
          variant="ghost"
          icon="i-lucide-git-compare"
          :label="text('查看差异', 'Diff')"
          @click="emit('diff')"
        />
        <UButton
          size="xs"
          color="neutral"
          variant="ghost"
          :disabled="saving"
          :label="text('放弃更改', 'Reset')"
          @click="emit('discard')"
        />
        <UButton
          size="xs"
          color="primary"
          variant="solid"
          :loading="saving"
          :label="text('保存更改', 'Save changes')"
          class="rounded-full"
          @click="emit('save')"
        >
          <template v-if="saveShortcut" #trailing>
            <UKbd size="sm" value="meta" />
            <UKbd size="sm" value="s" />
          </template>
        </UButton>
      </div>
    </div>
  </Transition>
</template>
