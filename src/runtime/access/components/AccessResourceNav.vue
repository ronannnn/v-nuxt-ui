<script setup lang="ts">
import type { AccessContentNavItem } from '../catalogHelpers'

defineProps<{
  items: AccessContentNavItem[]
}>()

defineSlots<{
  trailing?: (props: { item: AccessContentNavItem }) => any
}>()
</script>

<template>
  <nav class="isolate -mx-2.5 -mt-1.5 space-y-1">
    <div
      v-for="group in items"
      :key="group.path || group.title"
      class="flex flex-col"
      :class="group.children?.length ? 'mb-1.5' : ''"
    >
      <div class="flex w-full items-center gap-1.5 px-2.5 py-1.5 text-sm font-semibold text-highlighted">
        <UIcon
          v-if="group.icon"
          :name="group.icon"
          class="size-4 shrink-0 text-dimmed"
        />
        <span class="truncate">{{ group.title }}</span>
      </div>

      <ul
        v-if="group.children?.length"
        class="ms-5 border-s border-default"
      >
        <li
          v-for="child in group.children"
          :key="`${group.path}:${child.title}`"
          class="-ms-px ps-1.5"
        >
          <button
            type="button"
            class="group relative flex w-full cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors after:absolute after:-start-1.5 after:inset-y-0.5 after:block after:w-px after:rounded-full after:transition-colors focus:outline-none"
            :class="child.active ? 'font-medium text-primary after:bg-primary' : 'text-muted hover:bg-elevated/50 hover:text-highlighted'"
            @click="child.onClick?.()"
          >
            <UIcon
              v-if="child.icon"
              :name="child.icon"
              class="size-4 shrink-0"
              :class="child.active ? 'text-primary' : 'text-dimmed'"
            />
            <span class="truncate">{{ child.title }}</span>
            <span
              v-if="$slots.trailing"
              class="ms-auto inline-flex shrink-0 items-center gap-1.5"
            >
              <slot
                name="trailing"
                :item="child"
              />
            </span>
          </button>
        </li>
      </ul>
    </div>
  </nav>
</template>
