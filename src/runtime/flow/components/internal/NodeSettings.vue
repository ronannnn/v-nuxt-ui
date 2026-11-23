<script setup lang="ts">
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import type { FlowToolbarProps } from '../../types/toolbar'
import { FLOW_COLORS, FLOW_WIDTH_ITEMS, FLOW_BORDER_RADIUS_ITEMS, FLOW_FONT_SIZE_ITEMS, FLOW_HANDLE_SIZE_ITEMS } from '../../constants/flow'
import FlowToolbarItemWrapper from '../FlowToolbarItemWrapper.vue'
import CircleColor from '#v/components/button/CircleColor.vue'

defineProps<FlowToolbarProps>()
const { text } = useLibraryLocale()

const itemSize = 'sm'
</script>

<template>
  <div class="flex flex-col gap-4">
    <!-- 显示边框 -->
    <FlowToolbarItemWrapper :label="text('显示边框', 'Show border')">
      <div class="flex items-center h-7">
        <USwitch
          :model-value="nodeShowBorder"
          size="lg"
          @update:model-value="onToggleNodeShowBorder?.()"
        />
      </div>
    </FlowToolbarItemWrapper>

    <!-- 边框粗细 -->
    <FlowToolbarItemWrapper :label="text('边框粗细', 'Border width')">
      <USelect
        :model-value="nodeBorderWidth"
        :items="FLOW_WIDTH_ITEMS"
        :size="itemSize"
        trailing-icon=""
        :disabled="!nodeShowBorder"
        @update:model-value="(v: number) => onNodeBorderWidthChange?.(v)"
      >
        <template #item-leading="{ item }">
          <div
            class="w-4 bg-current rounded-full"
            :style="{
              height: `${item.value}px`
            }"
          />
        </template>
        <template #leading="{ modelValue }">
          <div
            class="w-4 bg-current rounded-full"
            :style="{
              height: `${modelValue}px`
            }"
          />
        </template>
      </USelect>
    </FlowToolbarItemWrapper>

    <!-- 边框颜色 -->
    <div :class="{ 'opacity-40 pointer-events-none': isUnifiedMode }">
      <FlowToolbarItemWrapper :label="text('边框颜色', 'Border color')">
        <div class="grid grid-cols-9 gap-2">
          <CircleColor
            v-for="opt in FLOW_COLORS"
            :key="opt.color"
            :chip="opt.chip"
            color-role="border"
            :selected="nodeBorderColor === opt.color"
            :title="opt.chip || 'default'"
            @click="onNodeBorderColorChange?.(opt.color)"
          />
        </div>
      </FlowToolbarItemWrapper>
    </div>

    <USeparator class="py-2" />

    <!-- 背景色 -->
    <div :class="{ 'opacity-40 pointer-events-none': isUnifiedMode }">
      <FlowToolbarItemWrapper :label="text('背景色', 'Background color')">
        <div class="grid grid-cols-9 gap-2">
          <CircleColor
            v-for="opt in FLOW_COLORS"
            :key="opt.color"
            :chip="opt.chip"
            color-role="bg"
            :selected="nodeBgColor === opt.color"
            :title="opt.chip || 'default'"
            @click="onNodeBgColorChange?.(opt.color)"
          />
        </div>
      </FlowToolbarItemWrapper>
    </div>

    <USeparator class="py-2" />

    <!-- 字号 -->
    <FlowToolbarItemWrapper :label="text('字号', 'Font size')">
      <USelect
        :model-value="nodeFontSize"
        :items="FLOW_FONT_SIZE_ITEMS"
        :size="itemSize"
        trailing-icon=""
        @update:model-value="(v: number) => onNodeFontSizeChange?.(v)"
      >
        <template #item-leading="{ item }">
          <span :class="(item as any).twClass">A</span>
        </template>
      </USelect>
    </FlowToolbarItemWrapper>

    <!-- 字体颜色 -->
    <div :class="{ 'opacity-40 pointer-events-none': isUnifiedMode }">
      <FlowToolbarItemWrapper :label="text('字体颜色', 'Font color')">
        <div class="grid grid-cols-9 gap-2">
          <CircleColor
            v-for="opt in FLOW_COLORS"
            :key="opt.color"
            :chip="opt.chip"
            color-role="font"
            :selected="nodeFontColor === opt.color"
            :title="opt.chip || 'default'"
            @click="onNodeFontColorChange?.(opt.color)"
          />
        </div>
      </FlowToolbarItemWrapper>
    </div>

    <USeparator class="py-2" />

    <!-- 连接点大小 -->
    <FlowToolbarItemWrapper :label="text('连接点大小', 'Handle size')">
      <USelect
        :model-value="nodeHandleSize"
        :items="FLOW_HANDLE_SIZE_ITEMS"
        :size="itemSize"
        trailing-icon=""
        class="min-h-7"
        @update:model-value="(v: number) => onNodeHandleSizeChange?.(v)"
      >
        <template #default="{ modelValue }">
          <div
            v-if="modelValue"
            class="rounded-full bg-current"
            :style="{ width: `${modelValue}px`, height: `${modelValue}px` }"
          />
        </template>
        <template #item-leading="{ item }">
          <div
            class="rounded-full bg-current"
            :style="{ width: `${(item as any).value}px`, height: `${(item as any).value}px` }"
          />
        </template>
      </USelect>
    </FlowToolbarItemWrapper>

    <!-- 连接点颜色 -->
    <div :class="{ 'opacity-40 pointer-events-none': isUnifiedMode }">
      <FlowToolbarItemWrapper :label="text('连接点颜色', 'Handle color')">
        <div class="grid grid-cols-9 gap-2">
          <CircleColor
            v-for="opt in FLOW_COLORS"
            :key="opt.color"
            :chip="opt.chip"
            color-role="border"
            :selected="nodeHandleColor === opt.color"
            :title="opt.chip || 'default'"
            @click="onNodeHandleColorChange?.(opt.color)"
          />
        </div>
      </FlowToolbarItemWrapper>
    </div>

    <USeparator class="py-2" />

    <!-- 圆角 -->
    <FlowToolbarItemWrapper :label="text('圆角', 'Border radius')">
      <USelect
        :model-value="nodeBorderRadius"
        :items="FLOW_BORDER_RADIUS_ITEMS"
        :size="itemSize"
        trailing-icon=""
        @update:model-value="(v: number) => onNodeBorderRadiusChange?.(v)"
      >
        <template #leading="{ modelValue }">
          <div
            v-if="modelValue != null"
            class="w-4 h-3 border-[1.5px] border-current"
            :style="{ borderRadius: `${modelValue}px` }"
          />
        </template>
        <template #item-leading="{ item }">
          <div
            class="w-4 h-3 border-[1.5px] border-current"
            :style="{ borderRadius: `${(item as any).value}px` }"
          />
        </template>
      </USelect>
    </FlowToolbarItemWrapper>
  </div>
</template>
