<script setup lang="ts" generic="T">
import { useTemplateRef } from 'vue'
import type { WhereQueryProps } from '#v/types'
import USlideover from '@nuxt/ui/components/Slideover.vue'
import TableQueryWhere from './index.vue'
import { preventQueryTriggerDismiss } from '#v/utils/tableQuery'

const props = defineProps<{
  portalId: string
  queryProps: WhereQueryProps<T>
}>()

const slots = defineSlots<{
  'where-extra'?: () => any
  'where-inner-top'?: () => any
  'where-inner-bottom'?: () => any
  'where-inner-left'?: () => any
  'where-inner-right'?: () => any
}>()

const slotMap = [
  { source: 'where-extra', target: 'extra' },
  { source: 'where-inner-top', target: 'inner-top' },
  { source: 'where-inner-bottom', target: 'inner-bottom' },
  { source: 'where-inner-left', target: 'inner-left' },
  { source: 'where-inner-right', target: 'inner-right' }
] as const

const queryRef = useTemplateRef<{ focusField: (field: string) => boolean }>('query')

async function apply(fromStart: boolean) {
  await props.queryProps.triggerFetching(fromStart)
  props.queryProps.onUpdateWhereQueryOpen?.(false)
}

function onInteractOutside(event: Event) {
  preventQueryTriggerDismiss(event, props.portalId)
}

defineExpose({ focusField: (field: string) => queryRef.value?.focusField(field) ?? false })
</script>

<template>
  <USlideover
    :open="queryProps.whereQueryOpen"
    :overlay="false"
    :content="{ onInteractOutside }"
    side="top"
    inset
    :close="false"
    :portal="`#${portalId}`"
    :ui="{ content: '!absolute z-3 flex h-fit max-h-[calc(100%-2rem)] flex-col overflow-hidden' }"
    @update:open="queryProps.onUpdateWhereQueryOpen"
  >
    <template #content>
      <TableQueryWhere
        :id="`${portalId}-where-query`"
        ref="query"
        aria-label="筛选条件"
        v-bind="queryProps"
        :trigger-fetching="apply"
      >
        <template v-for="slot in slotMap.filter(slot => !!slots[slot.source])" :key="slot.source" #[slot.target]>
          <slot :name="slot.source" />
        </template>
      </TableQueryWhere>
    </template>
  </USlideover>
</template>
