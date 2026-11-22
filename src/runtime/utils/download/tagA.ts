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
