export function triggerFileDownload(data: Blob, filename: string) {
  const link = document.createElement('a')
  const objectUrl = URL.createObjectURL(data)
  link.href = objectUrl
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
}

export async function triggerFileDownloadFromUrl(url?: string, filename?: string): Promise<void> {
  if (!url) return
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`Failed to download file: ${response.status} ${response.statusText}`)
  }
  const blob = await response.blob()
  triggerFileDownload(blob, filename ?? 'unknown')
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export type FileKind = 'image' | 'pdf' | 'spreadsheet' | 'text' | 'other'

export function detectFileKind(item: { name: string, type?: string, textPreview?: string }): FileKind {
  const mime = (item.type ?? '').toLowerCase()
  const name = item.name.toLowerCase()
  if (mime.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg)$/.test(name)) return 'image'
  if (mime.includes('pdf') || name.endsWith('.pdf')) return 'pdf'
  if (mime.includes('sheet') || /\.(xlsx?|csv)$/.test(name)) return 'spreadsheet'
  if (item.textPreview || mime.startsWith('text/') || /\.(txt|json|csv|md)$/.test(name)) return 'text'
  return 'other'
}
