<script setup lang="ts">
import { ref } from 'vue'
import type { TabsItem } from '@nuxt/ui'

import type { FlowToolbarProps } from '../types/toolbar'
import ColorSettings from './internal/ColorSettings.vue'
import NodeSettings from './internal/NodeSettings.vue'
import EdgeSettings from './internal/EdgeSettings.vue'

const settingsOpen = ref(false)

const props = defineProps<FlowToolbarProps>()

const tabItems: TabsItem[] = [
  { label: '颜色设置', value: 'color', slot: 'color' },
  { label: '节点设置', value: 'node', slot: 'node' },
  { label: '连接线设置', value: 'edge', slot: 'edge' }
]
</script>

<template>
  <div class="bg-default rounded-md p-1.5 flex gap-1.5 shadow-sm">
    <!-- 添加节点 -->
    <UButton
      label="节点"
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
      aria-label="样式设置"
      size="sm"
      variant="subtle"
      @click="settingsOpen = true"
    />

    <USlideover
      v-model:open="settingsOpen"
      title="样式设置"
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
