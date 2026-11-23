<script setup lang="ts">
import { computed } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import type { FlowToolbarProps } from '../../types/toolbar'
import { FLOW_COLORS } from '../../constants/flow'
import type { FlowColorMode } from '../../composables/useFlowStyles'
import FlowToolbarItemWrapper from '../FlowToolbarItemWrapper.vue'
import CircleColor from '#v/components/button/CircleColor.vue'

defineProps<FlowToolbarProps>()
const { text } = useLibraryLocale()
const colorModeTabItems = computed(() => [
  { label: text('统一', 'Unified'), value: 'unified' },
  { label: text('自定义', 'Custom'), value: 'custom' }
])
</script>

<template>
  <div class="flex flex-col gap-4">
    <!-- 模式切换 -->
    <FlowToolbarItemWrapper :label="text('颜色模式', 'Color mode')">
      <UTabs
        :model-value="colorMode"
        :items="colorModeTabItems"
        :content="false"
        size="xs"
        @update:model-value="newColorMode => onColorModeChange?.(newColorMode as FlowColorMode)"
      />
    </FlowToolbarItemWrapper>

    <!-- 统一颜色选择 -->
    <div :class="{ 'opacity-40 pointer-events-none': !isUnifiedMode }">
      <FlowToolbarItemWrapper :label="text('统一颜色', 'Unified color')">
        <div class="grid grid-cols-9 gap-2">
          <CircleColor
            v-for="opt in FLOW_COLORS"
            :key="opt.color"
            :chip="opt.chip"
            color-role="border"
            :selected="unifiedColor === opt.color"
            :title="opt.chip || 'default'"
            @click="onUnifiedColorChange?.(opt.color)"
          />
        </div>
      </FlowToolbarItemWrapper>
    </div>
  </div>
</template>
