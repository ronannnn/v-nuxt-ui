export interface ToastLike {
  add: (options: Record<string, unknown>) => unknown
}

export async function writeClipboardText(value: string): Promise<boolean> {
  if (!globalThis.navigator?.clipboard?.writeText) return false
  try {
    await globalThis.navigator.clipboard.writeText(value)
    return true
  } catch {
    return false
  }
}

export async function copyTextWithToast(
  value: string,
  toast: ToastLike,
  messages: { success: string, error: string, icon?: string }
): Promise<boolean> {
  const ok = await writeClipboardText(value)
  if (ok) {
    toast.add({
      title: messages.success,
      color: 'success',
      ...(messages.icon ? { icon: messages.icon } : {})
    })
  } else {
    toast.add({
      title: messages.error,
      color: 'error'
    })
  }
  return ok
}
