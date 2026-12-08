<script setup lang="ts">
import type { ButtonProps, DropdownMenuItem } from '@nuxt/ui'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { getEmojiFlag } from '#v/utils/emoji'
import { computed } from 'vue'

type UserMenuItems = DropdownMenuItem[] | DropdownMenuItem[][]

export interface LayoutUserInfo {
  nickname?: string | null
  username?: string | null
}

const props = withDefaults(defineProps<{
  collapsed?: boolean
  headerMode?: boolean
  size?: ButtonProps['size']
  user?: LayoutUserInfo | null
  items?: UserMenuItems
  onLogout?: () => void | Promise<void>
}>(), {
  size: 'sm',
  user: undefined,
  items: undefined,
  onLogout: undefined
})

const { text } = useLibraryLocale()

function normalizeItems(items?: UserMenuItems): DropdownMenuItem[][] {
  if (!items?.length) {
    return []
  }

  return Array.isArray(items[0])
    ? items as DropdownMenuItem[][]
    : [items as DropdownMenuItem[]]
}

const displayName = computed(() =>
  props.user?.nickname || props.user?.username || text('账户', 'Account')
)

const items = computed<DropdownMenuItem[][]>(() => {
  const groups: DropdownMenuItem[][] = [
    [
      {
        type: 'label',
        label: displayName.value,
        icon: 'i-lucide-user-circle'
      }
    ],
    ...normalizeItems(props.items)
  ]
  if (props.onLogout) {
    groups.push([
      {
        label: text('退出登录', 'Sign out'),
        icon: 'i-lucide-log-out',
        onSelect: () => props.onLogout?.()
      }
    ])
  }
  return groups
})
</script>

<template>
  <UDropdownMenu
    :items="items"
    size="sm"
    :content="{ align: 'center', collisionPadding: 12 }"
    :ui="{ content: 'w-(--reka-dropdown-menu-trigger-width) min-w-44' }"
  >
    <UButton
      :label="collapsed ? undefined : displayName"
      :aria-label="collapsed ? displayName : undefined"
      leading-icon="i-lucide-user-circle"
      :size="props.size"
      :trailing-icon="(collapsed || headerMode) ? undefined : 'i-lucide-chevrons-up-down'"
      color="neutral"
      variant="ghost"
      square
      class="data-[state=open]:bg-elevated w-full overflow-hidden"
      :ui="{
        leadingIcon: 'size-4',
        trailingIcon: 'text-dimmed ms-auto size-4'
      }"
    />

    <template #locale-leading="{ item }: { item: DropdownMenuItem }">
      <span>
        {{ getEmojiFlag(item.locale as string) }}
      </span>
    </template>
    <template #chip-leading="{ item }: { item: DropdownMenuItem }">
      <span
        :style="{
          '--chip-light': item.chip === 'black' ? 'black' : `var(--color-${item.chip}-500)`,
          '--chip-dark': item.chip === 'black' ? 'white' : `var(--color-${item.chip}-400)`
        }"
        class="ms-0.5 size-2 rounded-full bg-(--chip-light) dark:bg-(--chip-dark)"
      />
    </template>
  </UDropdownMenu>
</template>
