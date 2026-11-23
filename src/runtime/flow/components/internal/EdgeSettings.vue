<script setup lang="ts">
import { computed } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import type { FlowToolbarProps } from '../../types/toolbar'
import { FLOW_COLORS, FLOW_WIDTH_ITEMS, FLOW_STROKE_TYPE_ITEMS, FLOW_PATH_TYPE_ITEMS, FLOW_ARROW_TYPE_ITEMS, FLOW_PATH_PREVIEW, FLOW_ARROW_PREVIEW_START, FLOW_ARROW_PREVIEW_END } from '../../constants/flow'
import type { FlowEdgeStrokeType, FlowEdgePathType, FlowArrowType } from '../../constants/flow'
import FlowToolbarItemWrapper from '../FlowToolbarItemWrapper.vue'
import CircleColor from '#v/components/button/CircleColor.vue'

defineProps<FlowToolbarProps>()
const { text } = useLibraryLocale()

const itemSize = 'sm'
const arrowTypeLabels: Record<FlowArrowType, [string, string]> = {
  'none': ['无', 'None'],
  'arrow': ['三角实心', 'Solid arrow'],
  'diamond': ['菱形实心', 'Solid diamond'],
  'diamond-open': ['菱形空心', 'Open diamond'],
  'circle': ['圆形实心', 'Solid circle'],
  'circle-open': ['圆形空心', 'Open circle']
}
const strokeTypeLabels: Record<FlowEdgeStrokeType, [string, string]> = {
  solid: ['实线', 'Solid'],
  dashed: ['虚线', 'Dashed'],
  dotted: ['点线', 'Dotted'],
  dashdot: ['点划线', 'Dash-dot']
}
const pathTypeLabels: Record<FlowEdgePathType, [string, string]> = {
  smoothstep: ['平滑', 'Smooth step'],
  bezier: ['曲线', 'Bezier'],
  step: ['直角', 'Step'],
  straight: ['直线', 'Straight']
}

const arrowItems = computed(() => FLOW_ARROW_TYPE_ITEMS.map(item => ({
  ...item,
  label: text(...arrowTypeLabels[item.value])
})))
const strokeItems = computed(() => FLOW_STROKE_TYPE_ITEMS.map(item => ({
  ...item,
  label: text(...strokeTypeLabels[item.value])
})))
const pathItems = computed(() => FLOW_PATH_TYPE_ITEMS.map(item => ({
  ...item,
  label: text(...pathTypeLabels[item.value])
})))

function getStrokeDasharray(value: FlowEdgeStrokeType) {
  return FLOW_STROKE_TYPE_ITEMS.find(i => i.value === value)?.dasharray || 'none'
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <!-- 起点箭头 -->
    <FlowToolbarItemWrapper :label="text('起点箭头', 'Start marker')">
      <USelect
        :model-value="edgeMarkerStart"
        :items="arrowItems"
        :size="itemSize"
        trailing-icon=""
        @update:model-value="(v: FlowArrowType) => onEdgeMarkerStartChange?.(v)"
      >
        <template #leading="{ modelValue }">
          <svg
            v-if="modelValue"
            width="20"
            height="10"
            class="shrink-0"
          >
            <component
              :is="el.tag"
              v-for="(el, idx) in FLOW_ARROW_PREVIEW_START[modelValue as FlowArrowType]"
              :key="idx"
              v-bind="el.attrs"
            />
          </svg>
        </template>
        <template #item-leading="{ item }">
          <svg width="20" height="10" class="shrink-0">
            <component
              :is="el.tag"
              v-for="(el, idx) in FLOW_ARROW_PREVIEW_START[(item as any).value as FlowArrowType]"
              :key="idx"
              v-bind="el.attrs"
            />
          </svg>
        </template>
      </USelect>
    </FlowToolbarItemWrapper>

    <!-- 终点箭头 -->
    <FlowToolbarItemWrapper :label="text('终点箭头', 'End marker')">
      <USelect
        :model-value="edgeMarkerEnd"
        :items="arrowItems"
        :size="itemSize"
        trailing-icon=""
        @update:model-value="(v: FlowArrowType) => onEdgeMarkerEndChange?.(v)"
      >
        <template #leading="{ modelValue }">
          <svg
            v-if="modelValue"
            width="20"
            height="10"
            class="shrink-0"
          >
            <component
              :is="el.tag"
              v-for="(el, idx) in FLOW_ARROW_PREVIEW_END[modelValue as FlowArrowType]"
              :key="idx"
              v-bind="el.attrs"
            />
          </svg>
        </template>
        <template #item-leading="{ item }">
          <svg width="20" height="10" class="shrink-0">
            <component
              :is="el.tag"
              v-for="(el, idx) in FLOW_ARROW_PREVIEW_END[(item as any).value as FlowArrowType]"
              :key="idx"
              v-bind="el.attrs"
            />
          </svg>
        </template>
      </USelect>
    </FlowToolbarItemWrapper>

    <USeparator class="py-2" />

    <!-- 粗细 -->
    <FlowToolbarItemWrapper :label="text('粗细', 'Stroke width')">
      <USelect
        :model-value="edgeStrokeWidth"
        :items="FLOW_WIDTH_ITEMS"
        :size="itemSize"
        trailing-icon=""
        @update:model-value="(v: number) => onEdgeStrokeWidthChange?.(v)"
      >
        <template #leading="{ modelValue }">
          <div
            class="w-4 bg-current rounded-full"
            :style="{
              height: `${modelValue}px`
            }"
          />
        </template>
        <template #item-leading="{ item }">
          <div
            class="w-4 bg-current rounded-full"
            :style="{
              height: `${item.value}px`
            }"
          />
        </template>
      </USelect>
    </FlowToolbarItemWrapper>

    <!-- 线型 -->
    <FlowToolbarItemWrapper :label="text('线型', 'Stroke style')">
      <USelect
        :model-value="edgeStrokeType"
        :items="strokeItems"
        :size="itemSize"
        trailing-icon=""
        @update:model-value="(v: FlowEdgeStrokeType) => onEdgeStrokeTypeChange?.(v)"
      >
        <template #leading="{ modelValue }">
          <svg
            v-if="modelValue"
            width="20"
            height="10"
            class="shrink-0"
          >
            <line
              x1="0"
              y1="5"
              x2="20"
              y2="5"
              stroke="currentColor"
              stroke-width="2"
              :stroke-dasharray="getStrokeDasharray(modelValue as FlowEdgeStrokeType)"
            />
          </svg>
        </template>
        <template #item-leading="{ item }">
          <svg width="20" height="10" class="shrink-0">
            <line
              x1="0"
              y1="5"
              x2="20"
              y2="5"
              stroke="currentColor"
              stroke-width="2"
              :stroke-dasharray="(item as any).dasharray || 'none'"
            />
          </svg>
        </template>
      </USelect>
    </FlowToolbarItemWrapper>

    <!-- 路径 -->
    <FlowToolbarItemWrapper :label="text('路径', 'Path type')">
      <USelect
        :model-value="edgePathType"
        :items="pathItems"
        :size="itemSize"
        trailing-icon=""
        @update:model-value="(v: FlowEdgePathType) => onEdgePathTypeChange?.(v)"
      >
        <template #leading="{ modelValue }">
          <svg
            v-if="modelValue"
            width="20"
            height="14"
            class="shrink-0"
          >
            <template v-if="FLOW_PATH_PREVIEW[modelValue as FlowEdgePathType]?.shape === 'path'">
              <path
                :d="FLOW_PATH_PREVIEW[modelValue as FlowEdgePathType].d"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              />
            </template>
            <template v-else>
              <line
                v-bind="{ x1: FLOW_PATH_PREVIEW[modelValue as FlowEdgePathType].x1, y1: FLOW_PATH_PREVIEW[modelValue as FlowEdgePathType].y1, x2: FLOW_PATH_PREVIEW[modelValue as FlowEdgePathType].x2, y2: FLOW_PATH_PREVIEW[modelValue as FlowEdgePathType].y2 }"
                stroke="currentColor"
                stroke-width="2"
              />
            </template>
          </svg>
        </template>
        <template #item-leading="{ item }">
          <svg width="20" height="14" class="shrink-0">
            <template v-if="FLOW_PATH_PREVIEW[(item as any).value as FlowEdgePathType]?.shape === 'path'">
              <path
                :d="FLOW_PATH_PREVIEW[(item as any).value as FlowEdgePathType].d"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              />
            </template>
            <template v-else>
              <line
                v-bind="{ x1: FLOW_PATH_PREVIEW[(item as any).value as FlowEdgePathType].x1, y1: FLOW_PATH_PREVIEW[(item as any).value as FlowEdgePathType].y1, x2: FLOW_PATH_PREVIEW[(item as any).value as FlowEdgePathType].x2, y2: FLOW_PATH_PREVIEW[(item as any).value as FlowEdgePathType].y2 }"
                stroke="currentColor"
                stroke-width="2"
              />
            </template>
          </svg>
        </template>
      </USelect>
    </FlowToolbarItemWrapper>

    <!-- 动画 -->
    <FlowToolbarItemWrapper :label="text('流动动画', 'Animated')">
      <div class="flex items-center h-7">
        <USwitch
          :model-value="edgeAnimated"
          size="lg"
          @update:model-value="onToggleEdgeAnimated?.()"
        />
      </div>
    </FlowToolbarItemWrapper>

    <!-- 颜色透明度 -->
    <FlowToolbarItemWrapper :label="text('颜色透明度', 'Opacity')">
      <USlider
        :model-value="edgeColorOpacity ?? 100"
        :min="0"
        :max="100"
        :step="5"
        size="sm"
        class="flex-1"
        @update:model-value="v => onEdgeColorOpacityChange?.(v ?? 100)"
      />
    </FlowToolbarItemWrapper>

    <!-- 连接线颜色 -->
    <div :class="{ 'opacity-40 pointer-events-none': isUnifiedMode }">
      <FlowToolbarItemWrapper :label="text('连接线颜色', 'Edge color')">
        <div class="grid grid-cols-9 gap-2">
          <CircleColor
            v-for="opt in FLOW_COLORS"
            :key="opt.color"
            :chip="opt.chip"
            color-role="border"
            :selected="edgeColor === opt.color"
            :title="opt.chip || 'default'"
            @click="onEdgeColorChange?.(opt.color)"
          />
        </div>
      </FlowToolbarItemWrapper>
    </div>

    <USeparator class="py-2" />

    <!-- 标签颜色 -->
    <div :class="{ 'opacity-40 pointer-events-none': isUnifiedMode }">
      <FlowToolbarItemWrapper :label="text('标签颜色', 'Label color')">
        <div class="grid grid-cols-9 gap-2">
          <CircleColor
            v-for="opt in FLOW_COLORS"
            :key="opt.color"
            :chip="opt.chip"
            color-role="font"
            :selected="edgeLabelColor === opt.color"
            :title="opt.chip || 'default'"
            @click="onEdgeLabelColorChange?.(opt.color)"
          />
        </div>
      </FlowToolbarItemWrapper>
    </div>
  </div>
</template>
