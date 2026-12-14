import type { ModalProps, FormProps } from '@nuxt/ui'
import type { MutationReceipt, ResourcePermission } from '#v/infra/contracts'
import type { VFormFieldProps } from './field'

export * from './field'

export interface FormResourceSource {
  create?: (input: any) => Promise<MutationReceipt>
  update?: (input: any) => Promise<MutationReceipt>
  permissions?: (signal?: AbortSignal) => Promise<ResourcePermission>
}

export type FormTemplateProps<T> = {
  fields: VFormFieldProps[]
  formProps?: Omit<FormProps<any>, 'schema' | 'state'>
  modelValue: Partial<T>
  onUpdateModelValue?: (newVal: Partial<T>) => void
  onTriggerSubmit?: (e: Event) => void
}

export type SaveModalFormTemplateProps<T> = {
  title: string
  resourcePermission?: ResourcePermission | null
  description?: string
  onClose: (ok: boolean) => void
  onSubmit: () => Promise<boolean | undefined>
  fields: VFormFieldProps[]
  oldModelValue: Partial<T>
  modelValue: Partial<T>
  onUpdateModelValue?: (newVal: Partial<T>) => void
  rowKey?: keyof T
  fullscreen?: ModalProps['fullscreen']
  presentation?: 'modal' | 'slideover'
}

export type SaveModalFormTemplatePropsWithApi<T> = {
  source: FormResourceSource
  editableFields?: readonly string[]
  valuePruneFn?: (value: T) => T
  defaultModelValue?: Partial<T>
  rowKey?: keyof T
  versionKey?: keyof T
  onSave: (model: T) => void | Promise<void>
} & Pick<SaveModalFormTemplateProps<T>, 'title' | 'description' | 'fields' | 'onClose' | 'modelValue' | 'onUpdateModelValue' | 'fullscreen' | 'presentation'>
