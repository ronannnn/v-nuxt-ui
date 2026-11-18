<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useOverlay } from '@nuxt/ui/composables'
import type { Policy, RowPolicy, PolicySubjectType } from '#v/types'
import { usePolicyApi, useRowPolicyApi } from '#v/composables/api/usePolicyApi'
import { useResourcePermission } from '#v/composables/useResourcePermission'
import PolicySaveModal from './PolicySaveModal.vue'

const props = defineProps<{ subjectType: PolicySubjectType, subjectId: number }>()
const kind = ref<'policy' | 'row'>('policy')
const resource = computed(() => kind.value === 'row' ? 'row_policies' : 'policies')
const access = useResourcePermission(resource)
const entries = ref<Array<Policy | RowPolicy>>([])
const loading = ref(false)
const error = ref('')
let generation = 0
const modal = useOverlay().create(PolicySaveModal)
const api = computed(() => kind.value === 'row' ? useRowPolicyApi() : usePolicyApi())
async function load() {
  const current = ++generation
  entries.value = []
  error.value = ''
  if (!access.can('view') || !props.subjectId) return
  loading.value = true
  try {
    const { data } = await api.value.listAll({ whereQuery: { items: [
      { field: 'subjectType', opr: 'eq', value: props.subjectType },
      { field: 'subjectId', opr: 'eq', value: props.subjectId }
    ] } })
    if (current !== generation) return
    if (data.value.error) error.value = data.value.error.message
    else entries.value = data.value.data.list
  } finally {
    if (current === generation) loading.value = false
  }
}
watch([kind, () => props.subjectId, () => props.subjectType, access.permission], load, { immediate: true })
async function edit(entry?: Policy | RowPolicy) {
  const changed = await modal.open({ kind: kind.value, subjectType: props.subjectType, subjectId: props.subjectId, model: entry }).result
  if (changed) {
    await access.reload()
    await load()
  }
}
async function remove(entry: Policy | RowPolicy) {
  const { data } = await api.value.deleteById(entry.id)
  if (!data.value.error) await load()
}
const columns = [
  { accessorKey: 'name', header: '名称' },
  { accessorKey: 'action', header: '动作' },
  { accessorKey: 'effect', header: '决定' },
  { accessorKey: 'enabled', header: '启用' },
  { id: 'actions', header: '操作' }
]
</script>

<template>
  <section class="mt-4 space-y-3 border-t border-default pt-4">
    <div class="flex items-center justify-between gap-3">
      <div>
        <h3 class="font-medium">
          访问策略
        </h3>
        <p class="text-xs text-muted">
          策略独立保存；菜单展示设置不会授予数据权限。
        </p>
      </div>
      <UButton
        v-if="access.can('create')"
        label="添加策略"
        icon="i-lucide-plus"
        size="sm"
        @click="edit()"
      />
    </div>
    <div class="flex gap-2">
      <UButton label="表与列" :variant="kind === 'policy' ? 'soft' : 'ghost'" @click="kind = 'policy'" />
      <UButton label="行范围" :variant="kind === 'row' ? 'soft' : 'ghost'" @click="kind = 'row'" />
    </div>
    <UAlert v-if="access.error.value || error" color="error" :description="access.error.value?.message || error" />
    <p v-else-if="!access.loading.value && !access.can('view')" class="text-sm text-muted">
      无权查看此类策略。
    </p>
    <UTable
      v-else
      :data="entries"
      :columns="columns"
      :loading="loading || access.loading.value"
    >
      <template #effect-cell="{ row }">
        <UBadge :color="row.original.effect === 'deny' ? 'error' : 'success'">
          {{ row.original.effect === 'deny' ? '拒绝' : '允许' }}
        </UBadge>
      </template>
      <template #enabled-cell="{ row }">
        {{ row.original.enabled ? '是' : '否' }}
      </template>
      <template #actions-cell="{ row }">
        <div class="flex gap-1">
          <UButton
            v-if="access.can('edit')"
            label="编辑"
            size="xs"
            variant="ghost"
            @click="edit(row.original)"
          />
          <UButton
            v-if="access.can('delete')"
            label="删除"
            size="xs"
            variant="ghost"
            color="error"
            @click="remove(row.original)"
          />
        </div>
      </template>
    </UTable>
  </section>
</template>
