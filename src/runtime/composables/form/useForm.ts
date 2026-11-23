import { ref, shallowRef, watch, computed, toValue, onMounted, type Ref, type MaybeRefOrGetter } from 'vue'
import type { BaseModel, FormResourceSource, VFormFieldProps } from '#v/types'
import { defu } from 'defu'
import type { ResourcePermission } from '#v/infra/contracts'
import { createDirtyPatch } from '#v/infra/query'
import { InfraError } from '#v/infra/client'
import { resolveDisplayValue, smartDiff } from '#v/utils/form/display'
import { canAccess, canAccessColumn } from '#v/utils/permissions'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { useToast } from '#imports'
import type { ConfirmDiffItem } from '#v/components/form/save-modal-template/ConfirmUpdateModal.vue'

const SYSTEM_FIELDS = new Set(['id', 'version', 'createdAt', 'updatedAt', 'createdBy', 'updatedBy', 'creator', 'updater'])

export const useFormValues = <T>(
  raw: MaybeRefOrGetter<T>,
  defaultValues?: Partial<T>
): {
  oldValues: Ref<T>
  newValues: Ref<T>
} => {
  const oldValues = ref<T>({} as T) as Ref<T>
  const newValues = ref<T>({} as T) as Ref<T>
  watch(
    () => toValue(raw),
    (newRaw) => {
      oldValues.value = { ...newRaw }
      if (defaultValues) {
        oldValues.value = defu(oldValues.value as any, defaultValues as any) as T
      }
      newValues.value = JSON.parse(JSON.stringify(oldValues.value))
    },
    { immediate: true }
  )
  return { oldValues, newValues }
}

export interface UseFormSubmissionOptions<T extends BaseModel> {
  editableFields?: MaybeRefOrGetter<readonly string[] | undefined>
  valuePruneFn?: (value: T) => T
  rowKey?: keyof T
  versionKey?: keyof T
  getExtraFields?: () => Record<string, any>
  onError?: (error: unknown) => void
}

export const useFormSubmission = <T extends BaseModel>(
  oldValues: Ref<T>,
  newValues: Ref<T>,
  save: (model: T) => void | Promise<void>,
  sourceInput: MaybeRefOrGetter<FormResourceSource>,
  options: UseFormSubmissionOptions<T> = {}
) => {
  const {
    rowKey = 'id' as keyof T,
    versionKey = 'version' as keyof T,
    getExtraFields,
    valuePruneFn,
    onError
  } = options
  const { text } = useLibraryLocale()
  const resourcePermission = shallowRef<ResourcePermission | null | undefined>(undefined)

  async function loadPermissions() {
    const source = toValue(sourceInput)
    if (!source.permissions) {
      resourcePermission.value = undefined
      return
    }
    try {
      resourcePermission.value = await source.permissions()
    } catch {
      resourcePermission.value = null
    }
  }

  onMounted(() => {
    void loadPermissions()
  })

  function isPermittedField(key: string, action: 'create' | 'edit') {
    if (resourcePermission.value === undefined) return true
    return canAccessColumn(resourcePermission.value, key, action)
  }

  function isCreateMode() {
    const keyVal = oldValues.value?.[rowKey]
    return keyVal === undefined || keyVal === null || keyVal === 0 || keyVal === ''
  }

  function resolveEditableKeys(draft: Record<string, unknown>, action: 'create' | 'edit') {
    const explicit = toValue(options.editableFields)
    const candidates = explicit ? [...explicit] : Object.keys(draft)
    return candidates.filter(key =>
      key !== String(rowKey)
      && key !== String(versionKey)
      && !SYSTEM_FIELDS.has(key)
      && isPermittedField(key, action)
    )
  }

  async function onSubmit(): Promise<boolean> {
    const create = isCreateMode()
    const action = create ? 'create' : 'edit'
    if (resourcePermission.value !== undefined && !canAccess(resourcePermission.value, action)) {
      useToast().add({
        title: text('无操作权限', 'Permission denied'),
        color: 'error'
      })
      return false
    }
    try {
      return create ? await onCreate() : await onUpdate()
    } catch (error) {
      onError?.(error)
      const message = error instanceof InfraError
        ? error.message
        : error instanceof Error
          ? error.message
          : String(error)
      useToast().add({
        title: text('保存失败', 'Save failed'),
        description: message,
        color: 'error'
      })
      return false
    }
  }

  async function onCreate(): Promise<boolean> {
    const source = toValue(sourceInput)
    if (!source.create) throw new Error('Form source does not implement create()')
    const draft = (valuePruneFn ? valuePruneFn(newValues.value) : newValues.value) as Record<string, unknown>
    const editable = resolveEditableKeys(draft, 'create')
    const payload: Record<string, unknown> = {}
    for (const key of editable) {
      if (Object.hasOwn(draft, key)) payload[key] = draft[key]
    }
    const extraFields = getExtraFields?.()
    const receipt = await source.create({ ...payload, ...extraFields })
    await save({ ...newValues.value, ...receipt })
    return true
  }

  async function onUpdate(): Promise<boolean> {
    const source = toValue(sourceInput)
    if (!source.update) throw new Error('Form source does not implement update()')
    const draft = (valuePruneFn ? valuePruneFn(newValues.value) : newValues.value) as Record<string, unknown>
    const original = oldValues.value as Record<string, unknown>
    const editable = resolveEditableKeys(draft, 'edit')
    const patch = createDirtyPatch(original, draft, editable)
    const extraFields = getExtraFields?.()
    if (!Object.keys(patch).length && (!extraFields || !Object.keys(extraFields).length)) {
      useToast().add({
        title: text('未检测到修改', 'Nothing changed'),
        description: text('请修改内容后再提交。', 'Please modify content before submitting.'),
        color: 'warning',
        icon: 'i-lucide-triangle-alert'
      })
      return false
    }
    const receipt = await source.update({
      ...patch,
      ...extraFields,
      [rowKey]: oldValues.value[rowKey],
      [versionKey]: oldValues.value[versionKey]
    })
    await save({ ...newValues.value, ...receipt })
    return true
  }

  return { onSubmit, resourcePermission, loadPermissions }
}

export const useConfirmDiff = (
  fields: MaybeRefOrGetter<VFormFieldProps[]>,
  diffItems: MaybeRefOrGetter<ConfirmDiffItem[]>,
  oldModelValue: MaybeRefOrGetter<Record<string, unknown>>,
  newModelValue: MaybeRefOrGetter<Record<string, unknown>>
) => {
  const { text } = useLibraryLocale()
  const resolvedItems = computed(() =>
    toValue(diffItems)
      .map(item => ({
        ...item,
        field: toValue(fields).find(f => f.name === item.fieldName)
      }))
      .filter(item => item.field != null)
  )

  const diffedItems = computed(() =>
    resolvedItems.value.map((item) => {
      const oldDisplay = resolveDisplayValue(item.field!, item.oldValue, toValue(oldModelValue), text)
      const newDisplay = resolveDisplayValue(item.field!, item.newValue, toValue(newModelValue), text)
      return {
        ...item,
        oldDisplay,
        newDisplay,
        parts: smartDiff(oldDisplay, newDisplay)
      }
    })
  )

  return { diffedItems }
}
