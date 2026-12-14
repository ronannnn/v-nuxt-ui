<script setup lang="ts">
import type {
  AccessContext,
  AccessPolicyRule,
  AccessRuleLayer
} from '../../../../shared/access'

const props = defineProps<{
  context?: AccessContext
  canSave: boolean
  rules: AccessPolicyRule[]
  hasRule: (type: AccessRuleLayer, resourceId: number | undefined, action: string) => boolean
  setRule: (type: AccessRuleLayer, resourceId: number, action: string, checked: boolean, tableId?: number) => void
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

const addUserDelegationItems = computed(() => {
  const picked = new Set(specificDelegatedUsers.value.map(u => u.id))
  return (props.context?.users ?? [])
    .filter(u => !picked.has(u.id))
    .map(u => ({ label: `${u.nickname} · ${u.username}`, value: u.id }))
})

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
</script>

<template>
  <ProScrollArea
    class="min-h-0 flex-1"
    :enable-horizontal="false"
  >
    <div class="space-y-5 p-4 sm:p-5">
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
              <UCheckbox
                :model-value="hasRule('role', 0, 'assign')"
                :disabled="!canSave"
                :label="text('分配角色', 'Assign')"
                @update:model-value="val => setRule('role', 0, 'assign', val === true)"
              />
              <UCheckbox
                :model-value="hasRule('role', 0, 'grant')"
                :disabled="!canSave"
                :label="text('配置策略', 'Grant')"
                @update:model-value="val => setRule('role', 0, 'grant', val === true)"
              />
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
              <UCheckbox
                :model-value="hasRule('role', role.id, 'assign')"
                :disabled="!canSave"
                :label="text('分配角色', 'Assign')"
                @update:model-value="val => setRule('role', role.id, 'assign', val === true)"
              />
              <UCheckbox
                :model-value="hasRule('role', role.id, 'grant')"
                :disabled="!canSave"
                :label="text('配置策略', 'Grant')"
                @update:model-value="val => setRule('role', role.id, 'grant', val === true)"
              />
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
          <label class="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-default bg-default px-3 py-2 text-xs">
            <span class="font-medium text-highlighted">{{ text('全部部门', 'All departments') }}</span>
            <USwitch
              :model-value="hasRule('department', 0, 'grant_all')"
              size="xs"
              :disabled="!canSave"
              @update:model-value="val => setRule('department', 0, 'grant_all', Boolean(val))"
            />
          </label>
          <label class="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-default bg-default px-3 py-2 text-xs">
            <span class="font-medium text-highlighted">{{ text('所辖部门及下级', 'Managed subtree') }}</span>
            <USwitch
              :model-value="hasRule('department', 0, 'grant_managed')"
              size="xs"
              :disabled="!canSave"
              @update:model-value="val => setRule('department', 0, 'grant_managed', Boolean(val))"
            />
          </label>
          <label class="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-default bg-default px-3 py-2 text-xs">
            <span class="font-medium text-highlighted">{{ text('本部门及下级', 'Own subtree') }}</span>
            <USwitch
              :model-value="hasRule('department', 0, 'grant_own_tree')"
              size="xs"
              :disabled="!canSave"
              @update:model-value="val => setRule('department', 0, 'grant_own_tree', Boolean(val))"
            />
          </label>
        </div>
        <div class="divide-y divide-default overflow-hidden rounded-lg border border-default bg-default">
          <div
            v-for="dept in filteredDepartments"
            :key="dept.id"
            class="flex h-11 items-center justify-between gap-3 px-3.5 hover:bg-muted/20"
          >
            <div class="flex min-w-0 items-center gap-2">
              <span class="truncate text-xs font-medium text-highlighted">{{ dept.name }}</span>
              <span class="font-mono text-[11px] text-dimmed">{{ dept.code }}</span>
            </div>
            <div class="inline-flex shrink-0 gap-0.5 rounded-md border border-default bg-muted/20 p-0.5">
              <UButton
                size="xs"
                color="neutral"
                :variant="deptDelegationMode(dept.id) === 'none' ? 'solid' : 'ghost'"
                :disabled="!canSave"
                :label="text('未选', 'Off')"
                @click="setDeptDelegationMode(dept.id, 'none')"
              />
              <UButton
                size="xs"
                :color="deptDelegationMode(dept.id) === 'grant' ? 'primary' : 'neutral'"
                :variant="deptDelegationMode(dept.id) === 'grant' ? 'soft' : 'ghost'"
                :disabled="!canSave"
                :label="text('仅本部门', 'Dept only')"
                @click="setDeptDelegationMode(dept.id, 'grant')"
              />
              <UButton
                size="xs"
                :color="deptDelegationMode(dept.id) === 'grant_tree' ? 'primary' : 'neutral'"
                :variant="deptDelegationMode(dept.id) === 'grant_tree' ? 'soft' : 'ghost'"
                :disabled="!canSave"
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
          <label class="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-default bg-default px-3 py-2 text-xs">
            <span class="font-medium text-highlighted">{{ text('全部成员', 'All members') }}</span>
            <USwitch
              :model-value="hasRule('user', 0, 'grant_all')"
              size="xs"
              :disabled="!canSave"
              @update:model-value="val => setRule('user', 0, 'grant_all', Boolean(val))"
            />
          </label>
          <label class="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-default bg-default px-3 py-2 text-xs">
            <span class="font-medium text-highlighted">{{ text('所辖部门树成员', 'Managed dept members') }}</span>
            <USwitch
              :model-value="hasRule('user', 0, 'grant_managed')"
              size="xs"
              :disabled="!canSave"
              @update:model-value="val => setRule('user', 0, 'grant_managed', Boolean(val))"
            />
          </label>
          <label class="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-default bg-default px-3 py-2 text-xs">
            <span class="font-medium text-highlighted">{{ text('本部门树成员', 'Own dept members') }}</span>
            <USwitch
              :model-value="hasRule('user', 0, 'grant_own_tree')"
              size="xs"
              :disabled="!canSave"
              @update:model-value="val => setRule('user', 0, 'grant_own_tree', Boolean(val))"
            />
          </label>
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
            v-if="!specificDelegatedUsers.length"
            class="text-[11px] text-dimmed"
          >
            {{ text('未指定单独成员', 'No specific members added') }}
          </span>
        </div>
      </section>
    </div>
  </ProScrollArea>
</template>
