<script setup lang="ts">
import type { FlowToolbarProps } from '../../types/toolbar'
import { FLOW_COLORS, FLOW_WIDTH_ITEMS, FLOW_STROKE_TYPE_ITEMS, FLOW_PATH_TYPE_ITEMS, FLOW_ARROW_TYPE_ITEMS, FLOW_PATH_PREVIEW, FLOW_ARROW_PREVIEW_START, FLOW_ARROW_PREVIEW_END } from '../../constants/flow'
import type { FlowEdgeStrokeType, FlowEdgePathType, FlowArrowType } from '../../constants/flow'
import FlowToolbarItemWrapper from '../FlowToolbarItemWrapper.vue'
import CircleColor from '#v/components/button/CircleColor.vue'

defineProps<FlowToolbarProps>()

const itemSize = 'sm'
function getStrokeDasharray(value: FlowEdgeStrokeType) {
  return FLOW_STROKE_TYPE_ITEMS.find(i => i.value === value)?.dasharray || 'none'
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <!-- 起点箭头 -->
    <FlowToolbarItemWrapper label="起点箭头">
      <USelect
        :model-value="edgeMarkerStart"
        :items="FLOW_ARROW_TYPE_ITEMS"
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
    <FlowToolbarItemWrapper label="终点箭头">
      <USelect
        :model-value="edgeMarkerEnd"
        :items="FLOW_ARROW_TYPE_ITEMS"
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
    <FlowToolbarItemWrapper label="粗细">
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
    <FlowToolbarItemWrapper label="线型">
      <USelect
        :model-value="edgeStrokeType"
        :items="FLOW_STROKE_TYPE_ITEMS"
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
    <FlowToolbarItemWrapper label="路径">
      <USelect
        :model-value="edgePathType"
        :items="FLOW_PATH_TYPE_ITEMS"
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
    <FlowToolbarItemWrapper label="流动动画">
      <div class="flex items-center h-7">
        <USwitch
          :model-value="edgeAnimated"
          size="lg"
          @update:model-value="onToggleEdgeAnimated?.()"
        />
      </div>
    </FlowToolbarItemWrapper>

    <!-- 颜色透明度 -->
    <FlowToolbarItemWrapper label="颜色透明度">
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
      <FlowToolbarItemWrapper label="连接线颜色">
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
      <FlowToolbarItemWrapper label="标签颜色">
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
