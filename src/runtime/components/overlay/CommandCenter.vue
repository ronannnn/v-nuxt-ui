<script setup lang="ts">
import { onBeforeUnmount, onMounted, watch } from 'vue'
import type { CommandPaletteGroup } from '@nuxt/ui'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import ScrollArea from '#v/components/common/ScrollArea.vue'

const props = withDefaults(defineProps<{
  groups: CommandPaletteGroup[]
  placeholder?: string
  emptyText?: string
  showTrigger?: boolean
  triggerLabel?: string
  enableMetaK?: boolean
}>(), {
  placeholder: undefined,
  emptyText: undefined,
  showTrigger: true,
  triggerLabel: undefined,
  enableMetaK: true
})

const open = defineModel<boolean>('open', { default: false })
const searchTerm = defineModel<string>('searchTerm', { default: '' })

const { text } = useLibraryLocale()

watch(open, (val) => {
  if (!val) searchTerm.value = ''
})

function onKeydown(event: KeyboardEvent) {
  if (!props.enableMetaK || event.defaultPrevented) return
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    open.value = !open.value
  }
}

onMounted(() => {
  if (props.enableMetaK) {
    window.addEventListener('keydown', onKeydown)
  }
})

onBeforeUnmount(() => {
  if (props.enableMetaK) {
    window.removeEventListener('keydown', onKeydown)
  }
})
</script>

<template>
  <slot
    name="trigger"
    :open="open"
    :toggle="() => { open = !open }"
  >
    <UButton
      v-if="showTrigger"
      color="neutral"
      variant="outline"
      size="sm"
      icon="i-lucide-search"
      :aria-label="triggerLabel ?? text('全局命令与搜索', 'Command palette')"
      class="justify-between gap-2 text-muted hover:text-highlighted"
      @click="open = true"
    >
      <span class="hidden truncate sm:inline">{{ triggerLabel ?? text('搜索页面或命令...', 'Search or jump to...') }}</span>
      <template #trailing>
        <div class="hidden items-center gap-0.5 sm:flex">
          <UKbd size="sm" value="meta" />
          <UKbd size="sm" value="k" />
        </div>
      </template>
    </UButton>
  </slot>

  <UModal
    v-model:open="open"
    :title="text('全局命令面板', 'Command Center')"
    :description="text('快速跳转页面、切换主题或执行全局操作。', 'Quickly navigate pages, switch themes, or trigger actions.')"
    :ui="{
      content: 'sm:max-w-lg p-0 overflow-hidden',
      header: 'sr-only',
      body: 'p-0 sm:p-0'
    }"
  >
    <template #body>
      <UCommandPalette
        v-model:search-term="searchTerm"
        :groups="groups"
        :placeholder="placeholder ?? text('输入命令、页面名称或拼音关键词...', 'Type a command or search...')"
        :close="{ color: 'neutral', variant: 'ghost', size: 'xs' }"
        :ui="{
          root: 'max-h-[420px] flex flex-col',
          input: 'sticky top-0 z-10 bg-default',
          viewport: 'overflow-hidden p-0 flex-1 min-h-0'
        }"
        @update:open="open = $event"
      >
        <template #empty>
          <div class="px-4 py-10 text-center text-xs text-muted">
            {{ emptyText ?? text('没有匹配的命令或页面', 'No matching commands or pages') }}
          </div>
        </template>
      </UCommandPalette>
      <ScrollArea
        v-if="$slots.footer"
        :enable-horizontal="false"
        class="border-t border-default bg-muted/20 px-3 py-2"
      >
        <slot name="footer" />
      </ScrollArea>
    </template>
  </UModal>
</template>
