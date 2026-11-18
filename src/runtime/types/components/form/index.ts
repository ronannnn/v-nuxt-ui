import type { ModalProps, FormProps } from '@nuxt/ui'
import type { ResourcePermission } from '../../models/table'
import type { ApiGroup } from '../table'
import type { VFormFieldProps } from './field'

export * from './field'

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
}

export type SaveModalFormTemplatePropsWithApi<T> = {
  apiGroup: () => ApiGroup<T>
  valuePruneFn?: (value: T) => T
  defaultModelValue?: Partial<T>
  onSave: (model: T) => void
} & Pick<SaveModalFormTemplateProps<T>, 'title' | 'description' | 'fields' | 'onClose' | 'modelValue' | 'onUpdateModelValue'>
