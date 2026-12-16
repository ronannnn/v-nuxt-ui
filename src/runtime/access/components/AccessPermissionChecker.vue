<script setup lang="ts">
import { computed, ref } from 'vue'
import ProScrollArea from '#v/components/common/ScrollArea.vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { accessPolicyDotClass } from '../policyColor'
import {
  type PermissionCheckItem,
  type PermissionCheckLayer,
  type PermissionTraceHop,
  type ProvenanceTargetType,
  buildPermissionCatalog,
  evaluatePermissionTrace
} from '../provenance'
import type {
  AccessContext,
  AccessPolicy,
  AccessPreview,
  AccessSubjectAccessDetail
} from '../engine'

const props = defineProps<{
  targetType: ProvenanceTargetType
  targetId: number
  context: AccessContext
  preview?: AccessPreview
  subjectDetail?: AccessSubjectAccessDetail
  actionLabel: (action: string) => string
  canEditPolicies?: boolean
}>()

const emit = defineEmits<{
  editPolicy: [policy: AccessPolicy]
  inspectInGraph: [itemId: string]
}>()

const selectedPermissionId = defineModel<string | undefined>('selectedPermissionId')

const { text } = useLibraryLocale()

const layerFilter = ref<'all' | PermissionCheckLayer>('all')
const searchTerm = ref('')

const catalog = computed(() =>
  buildPermissionCatalog(props.context, props.actionLabel, text)
)

const catalogById = computed(() =>
  new Map(catalog.value.map(item => [item.id, item]))
)

const layerOptions = computed<{ value: 'all' | PermissionCheckLayer, label: string }[]>(() => [
  { value: 'all', label: text('全部', 'All') },
  { value: 'table', label: text('数据表', 'Table') },
  { value: 'column', label: text('字段', 'Column') },
  { value: 'menu', label: text('菜单', 'Menu') },
  { value: 'component', label: text('组件', 'UI') },
  { value: 'api', label: text('接口', 'API') },
  { value: 'delegation', label: text('委派', 'Delegate') }
])

const filteredSelectItems = computed(() => {
  const q = searchTerm.value.trim().toLowerCase()
  const base = catalog.value.filter(item =>
    (layerFilter.value === 'all' || item.layer === layerFilter.value)
    && (!q || item.searchText.includes(q))
  )
  const slice = base.slice(0, 80)
  const selected = selectedPermissionId.value ? catalogById.value.get(selectedPermissionId.value) : undefined
  if (selected && !slice.some(i => i.id === selected.id)) {
    slice.unshift(selected)
  }
  return slice.map(item => ({
    label: `${item.layerLabel} · ${item.label}`,
    description: item.subtitle,
    value: item.id
  }))
})

const quickPickItems = computed<PermissionCheckItem[]>(() => {
  const picks: PermissionCheckItem[] = []
  const byId = catalogById.value
  const firstTable = props.context.catalogue.tables[0]
  if (firstTable) {
    const viewItem = byId.get(`table:${firstTable.id}:view`)
    const exportItem = byId.get(`table:${firstTable.id}:export`)
    if (viewItem) picks.push(viewItem)
    if (exportItem) picks.push(exportItem)
    const editCol = firstTable.fields.find(f => f.key !== 'id' && f.key !== 'version')
    const colItem = editCol ? byId.get(`column:${editCol.id}:edit`) : undefined
    if (colItem) picks.push(colItem)
  }
  const firstMenu = props.context.catalogue.menus.find(m => m.enabled && m.type === 'menu')
  if (firstMenu) {
    const menuItem = byId.get(`menu:${firstMenu.id}:view`)
    if (menuItem) picks.push(menuItem)
  }
  const firstComp = props.context.catalogue.components[0]
  if (firstComp) {
    const compItem = byId.get(`component:${firstComp.id}:view`)
    if (compItem) picks.push(compItem)
  }
  const firstApi = props.context.catalogue.apis[0]
  if (firstApi) {
    const apiItem = byId.get(`api:${firstApi.id}:invoke`)
    if (apiItem) picks.push(apiItem)
  }
  const firstRole = props.context.roles[0]
  if (firstRole) {
    const delItem = byId.get(`role:${firstRole.id}:assign`)
    if (delItem) picks.push(delItem)
  }
  return picks.slice(0, 8)
})

const selectedItem = computed(() =>
  selectedPermissionId.value ? catalogById.value.get(selectedPermissionId.value) : undefined
)

const traceResult = computed(() => {
  if (!selectedItem.value || !props.targetId) return undefined
  return evaluatePermissionTrace({
    context: props.context,
    targetType: props.targetType,
    targetId: props.targetId,
    actor: props.preview?.actor,
    detail: props.subjectDetail,
    item: selectedItem.value,
    actionLabel: props.actionLabel,
    text
  })
})

function hopIcon(kind: PermissionTraceHop['kind']): string {
  if (kind === 'role') return 'i-lucide-shield'
  if (kind === 'department' || kind === 'ancestor_department') return 'i-lucide-building-2'
  if (kind === 'user') return 'i-lucide-user'
  if (kind === 'policy') return 'i-lucide-file-check-2'
  return 'i-lucide-key-round'
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden bg-default">
    <div class="shrink-0 space-y-2 border-b border-default bg-default px-3 py-2.5">
      <div class="flex flex-wrap items-center gap-1">
        <UButton
          v-for="opt in layerOptions"
          :key="opt.value"
          size="xs"
          :color="layerFilter === opt.value ? 'primary' : 'neutral'"
          :variant="layerFilter === opt.value ? 'soft' : 'ghost'"
          :label="opt.label"
          @click="layerFilter = opt.value"
        />
      </div>

      <div class="flex items-center gap-1.5">
        <USelectMenu
          v-model="selectedPermissionId"
          v-model:search-term="searchTerm"
          :items="filteredSelectItems"
          ignore-filter
          value-key="value"
          size="xs"
          icon="i-lucide-search-check"
          class="min-w-0 flex-1"
          :placeholder="text('选择或搜索任意表 / 字段 / 菜单 / 接口 / 委派权限...', 'Select or search any permission to inspect & trace...')"
        />
        <UButton
          v-if="selectedPermissionId"
          size="xs"
          color="neutral"
          variant="ghost"
          square
          icon="i-lucide-x"
          :title="text('清除选中权限', 'Clear permission')"
          :aria-label="text('清除选中权限', 'Clear permission')"
          @click="selectedPermissionId = undefined"
        />
      </div>
    </div>

    <ProScrollArea
      class="min-h-0 flex-1"
      :enable-horizontal="false"
    >
      <div
        v-if="!traceResult"
        class="space-y-4 p-4"
      >
        <div class="rounded-lg border border-dashed border-default bg-muted/15 px-4 py-6 text-center">
          <UIcon name="i-lucide-search-check" class="mx-auto size-6 text-primary/80" />
          <p class="mt-2 text-xs font-medium text-highlighted">
            {{ text('选择任意权限，一键校验生效结果与溯源路径', 'Select any permission to inspect verdict and provenance chains') }}
          </p>
          <p class="mt-1 text-[11px] text-muted">
            {{ text('支持按角色、部门继承/下发、成员直授与部门共享角色跨层回溯，并标出拒绝覆盖与优先级裁决。', 'Traces direct, inherited, shared-role, and cascading grants along with deny overrides and rule priority.') }}
          </p>
        </div>

        <div
          v-if="quickPickItems.length"
          class="space-y-2"
        >
          <div class="text-[11px] font-medium text-muted">
            {{ text('常用校验项', 'Quick inspect') }}
          </div>
          <div class="flex flex-wrap gap-1.5">
            <UButton
              v-for="item in quickPickItems"
              :key="item.id"
              size="xs"
              color="neutral"
              variant="outline"
              :label="`${item.layerLabel} · ${item.label}`"
              @click="selectedPermissionId = item.id"
            />
          </div>
        </div>
      </div>

      <div
        v-else
        class="space-y-3 p-4"
      >
        <!-- Verdict Banner Card -->
        <div
          class="rounded-lg border px-3.5 py-3"
          :class="
            traceResult.verdict === 'allow'
              ? 'border-success/35 bg-success/[0.04]'
              : traceResult.verdict === 'deny'
                ? 'border-error/35 bg-error/[0.04]'
                : 'border-default bg-muted/20'
          "
        >
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div class="flex min-w-0 items-start gap-2.5">
              <span
                class="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-md"
                :class="
                  traceResult.verdict === 'allow'
                    ? 'bg-success/15 text-success'
                    : traceResult.verdict === 'deny'
                      ? 'bg-error/15 text-error'
                      : 'bg-muted text-muted'
                "
              >
                <UIcon
                  :name="traceResult.verdict === 'allow' ? 'i-lucide-check-circle-2' : traceResult.verdict === 'deny' ? 'i-lucide-ban' : 'i-lucide-circle-slash-2'"
                  class="size-4"
                />
              </span>
              <div class="min-w-0 space-y-0.5">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="text-xs font-semibold text-highlighted">
                    {{ traceResult.item.label }}
                  </span>
                  <UBadge
                    :label="traceResult.item.layerLabel"
                    color="neutral"
                    variant="outline"
                    size="xs"
                  />
                  <UBadge
                    :label="traceResult.verdict === 'allow' ? text('已允许', 'Allowed') : traceResult.verdict === 'deny' ? text('拒绝覆盖', 'Denied') : text('无权限', 'Not granted')"
                    :color="traceResult.verdict === 'allow' ? 'success' : traceResult.verdict === 'deny' ? 'error' : 'neutral'"
                    variant="subtle"
                    size="xs"
                  />
                </div>
                <div class="font-mono text-[11px] text-dimmed">
                  {{ traceResult.item.subtitle }}
                </div>
              </div>
            </div>

            <UButton
              size="xs"
              color="primary"
              variant="soft"
              icon="i-lucide-git-fork"
              :label="text('在图谱中查看路径', 'View in graph')"
              @click="emit('inspectInGraph', traceResult.item.id)"
            />
          </div>

          <p class="mt-2.5 text-xs text-toned">
            {{ traceResult.reason }}
          </p>

          <UAlert
            v-if="traceResult.missingPrerequisite"
            class="mt-2.5"
            color="warning"
            variant="soft"
            icon="i-lucide-alert-triangle"
            :title="traceResult.missingPrerequisite"
          />
        </div>

        <!-- Provenance Candidates & Multi-Hop Chains -->
        <div
          v-if="traceResult.candidates.length"
          class="space-y-2"
        >
          <div class="text-xs font-semibold text-highlighted">
            <span>{{ text(`权限溯源链路 (${traceResult.candidates.length})`, `Provenance chains (${traceResult.candidates.length})`) }}</span>
          </div>

          <div
            v-for="cand in traceResult.candidates"
            :key="`${cand.policy.id}-${cand.grant.bindingId}-${cand.grant.ruleId ?? 0}`"
            class="space-y-2 rounded-lg border px-3 py-2.5"
            :class="cand.isWinner ? 'border-default bg-default' : 'border-dashed border-default bg-muted/15 opacity-80'"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex min-w-0 items-center gap-1.5">
                <span
                  class="size-1.5 shrink-0 rounded-full"
                  :class="accessPolicyDotClass(cand.policy.id)"
                />
                <span class="truncate text-xs font-semibold text-highlighted">
                  {{ cand.policy.name }}
                </span>
                <UBadge
                  :label="cand.grant.effect === 'deny' ? text('拒绝', 'Deny') : text('允许', 'Allow')"
                  :color="cand.grant.effect === 'deny' ? 'error' : 'success'"
                  variant="outline"
                  size="xs"
                />
                <UBadge
                  :label="`P${cand.grant.priority ?? 0}`"
                  color="neutral"
                  variant="subtle"
                  size="xs"
                />
              </div>

              <div class="flex shrink-0 items-center gap-1">
                <UBadge
                  :label="cand.isWinner ? text('最终生效', 'Winner') : text('被覆盖', 'Overridden')"
                  :color="cand.isWinner ? (cand.grant.effect === 'deny' ? 'error' : 'primary') : 'neutral'"
                  variant="subtle"
                  size="xs"
                />
                <UButton
                  v-if="canEditPolicies"
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  square
                  icon="i-lucide-sliders-horizontal"
                  :title="text('编辑该策略', 'Edit policy')"
                  :aria-label="text('编辑该策略', 'Edit policy')"
                  @click="emit('editPolicy', cand.policy)"
                />
              </div>
            </div>

            <div class="space-y-1.5">
              <div
                v-for="(chain, idx) in cand.chains"
                :key="idx"
                class="flex flex-wrap items-center gap-1 text-[11px]"
              >
                <template
                  v-for="(hop, hopIdx) in chain"
                  :key="`${hop.kind}-${hop.id}-${hopIdx}`"
                >
                  <UIcon
                    v-if="hopIdx > 0"
                    name="i-lucide-chevron-right"
                    class="size-3 shrink-0 text-dimmed"
                  />
                  <span
                    class="inline-flex items-center gap-1 rounded border border-default/70 bg-muted/25 px-1.5 py-0.5 text-muted"
                  >
                    <UIcon :name="hopIcon(hop.kind)" class="size-3 shrink-0" />
                    <span class="font-medium text-highlighted">{{ hop.label }}</span>
                    <span
                      v-if="hop.badge"
                      class="text-[10px] text-dimmed"
                    >
                      · {{ hop.badge }}
                    </span>
                  </span>
                </template>
              </div>
            </div>
          </div>
        </div>

        <!-- Matching Row Rules -->
        <div
          v-if="traceResult.rowRules.length"
          class="space-y-1.5"
        >
          <div class="text-xs font-semibold text-highlighted">
            {{ text('关联行级数据范围限制', 'Active row-scope rules') }}
          </div>
          <div
            v-for="rr in traceResult.rowRules"
            :key="`${rr.policyId}-${rr.id}`"
            class="flex flex-wrap items-center gap-1.5 rounded-md border border-default bg-muted/20 px-3 py-2 text-xs"
          >
            <UBadge
              :label="rr.action"
              color="info"
              variant="subtle"
              size="xs"
            />
            <span class="font-medium text-highlighted">{{ rr.policyName }}</span>
            <span class="font-mono text-[11px] text-muted">{{ rr.scopeText }}</span>
          </div>
        </div>

        <!-- Unmatched Guidance -->
        <div
          v-if="traceResult.verdict === 'none' && traceResult.suggestedPolicies.length"
          class="space-y-1.5 rounded-lg border border-default bg-default p-3"
        >
          <div class="text-xs font-semibold text-highlighted">
            {{ text('当前库中可授予此权限的策略', 'Policies in catalog that grant this permission') }}
          </div>
          <div class="flex flex-wrap gap-1.5">
            <UBadge
              v-for="pol in traceResult.suggestedPolicies"
              :key="pol.id"
              as="button"
              type="button"
              size="xs"
              color="neutral"
              variant="outline"
              :label="pol.name"
              class="cursor-pointer hover:bg-elevated"
              @click="emit('editPolicy', pol)"
            >
              <template #leading>
                <span
                  class="size-1.5 shrink-0 rounded-full"
                  :class="accessPolicyDotClass(pol.id)"
                />
              </template>
            </UBadge>
          </div>
        </div>
      </div>
    </ProScrollArea>
  </div>
</template>
