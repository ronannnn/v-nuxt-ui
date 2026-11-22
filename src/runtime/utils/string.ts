export function cloneJson<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj))
}

export function isEmptyString(str: string | null | undefined): boolean {
  return str === null || str === undefined || str.trim() === ''
}

export function onlyAllowNumberAndDot(value: string): boolean {
  return !value || /^[0-9]+(\.[0-9]+)?\.?$/.test(value)
}

export function filterNumberAndDot(value: string | null | undefined): string {
  return (value ?? '').replace(/[^\d.]/g, '')
}

export function uuid(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID()
  }
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    const bytes = new Uint8Array(16)
    globalThis.crypto.getRandomValues(bytes)
    bytes[6] = (bytes[6]! & 0x0f) | 0x40
    bytes[8] = (bytes[8]! & 0x3f) | 0x80
    const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16)
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

export function stringsJoin(arr: (string | undefined | null)[], separator = ', ') {
  return arr.filter(item => !isEmptyString(item)).join(separator)
}
