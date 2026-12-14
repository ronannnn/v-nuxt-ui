<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import ScrollArea from '#v/components/common/ScrollArea.vue'

export interface ShortcutHelpItem {
  keys: string[]
  label: string
}

export interface ShortcutHelpGroup {
  title: string
  items: ShortcutHelpItem[]
}

const props = withDefaults(defineProps<{
  groups: ShortcutHelpGroup[]
  title?: string
  description?: string
  enableQuestionKey?: boolean
}>(), {
  title: undefined,
  description: undefined,
  enableQuestionKey: true
})

const open = defineModel<boolean>('open', { default: false })
const { text } = useLibraryLocale()

function onKeydown(event: KeyboardEvent) {
  if (!props.enableQuestionKey || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return
  if (event.key !== '?') return
  const target = event.target
  if (target instanceof HTMLElement && target.closest('input, textarea, select, [contenteditable="true"]')) return
  event.preventDefault()
  open.value = !open.value
}

onMounted(() => {
  if (props.enableQuestionKey) {
    window.addEventListener('keydown', onKeydown)
  }
})

onBeforeUnmount(() => {
  if (props.enableQuestionKey) {
    window.removeEventListener('keydown', onKeydown)
  }
})
</script>

<template>
  <UModal
    v-model:open="open"
    :title="title ?? text('键盘快捷键', 'Keyboard shortcuts')"
    :description="description ?? text('熟悉高频快捷键，无需离开键盘即可高效操作。', 'Navigate tables, modals, and workspaces without leaving the keyboard.')"
    :ui="{ content: 'sm:max-w-xl' }"
  >
    <template #body>
      <ScrollArea :enable-horizontal="false" class="max-h-[60vh]">
        <div class="grid gap-5 sm:grid-cols-2">
          <section
            v-for="group in groups"
            :key="group.title"
            class="space-y-2.5"
          >
            <h3 class="text-xs font-semibold text-muted">
              {{ group.title }}
            </h3>
            <ul class="divide-y divide-default/70 rounded-lg border border-default bg-default">
              <li
                v-for="(item, idx) in group.items"
                :key="idx"
                class="flex items-center justify-between gap-3 px-3 py-2 text-xs"
              >
                <span class="text-default">{{ item.label }}</span>
                <div class="flex shrink-0 items-center gap-1">
                  <UKbd
                    v-for="keyName in item.keys"
                    :key="keyName"
                    size="sm"
                    variant="subtle"
                    :value="keyName"
                  />
                </div>
              </li>
            </ul>
          </section>
        </div>
      </ScrollArea>
    </template>
    <template #footer>
      <div class="flex w-full items-center justify-between text-xs text-muted">
        <span>{{ text('任意界面按 ? 呼出或关闭此面板', 'Press ? anywhere to toggle this sheet') }}</span>
        <UButton
          size="xs"
          :label="text('知道了', 'Done')"
          @click="open = false"
        />
      </div>
    </template>
  </UModal>
</template>
