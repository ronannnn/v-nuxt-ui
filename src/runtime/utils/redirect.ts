export function isSafeRelativeRedirect(target: unknown): target is string {
  return typeof target === 'string' && /^\/(?!\/|\\)/.test(target)
}
