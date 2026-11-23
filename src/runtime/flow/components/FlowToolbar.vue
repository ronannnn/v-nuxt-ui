<script setup lang="ts">
import { computed, ref } from 'vue'
import type { TabsItem } from '@nuxt/ui'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import type { FlowToolbarProps } from '../types/toolbar'
import ColorSettings from './internal/ColorSettings.vue'
import NodeSettings from './internal/NodeSettings.vue'
import EdgeSettings from './internal/EdgeSettings.vue'

const settingsOpen = ref(false)
const { text } = useLibraryLocale()

const props = defineProps<FlowToolbarProps>()

const tabItems = computed<TabsItem[]>(() => [
  { label: text('颜色设置', 'Color settings'), value: 'color', slot: 'color' },
  { label: text('节点设置', 'Node settings'), value: 'node', slot: 'node' },
  { label: text('连接线设置', 'Edge settings'), value: 'edge', slot: 'edge' }
])
</script>

<template>
  <div class="bg-default rounded-md p-1.5 flex gap-1.5 shadow-sm">
    <!-- 添加节点 -->
    <UButton
      :label="text('节点', 'Node')"
      icon="i-lucide-circle-plus"
      size="sm"
      variant="subtle"
      :disabled="loading || editable === false"
      :loading="loading"
      @click="onAddNode?.()"
    />

    <!-- 样式设置 -->
    <UButton
      icon="i-lucide-settings"
      :aria-label="text('样式设置', 'Style settings')"
      size="sm"
      variant="subtle"
      @click="settingsOpen = true"
    />

    <USlideover
      v-model:open="settingsOpen"
      :title="text('样式设置', 'Style settings')"
      side="right"
      inset
      :overlay="false"
      :ui="{
        content: 'w-fit'
      }"
    >
      <template #body>
        <UTabs
          :items="tabItems"
          size="xs"
          color="neutral"
          default-value="node"
          :unmount-on-hide="false"
          :ui="{
            content: 'pt-3'
          }"
        >
          <template #color>
            <ColorSettings v-bind="props" />
          </template>

          <template #node>
            <NodeSettings v-bind="props" />
          </template>

          <template #edge>
            <EdgeSettings v-bind="props" />
          </template>
        </UTabs>
      </template>
    </USlideover>
  </div>
</template>
