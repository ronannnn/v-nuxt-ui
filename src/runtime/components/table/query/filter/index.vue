<script setup lang="ts" generic="T">
import { useTableAppearance } from '#v/composables/table/useTableAppearance'
import type { ComponentPublicInstance } from 'vue'
import type { WhereQueryProps } from '#v/types'
import { ref, nextTick } from 'vue'
import { useTableWhereQuery } from '#v/composables/table/useTableWhereQuery'
import { useToast } from '@nuxt/ui/composables'
import UFieldGroup from '@nuxt/ui/components/FieldGroup.vue'
import UDropdownMenu from '@nuxt/ui/components/DropdownMenu.vue'
import Dnd from '#v/components/Dnd.client.vue'
import ScrollArea from '#v/components/ScrollArea.vue'
import TableQueryWhereSimpleItem from '#v/components/table/query/filter/simple/item/index.vue'
import TableQueryWhereNewer from '#v/components/table/query/filter/Newer.vue'
import ButtonConfirm from '#v/components/button/Confirm.vue'

const props = defineProps<WhereQueryProps<T>>()

defineSlots<{
  'extra'?: () => any
  'inner-top'?: () => any
  'inner-bottom'?: () => any
  'inner-left'?: () => any
  'inner-right'?: () => any
}>()

const {
  empty,
  isDateRangeQueryItem,
  isValidWhereField,
  moreActions,
  onClearValues,
  onDndEnd,
  onMoveItemSection,
  onNewField: createWhereQueryField,
  onRemoveFilter,
  onUpdateWhereQueryItem,
  sections,
  unselectedWhereFields
} = useTableWhereQuery(props)

const itemRefMap = ref<Map<string, { focus: () => void }>>(new Map())

function setItemRef(field: string, el: Element | ComponentPublicInstance | null) {
  if (el && 'focus' in el && typeof el.focus === 'function') {
    itemRefMap.value.set(field, el as { focus: () => void })
  } else {
    itemRefMap.value.delete(field)
  }
}

const onNewField = (field: string) => {
  if (!createWhereQueryField(field)) {
    useToast().add({
      title: '无法添加查询条件',
      description: `无法找到字段 ${field} 的选项，或该选项缺少类型信息`,
      color: 'warning'
    })
    return
  }
  nextTick(() => {
    const item = itemRefMap.value.get(field)
    if (item) {
      item.focus()
    }
  })
}

// 从列头筛选触发的聚焦
const focusField = (field: string): boolean => {
  if (!isValidWhereField(field)) {
    return false
  }
  const item = itemRefMap.value.get(field)
  if (item) {
    item.focus()
    return true
  }
  return false
}

const conditionListClass = 'grid grid-cols-24 gap-2.5'

defineExpose({ focusField })
const tableAppearance = useTableAppearance()
</script>

<template>
  <div
    class="flex min-h-0 max-h-full flex-col overflow-hidden"
  >
    <ScrollArea
      v-if="!empty || $slots['inner-top'] || $slots['inner-bottom'] || $slots['inner-left'] || $slots['inner-right']"
      class="grid min-h-0 flex-1"
      :enable-horizontal="false"
      viewport-class="!min-h-0"
    >
      <div class="px-4 py-2 space-y-3">
        <div v-if="$slots['inner-top']">
          <slot name="inner-top" />
        </div>
        <div class="flex gap-4 max-sm:flex-col">
          <div v-if="$slots['inner-left']" class="shrink-0">
            <slot name="inner-left" />
          </div>
          <div class="@container min-w-0 flex-1 space-y-3">
            <template
              v-for="section in sections"
              :key="section.key"
            >
              <div v-if="section.dndItems.length > 0">
                <div class="font-bold text-xs text-dimmed mb-1.5">
                  {{ section.label }}
                </div>
                <Dnd
                  v-model="section.dndItems"
                  group="where-query"
                  handle=".where-query-handle"
                  :on-end="onDndEnd"
                  :class="conditionListClass"
                >
                  <div
                    v-for="item in section.dndItems"
                    :key="item.field"
                    :class="columnsPerRow ? 'query-fixed-columns col-span-24' : isDateRangeQueryItem(item) ? 'col-span-24 @2xl:col-span-12 @4xl:col-span-12 @6xl:col-span-8 @7xl:col-span-8' : 'col-span-24 @2xl:col-span-12 @4xl:col-span-8 @6xl:col-span-6 @7xl:col-span-4'"
                    :style="columnsPerRow ? { '--query-span': String(24 / columnsPerRow) } : undefined"
                    :data-range="isDateRangeQueryItem(item)"
                  >
                    <TableQueryWhereSimpleItem
                      :ref="(el) => setItemRef(item.field as string, el)"
                      :where-query-item="item"
                      :options="whereOptions"
                      :fetching="fetching"
                      :trigger-fetching="() => triggerFetching(true)"
                      handle-class-name="where-query-handle"
                      :section="section.key"
                      @remove="onRemoveFilter"
                      @move-section="onMoveItemSection"
                      @update:where-query-item="newWhereQueryItem => onUpdateWhereQueryItem(item.field as string, newWhereQueryItem)"
                    />
                  </div>
                </Dnd>
              </div>
            </template>
          </div>
          <div v-if="$slots['inner-right']" class="shrink-0">
            <slot name="inner-right" />
          </div>
        </div>
        <div v-if="$slots['inner-bottom']">
          <slot name="inner-bottom" />
        </div>
      </div>
    </ScrollArea>
    <!-- action bar -->
    <div class="shrink-0 flex flex-wrap items-center gap-2.5 border-t border-default px-4 py-2">
      <div class="flex-1 hidden min-w-0 sm:flex">
        <slot name="extra" />
      </div>
      <div class="flex min-w-0 flex-wrap items-center gap-2.5">
        <UButton
          v-if="!hideQueryButton"
          label="查询"
          color="neutral"
          variant="subtle"
          :size="tableAppearance.size"
          :loading="fetching"
          icon="i-lucide-search"
          @click="triggerFetching(true)"
        />
        <ButtonConfirm
          :button="{
            label: '清空',
            color: 'neutral',
            variant: 'outline',
            size: 'sm',
            icon: 'i-lucide-timer-reset'
          }"
          :confirm-button="{
            label: '确认',
            color: 'error',
            variant: 'outline',
            size: 'sm',
            icon: 'i-lucide-timer-reset'
          }"
          :complete-button="{
            label: '已清空',
            color: 'success',
            variant: 'outline',
            size: 'sm',
            icon: 'i-lucide-check'
          }"
          @confirm="onClearValues"
        >
          清空
        </ButtonConfirm>
        <TableQueryWhereNewer
          v-if="unselectedWhereFields.length > 0"
          :options="whereOptions"
          :unselected-fields="unselectedWhereFields"
          :biz-columns="bizColumns ?? []"
          :size="tableAppearance.size"
          @new="onNewField"
        />
      </div>
      <div class="flex min-w-0 flex-1 justify-end items-center">
        <UFieldGroup :size="tableAppearance.size">
          <UButton
            v-if="onUpdateWhereQueryOpen"
            color="neutral"
            variant="outline"
            icon="i-lucide-x"
            aria-label="关闭筛选条件"
            @click="onUpdateWhereQueryOpen(false)"
          >
            关闭
          </UButton>
          <UDropdownMenu :items="moreActions" :size="tableAppearance.size">
            <UButton
              color="neutral"
              variant="outline"
              icon="i-lucide-ellipsis"
              aria-label="更多筛选操作"
              :disabled="fetching"
            />
          </UDropdownMenu>
        </UFieldGroup>
      </div>
    </div>
  </div>
</template>

<style scoped>
@container (min-width: 28rem) {
  .query-fixed-columns { grid-column: span var(--query-span) / span var(--query-span); }
  .query-fixed-columns[data-range="true"] { grid-column: span 24 / span 24; }
}
</style>
