<script setup lang="ts">
import { computed } from 'vue'
import type { DropdownMenuItem } from '@nuxt/ui'
import { useRoute } from 'nuxt/app'
import { useSidebarMenus } from '#v/composables/useSidebarMenu'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import type { ShallowBreadcrumbItem } from '#v/utils/menu'

const route = useRoute()
const { breadcrumbs } = useSidebarMenus()
const { text } = useLibraryLocale()

function childDropdownItems(item: ShallowBreadcrumbItem): DropdownMenuItem[] {
  if (!item.children?.length) return []
  return item.children.map(child => ({
    label: child.label,
    icon: child.icon,
    to: child.to,
    type: 'checkbox' as const,
    checked: child.to === route.path
  }))
}

const trail = computed(() => breadcrumbs.value)
</script>

<template>
  <nav
    v-if="trail.length"
    :aria-label="text('面包屑导航', 'Breadcrumb')"
    class="flex min-w-0 items-center gap-1 overflow-hidden text-xs"
  >
    <template
      v-for="(item, index) in trail"
      :key="`${item.label}-${index}`"
    >
      <UIcon
        v-if="index > 0"
        name="i-lucide-chevron-right"
        class="size-3.5 shrink-0 text-dimmed"
      />

      <UDropdownMenu
        v-if="item.children?.length"
        :items="childDropdownItems(item)"
        size="sm"
        :content="{ align: 'start' }"
      >
        <button
          type="button"
          class="inline-flex max-w-44 cursor-pointer items-center gap-1 rounded px-1.5 py-1 text-muted transition-colors hover:bg-muted/60 hover:text-highlighted"
        >
          <UIcon
            v-if="item.icon"
            :name="item.icon"
            class="size-3.5 shrink-0"
          />
          <span class="truncate">{{ item.label }}</span>
          <UIcon
            name="i-lucide-chevron-down"
            class="size-3 shrink-0 text-dimmed"
          />
        </button>
      </UDropdownMenu>

      <NuxtLink
        v-else-if="item.to && index < trail.length - 1"
        :to="item.to"
        class="inline-flex max-w-44 items-center gap-1 rounded px-1.5 py-1 text-muted transition-colors hover:bg-muted/60 hover:text-highlighted"
      >
        <UIcon
          v-if="item.icon"
          :name="item.icon"
          class="size-3.5 shrink-0"
        />
        <span class="truncate">{{ item.label }}</span>
      </NuxtLink>

      <span
        v-else
        class="inline-flex max-w-48 items-center gap-1 px-1.5 py-1 font-medium text-highlighted"
      >
        <UIcon
          v-if="item.icon"
          :name="item.icon"
          class="size-3.5 shrink-0 text-primary"
        />
        <span class="truncate">{{ item.label }}</span>
      </span>
    </template>
  </nav>
</template>
