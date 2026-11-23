import {
  computed,
  ref,
  shallowRef,
  toValue,
  type MaybeRefOrGetter
} from 'vue'
import type {
  FieldValidationIssue,
  MutationReceipt,
  ResourcePermission
} from './contracts'
import { InfraError } from './client'
import { createDirtyPatch } from './query'

export interface InfraFormSource<Row extends Record<string, any> = Record<string, any>> {
  create?: (input: Partial<Row>) => Promise<MutationReceipt>
  update?: (input: Partial<Row> & MutationReceipt) => Promise<MutationReceipt>
  detail?: (id: number, signal?: AbortSignal) => Promise<Row>
  permissions?: (signal?: AbortSignal) => Promise<ResourcePermission>
}

export interface UseInfraFormOptions<Row extends Record<string, any>> {
  rowKey?: keyof Row & string
  versionKey?: keyof Row & string
  editableFields?: MaybeRefOrGetter<readonly string[] | undefined>
  defaults?: Partial<Row>
  onSaved?: (receipt: MutationReceipt, draft: Row) => void | Promise<void>
}

function cloneRecord<T>(value: T): T {
  return JSON.parse(JSON.stringify(value))
}

export function useInfraForm<Row extends Record<string, any>>(
  sourceInput: MaybeRefOrGetter<InfraFormSource<Row>>,
  options: UseInfraFormOptions<Row> = {}
) {
  const rowKey = options.rowKey ?? 'id'
  const versionKey = options.versionKey ?? 'version'

  const original = shallowRef<Row>()
  const draft = ref<Record<string, any>>({ ...options.defaults })
  const saving = ref(false)
  const error = ref('')
  const fieldIssues = shallowRef<FieldValidationIssue[]>([])
  const conflictOpen = ref(false)
  const conflictRemote = shallowRef<Row>()

  const isEdit = computed(() => Boolean(original.value && Number(original.value[rowKey]) > 0))

  const editableKeys = computed(() => {
    const explicit = toValue(options.editableFields)
    if (explicit?.length) return [...explicit]
    return Object.keys(draft.value).filter(
      key => !['id', 'version', rowKey, versionKey, 'createdAt', 'updatedAt', 'createdBy', 'updatedBy'].includes(key)
    )
  })

  const dirtyPatch = computed(() => {
    if (!original.value) return draft.value as Partial<Row>
    return createDirtyPatch(original.value, draft.value as Row, editableKeys.value)
  })

  const isDirty = computed(() => Object.keys(dirtyPatch.value).length > 0)

  function openCreate(initial?: Partial<Row>) {
    original.value = undefined
    draft.value = cloneRecord({ ...options.defaults, ...initial })
    error.value = ''
    fieldIssues.value = []
    conflictOpen.value = false
    conflictRemote.value = undefined
  }

  function openEdit(row: Row) {
    original.value = cloneRecord(row)
    draft.value = cloneRecord(row)
    error.value = ''
    fieldIssues.value = []
    conflictOpen.value = false
    conflictRemote.value = undefined
  }

  async function submit(): Promise<MutationReceipt | undefined> {
    if (saving.value) return undefined
    const source = toValue(sourceInput)
    saving.value = true
    error.value = ''
    fieldIssues.value = []
    try {
      if (isEdit.value && original.value) {
        const patch = dirtyPatch.value
        const id = Number(original.value[rowKey])
        const version = Number(original.value[versionKey])
        if (!Object.keys(patch).length) {
          return { id, version }
        }
        if (!source.update) throw new Error('Source does not implement update()')
        const receipt = await source.update({
          ...patch,
          id,
          version
        } as Partial<Row> & MutationReceipt)
        await options.onSaved?.(receipt, { ...draft.value, ...receipt } as unknown as Row)
        return receipt
      }
      if (!source.create) throw new Error('Source does not implement create()')
      const payload = Object.fromEntries(
        editableKeys.value
          .filter(key => Object.hasOwn(draft.value, key))
          .map(key => [key, draft.value[key]])
      ) as Partial<Row>
      const receipt = await source.create(payload)
      await options.onSaved?.(receipt, { ...draft.value, ...receipt } as unknown as Row)
      return receipt
    } catch (cause) {
      error.value = (cause as Error).message
      if (cause instanceof InfraError) {
        fieldIssues.value = cause.fields
        if (cause.status === 409 && original.value && source.detail) {
          try {
            conflictRemote.value = await source.detail(Number(original.value[rowKey]))
            conflictOpen.value = true
          } catch {
            // Keep standard 409 error message if detail reload fails.
          }
        }
      }
      return undefined
    } finally {
      saving.value = false
    }
  }

  function resolveConflictWithRemote() {
    if (!conflictRemote.value) return
    openEdit(conflictRemote.value)
  }

  function resolveConflictOverwriteVersion() {
    if (!conflictRemote.value || !original.value) return
    const nextVersion = conflictRemote.value[versionKey]
    original.value = {
      ...original.value,
      [versionKey]: nextVersion
    }
    draft.value[versionKey] = nextVersion
    conflictOpen.value = false
  }

  return {
    original,
    draft,
    saving,
    error,
    fieldIssues,
    conflictOpen,
    conflictRemote,
    isEdit,
    editableKeys,
    dirtyPatch,
    isDirty,
    openCreate,
    openEdit,
    submit,
    resolveConflictWithRemote,
    resolveConflictOverwriteVersion
  }
}
