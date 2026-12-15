<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ButtonProps } from '@nuxt/ui'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import ScrollArea from '#v/components/common/ScrollArea.vue'

export interface NotificationCenterItem {
  id: string
  category?: string
  title: string
  description?: string
  time?: string
  icon?: string
  read: boolean
  to?: string
  tone?: 'primary' | 'warning' | 'error' | 'success' | 'neutral'
}

const props = withDefaults(defineProps<{
  items: NotificationCenterItem[]
  categories?: Array<{ key: string, label: string }>
  side?: 'top' | 'right' | 'bottom' | 'left'
  size?: ButtonProps['size']
  title?: string
}>(), {
  categories: undefined,
  side: 'bottom',
  size: 'sm',
  title: undefined
})

const emit = defineEmits<{
  'select': [item: NotificationCenterItem]
  'mark-read': [id: string]
  'mark-all-read': []
  'clear-read': []
}>()

const open = defineModel<boolean>('open', { default: false })
const activeTab = ref('all')
const { text } = useLibraryLocale()

const unreadCount = computed(() => props.items.filter(item => !item.read).length)

const tabItems = computed(() => {
  const base = [{ label: text('全部', 'All'), value: 'all' }]
  if (!props.categories?.length) return base
  return [
    ...base,
    ...props.categories.map(cat => ({ label: cat.label, value: cat.key }))
  ]
})

const filteredItems = computed(() => {
  if (activeTab.value === 'all') return props.items
  return props.items.filter(item => item.category === activeTab.value)
})

function handleSelect(item: NotificationCenterItem) {
  if (!item.read) emit('mark-read', item.id)
  emit('select', item)
  open.value = false
}

function toneClass(tone?: NotificationCenterItem['tone']) {
  if (tone === 'error') return 'bg-error/10 text-error'
  if (tone === 'warning') return 'bg-warning/10 text-warning'
  if (tone === 'success') return 'bg-success/10 text-success'
  if (tone === 'neutral') return 'bg-muted text-muted'
  return 'bg-primary/10 text-primary'
}
</script>

<template>
  <UPopover
    v-model:open="open"
    :content="{ side, align: 'end', collisionPadding: 12 }"
  >
    <UChip
      :text="unreadCount > 0 ? String(unreadCount) : undefined"
      :show="unreadCount > 0"
      inset
      color="error"
      size="2xl"
      :ui="{ base: 'h-3.5 min-w-3.5 px-1 text-[9px] leading-none font-semibold' }"
    >
      <UButton
        color="neutral"
        variant="ghost"
        :size="size"
        square
        icon="i-lucide-bell"
        :aria-label="title ?? text('消息通知', 'Notifications')"
      />
    </UChip>

    <template #content>
      <div class="flex w-[340px] max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-xl bg-default">
        <div class="flex items-center justify-between border-b border-default px-3.5 py-2.5">
          <div class="flex items-center gap-2">
            <span class="text-xs font-semibold text-highlighted">
              {{ title ?? text('消息通知', 'Inbox') }}
            </span>
            <UBadge
              v-if="unreadCount > 0"
              :label="text(`${unreadCount} 条未读`, `${unreadCount} unread`)"
              color="primary"
              variant="subtle"
              size="xs"
              class="tabular-nums"
            />
          </div>
          <div class="flex items-center gap-1">
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              :disabled="unreadCount === 0"
              :label="text('全部已读', 'Mark all read')"
              @click="emit('mark-all-read')"
            />
            <UButton
              v-if="items.some(item => item.read)"
              size="xs"
              color="neutral"
              variant="ghost"
              square
              icon="i-lucide-archive"
              :aria-label="text('清理已读', 'Clear read')"
              @click="emit('clear-read')"
            />
          </div>
        </div>

        <div
          v-if="tabItems.length > 1"
          class="border-b border-default px-3 py-1.5"
        >
          <UTabs
            v-model="activeTab"
            :items="tabItems"
            :content="false"
            size="xs"
            color="neutral"
            :ui="{
              list: 'bg-muted/60 p-0.5',
              trigger: 'text-xs'
            }"
          />
        </div>

        <ScrollArea :enable-horizontal="false" class="max-h-80">
          <div
            v-if="!filteredItems.length"
            class="px-4 py-8"
          >
            <UEmpty
              icon="i-lucide-inbox"
              size="sm"
              :title="text('暂无通知', 'All caught up')"
              :description="text('当前分类下没有需要处理的消息。', 'No notifications in this category.')"
            />
          </div>

          <ul v-else class="divide-y divide-default/80">
            <li
              v-for="item in filteredItems"
              :key="item.id"
            >
              <button
                type="button"
                class="flex w-full cursor-pointer items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-muted/45"
                @click="handleSelect(item)"
              >
                <span
                  class="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg"
                  :class="toneClass(item.tone)"
                >
                  <UIcon :name="item.icon ?? 'i-lucide-bell'" class="size-3.5" />
                </span>
                <div class="min-w-0 flex-1 space-y-0.5">
                  <div class="flex items-center justify-between gap-2">
                    <span
                      class="truncate text-xs"
                      :class="item.read ? 'font-medium text-muted' : 'font-semibold text-highlighted'"
                    >
                      {{ item.title }}
                    </span>
                    <span
                      v-if="item.time"
                      class="shrink-0 text-[11px] tabular-nums text-dimmed"
                    >
                      {{ item.time }}
                    </span>
                  </div>
                  <p
                    v-if="item.description"
                    class="line-clamp-2 text-[11px] leading-4 text-muted"
                  >
                    {{ item.description }}
                  </p>
                </div>
                <span
                  v-if="!item.read"
                  class="mt-2 size-1.5 shrink-0 rounded-full bg-primary"
                  aria-hidden="true"
                />
              </button>
            </li>
          </ul>
        </ScrollArea>
      </div>
    </template>
  </UPopover>
</template>
