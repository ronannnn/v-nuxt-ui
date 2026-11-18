<script setup lang="ts">
import type { FlowToolbarProps } from '../../types/toolbar'
import { FLOW_COLORS } from '../../constants/flow'
import type { FlowColorMode } from '../../composables/useFlowStyles'
import FlowToolbarItemWrapper from '../FlowToolbarItemWrapper.vue'
import CircleColor from '#v/components/button/CircleColor.vue'

defineProps<FlowToolbarProps>()
const colorModeTabItems = [{ label: '统一', value: 'unified' }, { label: '自定义', value: 'custom' }]
</script>

<template>
  <div class="flex flex-col gap-4">
    <!-- 模式切换 -->
    <FlowToolbarItemWrapper label="颜色模式">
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
      <FlowToolbarItemWrapper label="统一颜色">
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
