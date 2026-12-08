<script setup lang="ts">
import { refDebounced } from '@vueuse/core'
import type {
  AccessCapabilities,
  AccessContext,
  AccessPaginatedResult,
  AccessPolicy,
  AccessPolicyBinding,
  AccessPreview,
  AccessPreviewTargetType,
  AccessSubjectQueryItem,
  AccessSubjectType
} from '../../../shared/access'
import AccessPermissionPreview from './AccessPermissionPreview.vue'

const props = defineProps<{
  context?: AccessContext
  capabilities: AccessCapabilities
  actionLabel: (action: string) => string
  subjectName: (p: Pick<AccessPolicyBinding, 'subjectType' | 'subjectId'>) => string
  querySubjects: (params: { subjectType: AccessSubjectType, q?: string, page?: number, pageSize?: number }) => Promise<AccessPaginatedResult<AccessSubjectQueryItem>>
  fetchPreview: (targetType: AccessPreviewTargetType, targetId: number, resource: string) => Promise<AccessPreview>
}>()

const emit = defineEmits<{
  impersonate: [payload: { userId: number, resourceKey: string }]
  editPolicy: [policy: AccessPolicy]
}>()

const selectedUser = defineModel<number>('selectedUser', { required: true })
const resourceId = defineModel<number>('resourceId', { required: true })

const { text } = useLibraryLocale()

const userSearchTerm = ref('')
const debouncedUserSearch = refDebounced(userSearchTerm, 220)
const userResults = ref<AccessSubjectQueryItem[]>([])
const loadingUsers = ref(false)
let userSearchGen = 0

async function loadUsers(q: string) {
  const current = ++userSearchGen
  loadingUsers.value = true
  try {
    const res = await props.querySubjects({ subjectType: 'user', q, page: 1, pageSize: 20 })
    if (current === userSearchGen) userResults.value = res.items
  } finally {
    if (current === userSearchGen) loadingUsers.value = false
  }
}

watch(debouncedUserSearch, (q) => {
  void loadUsers(q)
}, { immediate: true })

const remoteUserItems = computed(() => {
  const list = userResults.value.map(u => ({
    label: `${u.label} · ${u.subtitle ?? ''}`,
    value: u.id
  }))
  const current = props.context?.users.find(u => u.id === selectedUser.value)
  if (current && !list.some(item => item.value === current.id)) {
    list.unshift({ label: `${current.nickname} · ${current.username}`, value: current.id })
  }
  return list
})
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden">
    <ProScrollArea
      class="min-h-0 flex-1"
      :enable-horizontal="false"
    >
      <div class="p-4 sm:p-5">
        <div class="mx-auto max-w-6xl space-y-4">
          <div class="flex flex-wrap items-center gap-3 rounded-lg border border-default bg-default px-4 py-2.5">
            <span class="text-xs font-medium text-muted">{{ text('选择成员', 'Member') }}</span>
            <USelectMenu
              v-model="selectedUser"
              v-model:search-term="userSearchTerm"
              :items="remoteUserItems"
              :loading="loadingUsers"
              ignore-filter
              value-key="value"
              icon="i-lucide-user"
              size="sm"
              class="w-64 sm:w-72"
              :placeholder="text('输入姓名或账号搜索成员...', 'Search member...')"
              :aria-label="text('预览用户', 'Preview user')"
            />
          </div>

          <AccessPermissionPreview
            v-if="selectedUser"
            target-type="user"
            :target-id="selectedUser"
            :initial-resource-id="resourceId"
            :context="context"
            :capabilities="capabilities"
            :action-label="actionLabel"
            :subject-name="subjectName"
            :fetch-preview="fetchPreview"
            @impersonate="payload => emit('impersonate', payload)"
            @edit-policy="policy => emit('editPolicy', policy)"
          />

          <UEmpty
            v-else
            icon="i-lucide-scan-eye"
            :title="text('选择一个成员以计算有效权限', 'Select a member to inspect effective access')"
            :description="text('系统会实时聚合角色、部门继承策略以及个人直接授权结果。', 'Aggregates roles, department inheritance, and direct user assignments in real time.')"
          />
        </div>
      </div>
    </ProScrollArea>
  </div>
</template>
