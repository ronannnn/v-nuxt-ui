<script setup lang="ts">
import { ref } from 'vue'
import { useToast } from '#imports'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { uuid } from '#v/utils/string'

export interface UploadedAttachment {
  id: string
  name: string
  size: number
  type?: string
  url?: string
  status?: 'uploading' | 'done' | 'error'
  progress?: number
  uploadedAt?: string
  textPreview?: string
}

const props = withDefaults(defineProps<{
  accept?: string
  multiple?: boolean
  maxSizeMb?: number
  disabled?: boolean
  label?: string
  description?: string
  onUpload?: (file: File, onProgress: (pct: number) => void) => Promise<Partial<UploadedAttachment>>
}>(), {
  accept: '*',
  multiple: true,
  maxSizeMb: 20,
  disabled: false,
  label: undefined,
  description: undefined,
  onUpload: undefined
})

const emit = defineEmits<{
  added: [items: UploadedAttachment[]]
}>()

const attachments = defineModel<UploadedAttachment[]>({ default: () => [] })
const pickerModel = ref<File | File[] | null | undefined>(undefined)

const { text } = useLibraryLocale()
const toast = useToast()

function formatTime(): string {
  const now = new Date()
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}

async function processFiles(files: File[]) {
  if (!files.length) return
  const added: UploadedAttachment[] = []

  for (const file of files) {
    if (props.maxSizeMb && file.size > props.maxSizeMb * 1024 * 1024) {
      toast.add({
        title: text(`${file.name} 超过大小限制`, `${file.name} exceeds size limit`),
        description: text(`单文件上限 ${props.maxSizeMb} MB`, `Maximum allowed size is ${props.maxSizeMb} MB`),
        color: 'warning'
      })
      continue
    }

    const id = uuid()
    const objectUrl = import.meta.client ? URL.createObjectURL(file) : undefined
    const entry: UploadedAttachment = {
      id,
      name: file.name,
      size: file.size,
      type: file.type,
      url: objectUrl,
      status: props.onUpload ? 'uploading' : 'done',
      progress: props.onUpload ? 15 : 100,
      uploadedAt: formatTime()
    }

    attachments.value = [...attachments.value, entry]
    added.push(entry)

    if (props.onUpload) {
      try {
        const res = await props.onUpload(file, (pct) => {
          attachments.value = attachments.value.map(item =>
            item.id === id ? { ...item, progress: Math.min(100, Math.max(0, pct)) } : item
          )
        })
        attachments.value = attachments.value.map(item =>
          item.id === id ? { ...item, ...res, status: 'done', progress: 100 } : item
        )
      } catch {
        attachments.value = attachments.value.map(item =>
          item.id === id ? { ...item, status: 'error' } : item
        )
      }
    }
  }

  if (added.length) emit('added', added)
}

function handlePicked(payload: File | File[] | null | undefined) {
  if (!payload) return
  const list = Array.isArray(payload) ? payload : [payload]
  void processFiles(list)
  pickerModel.value = undefined
}

function handlePaste(event: ClipboardEvent) {
  if (props.disabled) return
  const files = Array.from(event.clipboardData?.files ?? [])
  if (files.length) {
    event.preventDefault()
    void processFiles(files)
  }
}
</script>

<template>
  <div @paste="handlePaste">
    <UFileUpload
      :model-value="pickerModel"
      :accept="accept"
      :multiple="multiple"
      :disabled="disabled"
      :interactive="true"
      :dropzone="true"
      :label="label ?? text('拖拽、粘贴或点击上传单证附件', 'Drop, paste, or browse files')"
      :description="description ?? text(`支持常见图片、PDF、Excel，单文件不超过 ${maxSizeMb}MB`, `Images, PDF, Excel supported up to ${maxSizeMb}MB`)"
      icon="i-lucide-upload-cloud"
      color="primary"
      variant="area"
      size="sm"
      :ui="{ base: 'min-h-28 border-dashed bg-muted/15 hover:bg-muted/30 transition-colors' }"
      @update:model-value="handlePicked"
    />
  </div>
</template>
