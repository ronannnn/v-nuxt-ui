<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import ProScrollArea from '#v/components/common/ScrollArea.vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import type {
  AccessContext,
  AccessPolicyRule,
  AccessRuleLayer
} from '../../engine'

const props = defineProps<{
  context?: AccessContext
  canSave: boolean
  rules: AccessPolicyRule[]
  hasRule: (type: AccessRuleLayer, resourceId: number | undefined, action: string) => boolean
  setRule: (type: AccessRuleLayer, resourceId: number, action: string, checked: boolean, tableId?: number) => void
  existingGrantInfo?: (type: AccessRuleLayer, resourceId: number | undefined, action: string) => { shortLabel: string, detailText: string } | undefined
}>()

const { text } = useLibraryLocale()

const roleSearch = ref('')
const deptDelegationSearch = ref('')
const userDelegationPick = ref<number | undefined>(undefined)

const filteredRoles = computed(() => {
  const q = roleSearch.value.trim().toLowerCase()
  const list = props.context?.roles ?? []
  if (!q) {
    return list
  }
  return list.filter(r => r.name.toLowerCase().includes(q))
})

const filteredDepartments = computed(() => {
  const q = deptDelegationSearch.value.trim().toLowerCase()
  const list = props.context?.departments ?? []
  if (!q) {
    return list
  }
  return list.filter(d => d.name.toLowerCase().includes(q) || d.code.toLowerCase().includes(q))
})

const specificDelegatedUsers = computed(() => {
  const ids = new Set(
    props.rules
      .filter(r => r.resourceType === 'user' && r.resourceId && r.resourceId > 0 && r.action === 'grant' && r.effect === 'allow')
      .map(r => r.resourceId!)
  )
  return (props.context?.users ?? []).filter(u => ids.has(u.id))
})

const lockedDelegatedUsers = computed(() =>
  (props.context?.users ?? [])
    .map(user => ({ user, meta: props.existingGrantInfo?.('user', user.id, 'grant') }))
    .filter((entry): entry is { user: AccessContext['users'][number], meta: { shortLabel: string, detailText: string } } => Boolean(entry.meta))
)

const addUserDelegationItems = computed(() => {
  const picked = new Set([
    ...specificDelegatedUsers.value.map(u => u.id),
    ...lockedDelegatedUsers.value.map(e => e.user.id)
  ])
  return (props.context?.users ?? [])
    .filter(u => !picked.has(u.id))
    .map(u => ({ label: `${u.nickname} · ${u.username}`, value: u.id }))
})

function lockTooltip(type: AccessRuleLayer, resourceId: number | undefined, action: string): string {
  const meta = props.existingGrantInfo?.(type, resourceId, action)
  return meta ? text(`已授权（不可在此修改）：${meta.detailText}`, `Already granted (read-only): ${meta.detailText}`) : ''
}

function isLocked(type: AccessRuleLayer, resourceId: number | undefined, action: string): boolean {
  return Boolean(props.existingGrantInfo?.(type, resourceId, action))
}

function isCheckedOrLocked(type: AccessRuleLayer, resourceId: number | undefined, action: string): boolean {
  return props.hasRule(type, resourceId, action) || isLocked(type, resourceId, action)
}

function onPickDelegatedUser(userId: number | undefined) {
  if (!userId || !props.canSave) {
    return
  }
  props.setRule('user', userId, 'grant', true)
  void nextTick(() => {
    userDelegationPick.value = undefined
  })
}

function deptDelegationMode(deptId: number): 'none' | 'grant' | 'grant_tree' {
  if (props.hasRule('department', deptId, 'grant_tree')) {
    return 'grant_tree'
  }
  if (props.hasRule('department', deptId, 'grant')) {
    return 'grant'
  }
  return 'none'
}

function setDeptDelegationMode(deptId: number, mode: 'none' | 'grant' | 'grant_tree') {
  if (!props.canSave) {
    return
  }
  props.setRule('department', deptId, 'grant', mode === 'grant')
  props.setRule('department', deptId, 'grant_tree', mode === 'grant_tree')
}

const hasAnyDelegationRule = computed(() =>
  props.rules.some(r => ['role', 'department', 'user'].includes(r.resourceType) && r.effect === 'allow')
)

function applyDelegationPreset(preset: 'managed' | 'own' | 'clear') {
  if (!props.canSave) return
  props.setRule('department', 0, 'grant_managed', preset === 'managed')
  props.setRule('user', 0, 'grant_managed', preset === 'managed')
  props.setRule('department', 0, 'grant_own_tree', preset === 'own')
  props.setRule('user', 0, 'grant_own_tree', preset === 'own')
  if (preset === 'clear') {
    props.setRule('department', 0, 'grant_all', false)
    props.setRule('user', 0, 'grant_all', false)
    for (const r of props.context?.roles ?? []) {
      props.setRule('role', r.id, 'assign', false)
      props.setRule('role', r.id, 'grant', false)
    }
    props.setRule('role', 0, 'assign', false)
    props.setRule('role', 0, 'grant', false)
    for (const d of props.context?.departments ?? []) {
      props.setRule('department', d.id, 'grant', false)
      props.setRule('department', d.id, 'grant_tree', false)
    }
    for (const u of specificDelegatedUsers.value) {
      props.setRule('user', u.id, 'grant', false)
    }
  }
}
</script>

<template>
  <ProScrollArea
    class="min-h-0 flex-1"
    :enable-horizontal="false"
  >
    <div class="space-y-5 p-4 sm:p-5">
      <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-default bg-muted/15 px-3.5 py-2.5">
        <div class="space-y-0.5">
          <div class="text-xs font-semibold text-highlighted">
            {{ text('常用委派范围模板', 'Delegation scope presets') }}
          </div>
          <p class="text-[11px] text-muted">
            {{ text('一键设置部门长权限边界，下方仍可精准勾选特定角色、部门或成员。', 'Quickly scope department-head boundaries, or customize specific roles/depts/members below.') }}
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          <UButton
            size="xs"
            color="primary"
            :variant="hasRule('department', 0, 'grant_managed') && hasRule('user', 0, 'grant_managed') ? 'soft' : 'outline'"
            icon="i-lucide-user-cog"
            :disabled="!canSave"
            :label="text('部门长（所辖部门及成员）', 'Dept head (managed tree)')"
            @click="applyDelegationPreset('managed')"
          />
          <UButton
            size="xs"
            color="neutral"
            :variant="hasRule('department', 0, 'grant_own_tree') && hasRule('user', 0, 'grant_own_tree') ? 'soft' : 'outline'"
            icon="i-lucide-git-branch"
            :disabled="!canSave"
            :label="text('本部门树（本部门及下级）', 'Own dept subtree')"
            @click="applyDelegationPreset('own')"
          />
          <UButton
            v-if="hasAnyDelegationRule"
            size="xs"
            color="neutral"
            variant="ghost"
            :disabled="!canSave"
            :label="text('清空委派', 'Clear')"
            @click="applyDelegationPreset('clear')"
          />
        </div>
      </div>

      <section class="space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="space-y-0.5">
            <h4 class="text-xs font-semibold text-highlighted">
              {{ text('1. 角色委派', '1. Role delegation') }}
            </h4>
            <p class="text-[11px] text-muted">
              {{ text('控制能否给他人分配该角色，或修改该角色的策略绑定。', 'Controls assigning roles or configuring role policy bindings.') }}
            </p>
          </div>
          <UInput
            v-model="roleSearch"
            size="xs"
            icon="i-lucide-search"
            class="w-44"
            :placeholder="text('筛选角色...', 'Filter roles...')"
          />
        </div>
        <div class="divide-y divide-default overflow-hidden rounded-lg border border-default bg-default">
          <div class="flex h-11 items-center justify-between gap-3 bg-muted/10 px-3.5">
            <div class="flex items-center gap-2">
              <UBadge
                :label="text('通配', 'ALL')"
                color="primary"
                variant="subtle"
                size="xs"
              />
              <span class="text-xs font-semibold text-highlighted">{{ text('全部角色', 'All roles') }}</span>
            </div>
            <div class="flex items-center gap-4">
              <UTooltip
                :text="lockTooltip('role', 0, 'assign')"
                :disabled="!isLocked('role', 0, 'assign')"
              >
                <UCheckbox
                  :model-value="isCheckedOrLocked('role', 0, 'assign')"
                  :color="isLocked('role', 0, 'assign') ? 'neutral' : 'primary'"
                  :disabled="!canSave || isLocked('role', 0, 'assign')"
                  :class="isLocked('role', 0, 'assign') && 'opacity-60'"
                  :label="text('分配角色', 'Assign')"
                  @update:model-value="val => setRule('role', 0, 'assign', val === true)"
                />
              </UTooltip>
              <UTooltip
                :text="lockTooltip('role', 0, 'grant')"
                :disabled="!isLocked('role', 0, 'grant')"
              >
                <UCheckbox
                  :model-value="isCheckedOrLocked('role', 0, 'grant')"
                  :color="isLocked('role', 0, 'grant') ? 'neutral' : 'primary'"
                  :disabled="!canSave || isLocked('role', 0, 'grant')"
                  :class="isLocked('role', 0, 'grant') && 'opacity-60'"
                  :label="text('配置策略', 'Grant')"
                  @update:model-value="val => setRule('role', 0, 'grant', val === true)"
                />
              </UTooltip>
            </div>
          </div>
          <div
            v-for="role in filteredRoles"
            :key="role.id"
            class="flex h-11 items-center justify-between gap-3 px-3.5 hover:bg-muted/20"
          >
            <div class="flex min-w-0 items-center gap-2">
              <span class="truncate text-xs font-medium text-highlighted">{{ role.name }}</span>
              <UBadge
                :label="role.status === 'active' ? text('启用', 'Active') : text('停用', 'Off')"
                :color="role.status === 'active' ? 'success' : 'neutral'"
                variant="subtle"
                size="xs"
              />
            </div>
            <div class="flex shrink-0 items-center gap-4">
              <UTooltip
                :text="lockTooltip('role', role.id, 'assign')"
                :disabled="!isLocked('role', role.id, 'assign')"
              >
                <UCheckbox
                  :model-value="isCheckedOrLocked('role', role.id, 'assign')"
                  :color="isLocked('role', role.id, 'assign') ? 'neutral' : 'primary'"
                  :disabled="!canSave || isLocked('role', role.id, 'assign')"
                  :class="isLocked('role', role.id, 'assign') && 'opacity-60'"
                  :label="text('分配角色', 'Assign')"
                  @update:model-value="val => setRule('role', role.id, 'assign', val === true)"
                />
              </UTooltip>
              <UTooltip
                :text="lockTooltip('role', role.id, 'grant')"
                :disabled="!isLocked('role', role.id, 'grant')"
              >
                <UCheckbox
                  :model-value="isCheckedOrLocked('role', role.id, 'grant')"
                  :color="isLocked('role', role.id, 'grant') ? 'neutral' : 'primary'"
                  :disabled="!canSave || isLocked('role', role.id, 'grant')"
                  :class="isLocked('role', role.id, 'grant') && 'opacity-60'"
                  :label="text('配置策略', 'Grant')"
                  @update:model-value="val => setRule('role', role.id, 'grant', val === true)"
                />
              </UTooltip>
            </div>
          </div>
        </div>
      </section>

      <section class="space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="space-y-0.5">
            <h4 class="text-xs font-semibold text-highlighted">
              {{ text('2. 部门授权范围', '2. Department delegation') }}
            </h4>
            <p class="text-[11px] text-muted">
              {{ text('允许给匹配部门分配角色或绑定策略。', 'Allows managing policy bindings and shared roles for matching departments.') }}
            </p>
          </div>
          <UInput
            v-model="deptDelegationSearch"
            size="xs"
            icon="i-lucide-search"
            class="w-44"
            :placeholder="text('筛选部门...', 'Filter depts...')"
          />
        </div>
        <div class="grid gap-2 sm:grid-cols-3">
          <UTooltip
            v-for="deptScope in [
              { action: 'grant_all', label: text('全部部门', 'All departments') },
              { action: 'grant_managed', label: text('所辖部门及下级', 'Managed subtree') },
              { action: 'grant_own_tree', label: text('本部门及下级', 'Own subtree') }
            ]"
            :key="deptScope.action"
            :text="lockTooltip('department', 0, deptScope.action)"
            :disabled="!isLocked('department', 0, deptScope.action)"
          >
            <label
              class="flex items-center justify-between gap-2 rounded-lg border border-default px-3 py-2 text-xs"
              :class="isLocked('department', 0, deptScope.action) ? 'cursor-not-allowed bg-muted/30 text-dimmed' : 'cursor-pointer bg-default'"
            >
              <span class="inline-flex items-center gap-1 font-medium">
                <UIcon
                  v-if="isLocked('department', 0, deptScope.action)"
                  name="i-lucide-lock"
                  class="size-3 shrink-0 text-dimmed"
                />
                <span :class="!isLocked('department', 0, deptScope.action) && 'text-highlighted'">{{ deptScope.label }}</span>
              </span>
              <USwitch
                :model-value="isCheckedOrLocked('department', 0, deptScope.action)"
                :color="isLocked('department', 0, deptScope.action) ? 'neutral' : 'primary'"
                size="xs"
                :disabled="!canSave || isLocked('department', 0, deptScope.action)"
                :class="isLocked('department', 0, deptScope.action) && 'opacity-60'"
                @update:model-value="val => setRule('department', 0, deptScope.action, Boolean(val))"
              />
            </label>
          </UTooltip>
        </div>
        <div class="divide-y divide-default overflow-hidden rounded-lg border border-default bg-default">
          <div
            v-for="dept in filteredDepartments"
            :key="dept.id"
            class="flex h-11 items-center justify-between gap-3 px-3.5"
            :class="(isLocked('department', dept.id, 'grant') || isLocked('department', dept.id, 'grant_tree')) ? 'bg-muted/20' : 'hover:bg-muted/20'"
          >
            <div class="flex min-w-0 items-center gap-2">
              <span class="truncate text-xs font-medium text-highlighted">{{ dept.name }}</span>
              <span class="font-mono text-[11px] text-dimmed">{{ dept.code }}</span>
              <UTooltip
                v-if="existingGrantInfo?.('department', dept.id, 'grant_tree') || existingGrantInfo?.('department', dept.id, 'grant')"
                :text="lockTooltip('department', dept.id, existingGrantInfo?.('department', dept.id, 'grant_tree') ? 'grant_tree' : 'grant')"
              >
                <span class="inline-flex h-4.5 max-w-40 items-center gap-1 rounded bg-muted px-1.5 text-[10px] text-muted">
                  <UIcon name="i-lucide-lock" class="size-2.5 shrink-0 text-dimmed" />
                  <span class="truncate">{{ (existingGrantInfo?.('department', dept.id, 'grant_tree') ?? existingGrantInfo?.('department', dept.id, 'grant'))!.shortLabel }}</span>
                </span>
              </UTooltip>
            </div>
            <div class="inline-flex shrink-0 gap-0.5 rounded-md border border-default bg-muted/20 p-0.5">
              <UButton
                size="xs"
                class="rounded-sm"
                color="neutral"
                :variant="!isLocked('department', dept.id, 'grant') && !isLocked('department', dept.id, 'grant_tree') && deptDelegationMode(dept.id) === 'none' ? 'solid' : 'ghost'"
                :disabled="!canSave || isLocked('department', dept.id, 'grant') || isLocked('department', dept.id, 'grant_tree')"
                :label="text('未选', 'Off')"
                @click="setDeptDelegationMode(dept.id, 'none')"
              />
              <UButton
                size="xs"
                class="rounded-sm"
                :color="isCheckedOrLocked('department', dept.id, 'grant') && !isCheckedOrLocked('department', dept.id, 'grant_tree') ? 'primary' : 'neutral'"
                :variant="isCheckedOrLocked('department', dept.id, 'grant') && !isCheckedOrLocked('department', dept.id, 'grant_tree') ? 'soft' : 'ghost'"
                :disabled="!canSave || isLocked('department', dept.id, 'grant') || isLocked('department', dept.id, 'grant_tree')"
                :label="text('仅本部门', 'Dept only')"
                @click="setDeptDelegationMode(dept.id, 'grant')"
              />
              <UButton
                size="xs"
                class="rounded-sm"
                :color="isCheckedOrLocked('department', dept.id, 'grant_tree') ? 'primary' : 'neutral'"
                :variant="isCheckedOrLocked('department', dept.id, 'grant_tree') ? 'soft' : 'ghost'"
                :disabled="!canSave || isLocked('department', dept.id, 'grant_tree')"
                :label="text('含子部门', 'With subtree')"
                @click="setDeptDelegationMode(dept.id, 'grant_tree')"
              />
            </div>
          </div>
        </div>
      </section>

      <section class="space-y-2.5">
        <div class="space-y-0.5">
          <h4 class="text-xs font-semibold text-highlighted">
            {{ text('3. 成员授权范围', '3. Member delegation') }}
          </h4>
          <p class="text-[11px] text-muted">
            {{ text('允许给匹配成员调整角色或直绑权限策略。', 'Allows updating direct roles or policy bindings for matching members.') }}
          </p>
        </div>
        <div class="grid gap-2 sm:grid-cols-3">
          <UTooltip
            v-for="userScope in [
              { action: 'grant_all', label: text('全部成员', 'All members') },
              { action: 'grant_managed', label: text('所辖部门树成员', 'Managed dept members') },
              { action: 'grant_own_tree', label: text('本部门树成员', 'Own dept members') }
            ]"
            :key="userScope.action"
            :text="lockTooltip('user', 0, userScope.action)"
            :disabled="!isLocked('user', 0, userScope.action)"
          >
            <label
              class="flex items-center justify-between gap-2 rounded-lg border border-default px-3 py-2 text-xs"
              :class="isLocked('user', 0, userScope.action) ? 'cursor-not-allowed bg-muted/30 text-dimmed' : 'cursor-pointer bg-default'"
            >
              <span class="inline-flex items-center gap-1 font-medium">
                <UIcon
                  v-if="isLocked('user', 0, userScope.action)"
                  name="i-lucide-lock"
                  class="size-3 shrink-0 text-dimmed"
                />
                <span :class="!isLocked('user', 0, userScope.action) && 'text-highlighted'">{{ userScope.label }}</span>
              </span>
              <USwitch
                :model-value="isCheckedOrLocked('user', 0, userScope.action)"
                :color="isLocked('user', 0, userScope.action) ? 'neutral' : 'primary'"
                size="xs"
                :disabled="!canSave || isLocked('user', 0, userScope.action)"
                :class="isLocked('user', 0, userScope.action) && 'opacity-60'"
                @update:model-value="val => setRule('user', 0, userScope.action, Boolean(val))"
              />
            </label>
          </UTooltip>
        </div>
        <div class="flex flex-wrap items-center gap-2 rounded-lg border border-default bg-default p-3">
          <USelectMenu
            v-model="userDelegationPick"
            :items="addUserDelegationItems"
            value-key="value"
            size="xs"
            icon="i-lucide-plus"
            class="w-52"
            :disabled="!canSave"
            :placeholder="text('添加指定成员...', 'Add specific member...')"
            @update:model-value="onPickDelegatedUser"
          />
          <UTooltip
            v-for="lockedEntry in lockedDelegatedUsers"
            :key="`locked-${lockedEntry.user.id}`"
            :text="lockTooltip('user', lockedEntry.user.id, 'grant')"
          >
            <div class="inline-flex items-center gap-1 rounded-md border border-default bg-muted/50 px-2 py-0.5 text-xs text-muted">
              <UIcon name="i-lucide-lock" class="size-2.5 shrink-0 text-dimmed" />
              <span class="font-medium">{{ lockedEntry.user.nickname }}</span>
            </div>
          </UTooltip>
          <div
            v-for="u in specificDelegatedUsers"
            :key="u.id"
            class="inline-flex items-center gap-1.5 rounded-md border border-default bg-muted/20 px-2 py-0.5 text-xs"
          >
            <span class="font-medium text-highlighted">{{ u.nickname }}</span>
            <button
              v-if="canSave"
              type="button"
              class="inline-flex cursor-pointer items-center text-muted hover:text-error"
              @click="setRule('user', u.id, 'grant', false)"
            >
              <UIcon
                name="i-lucide-x"
                class="size-3"
              />
            </button>
          </div>
          <span
            v-if="!specificDelegatedUsers.length && !lockedDelegatedUsers.length"
            class="text-[11px] text-dimmed"
          >
            {{ text('未指定单独成员', 'No specific members added') }}
          </span>
        </div>
      </section>
    </div>
  </ProScrollArea>
</template>
