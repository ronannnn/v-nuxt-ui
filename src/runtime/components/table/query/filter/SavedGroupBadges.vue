<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useTableAppearance } from '#v/composables/table/useTableAppearance'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { querySidebarItemActive, querySidebarItemCardIdle } from '#v/constants/table'
import ScrollArea from '#v/components/common/ScrollArea.vue'

const props = defineProps<{ names: string[], activeName?: string }>()
const emit = defineEmits<{ load: [name: string], remove: [name: string] }>()
const { text } = useLibraryLocale()
const tableAppearance = useTableAppearance()

const search = ref('')
const showSearch = computed(() => props.names.length >= 6)
const filteredNames = computed(() => {
  if (!showSearch.value) return props.names
  const keyword = search.value.trim().toLowerCase()
  if (!keyword) return props.names
  return props.names.filter(name => name.toLowerCase().includes(keyword))
})

watch(showSearch, (visible) => {
  if (!visible) search.value = ''
})
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <div class="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-default px-3">
      <span class="text-[11px] font-medium text-dimmed">
        {{ text(`已保存查询 · ${names.length}`, `Saved queries · ${names.length}`) }}
      </span>
    </div>
    <div v-if="showSearch" class="shrink-0 px-3 pt-3">
      <UInput
        v-model="search"
        :size="tableAppearance.size"
        icon="i-lucide-search"
        :placeholder="text('搜索查询…', 'Search…')"
        :aria-label="text('搜索已保存查询', 'Search saved queries')"
        class="w-full"
        :ui="{ trailing: 'pe-1.5' }"
      >
        <template v-if="search" #trailing>
          <UButton
            size="xs"
            color="neutral"
            variant="ghost"
            icon="i-lucide-x"
            class="size-4 p-0"
            :ui="{ leadingIcon: 'size-3' }"
            :aria-label="text('清空搜索', 'Clear search')"
            @click="search = ''"
          />
        </template>
      </UInput>
    </div>
    <div class="min-h-0 flex-1 overflow-hidden">
      <ScrollArea :enable-horizontal="false">
        <ul
          v-if="filteredNames.length"
          class="space-y-1"
          :class="showSearch ? 'px-3 pt-2 pb-3' : 'p-3'"
        >
          <li v-for="name in filteredNames" :key="name">
            <div
              class="group flex items-center gap-1 rounded-md transition-colors"
              :class="name === activeName ? querySidebarItemActive : querySidebarItemCardIdle"
            >
              <button
                type="button"
                class="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-s-md py-1.5 ps-2.5 text-left text-xs focus-visible:outline-2 focus-visible:outline-primary"
                :title="name"
                :aria-label="`${text('载入已保存查询', 'Load saved query')} ${name}`"
                @click="emit('load', name)"
              >
                <UIcon
                  name="i-lucide-bookmark"
                  class="size-3.5 shrink-0"
                  :class="name === activeName ? 'text-primary' : 'text-dimmed group-hover:text-muted'"
                />
                <span class="truncate">{{ name }}</span>
              </button>
              <button
                type="button"
                class="me-1.5 inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded text-dimmed opacity-0 transition-opacity hover:bg-error/10 hover:text-error group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-error"
                :aria-label="`${text('删除已保存查询', 'Delete saved query')} ${name}`"
                @click="emit('remove', name)"
              >
                <UIcon name="i-lucide-trash-2" class="size-3" />
              </button>
            </div>
          </li>
        </ul>
        <p v-else class="px-3 py-4 text-center text-xs text-muted">
          {{ text('无匹配查询', 'No matching queries') }}
        </p>
      </ScrollArea>
    </div>
  </div>
</template>
