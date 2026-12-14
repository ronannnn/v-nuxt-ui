interface CronFields {
  minute: string
  hour: string
  dayOfMonth: string
  month: string
  dayOfWeek: string
}

const WEEKDAY_CN: string[] = ['日', '一', '二', '三', '四', '五', '六']

function pad(v: number): string {
  return String(v).padStart(2, '0')
}

function parseFields(cron: string): CronFields | null {
  const parts = cron.trim().split(/\s+/)
  if (parts.length !== 5) return null
  return {
    minute: parts[0]!,
    hour: parts[1]!,
    dayOfMonth: parts[2]!,
    month: parts[3]!,
    dayOfWeek: parts[4]!
  }
}

function validateField(val: string, min: number, max: number): boolean {
  if (val === '*' || val === '?') return true
  const segments = val.split(',')
  for (const seg of segments) {
    const stepIdx = seg.indexOf('/')
    const base = stepIdx >= 0 ? seg.slice(0, stepIdx) : seg
    const stepStr = stepIdx >= 0 ? seg.slice(stepIdx + 1) : '1'
    if (stepIdx >= 0 && !/^\d+$/.test(stepStr)) return false
    const step = Number(stepStr)
    if (!Number.isInteger(step) || step < 1) return false

    if (base === '*') continue

    const dashIdx = base.indexOf('-')
    if (dashIdx >= 0) {
      const lo = Number(base.slice(0, dashIdx))
      const hi = Number(base.slice(dashIdx + 1))
      if (isNaN(lo) || isNaN(hi)) return false
      if (lo < min || lo > max || hi < min || hi > max || lo > hi) return false
    } else {
      const n = Number(base)
      if (isNaN(n) || n < min || n > max) return false
    }
  }
  return true
}

function validateCron(fields: CronFields): boolean {
  return validateField(fields.minute, 0, 59)
    && validateField(fields.hour, 0, 23)
    && validateField(fields.dayOfMonth, 1, 31)
    && validateField(fields.month, 1, 12)
    && validateField(fields.dayOfWeek, 0, 7)
}

function isSimpleNumber(val: string): boolean {
  return /^\d+$/.test(val)
}

function wrapDow(n: number): number {
  return ((n % 7) + 7) % 7
}

function shiftDow(val: string, shift: number): string {
  return val.split(',').map((v) => {
    const dashIdx = v.indexOf('-')
    if (dashIdx >= 0) {
      const lo = Number(v.slice(0, dashIdx))
      const hi = Number(v.slice(dashIdx + 1))
      const loNorm = lo === 7 ? 0 : lo
      const hiNorm = hi === 7 ? 0 : hi
      return `${wrapDow(loNorm + shift)}-${wrapDow(hiNorm + shift)}`
    }
    const n = v === '7' ? 0 : Number(v)
    return String(wrapDow(n + shift))
  }).join(',')
}

function shiftDom(val: string, shift: number): string {
  return val.split(',').map((v) => {
    const dashIdx = v.indexOf('-')
    if (dashIdx >= 0) {
      const lo = Number(v.slice(0, dashIdx))
      const hi = Number(v.slice(dashIdx + 1))
      return `${lo + shift}-${hi + shift}`
    }
    return String(Number(v) + shift)
  }).join(',')
}

function applyTzOffset(fields: CronFields, offset: number): CronFields {
  const result = { ...fields }

  if (fields.hour === '*') return result

  if (!isSimpleNumber(fields.hour)) {
    return result
  }

  const hour = Number(fields.hour)
  const rawHour = hour + offset
  const newHour = ((rawHour % 24) + 24) % 24
  const dayShift = Math.floor(rawHour / 24)

  result.hour = String(newHour)

  if (dayShift !== 0) {
    if (fields.dayOfWeek !== '*' && fields.dayOfWeek !== '?') {
      result.dayOfWeek = shiftDow(fields.dayOfWeek, dayShift)
    }
    if (fields.dayOfMonth !== '*' && fields.dayOfMonth !== '?' && !fields.dayOfMonth.includes('L') && !fields.dayOfMonth.includes('W')) {
      result.dayOfMonth = shiftDom(fields.dayOfMonth, dayShift)
    }
  }

  return result
}

function isWildcard(v: string): boolean {
  return v === '*' || v === '?'
}

function describeMinute(minute: string): string {
  if (isWildcard(minute)) return '每分钟'
  if (minute.startsWith('*/')) {
    return `每${minute.slice(2)}分钟`
  }
  return ''
}

function describeHour(hour: string): string {
  if (isWildcard(hour)) return ''
  if (hour.includes(',')) {
    return hour.split(',').map(h => `${h}点`).join('、')
  }
  if (hour.includes('-')) {
    const [lo, hi] = hour.split('-')
    return `${lo}点至${hi}点`
  }
  return `${hour}点`
}

function weekdayName(raw: string): string {
  const n = Number(raw)
  const norm = n === 7 ? 0 : n
  return WEEKDAY_CN[norm] ?? raw
}

function describeDayOfWeek(dayOfWeek: string): string {
  if (isWildcard(dayOfWeek) || dayOfWeek === '?') return ''
  if (dayOfWeek.includes(',')) {
    const days = dayOfWeek.split(',').map(d => `周${weekdayName(d)}`).join('、')
    return `每${days}`
  }
  if (dayOfWeek.includes('-')) {
    const [lo, hi] = dayOfWeek.split('-')
    return `每周${weekdayName(lo!)}至周${weekdayName(hi!)}`
  }
  return `每周${weekdayName(dayOfWeek)}`
}

function describeDayOfMonth(dayOfMonth: string): string {
  if (isWildcard(dayOfMonth) || dayOfMonth === '?') return ''
  if (dayOfMonth.includes(',')) {
    return '每月' + dayOfMonth.split(',').map(d => `${d}日`).join('、')
  }
  if (dayOfMonth.includes('-')) {
    const [lo, hi] = dayOfMonth.split('-')
    return `每月${lo}日至${hi}日`
  }
  if (dayOfMonth.startsWith('*/')) {
    return `每${dayOfMonth.slice(2)}日`
  }
  return `每月${dayOfMonth}日`
}

function describeMonth(month: string): string {
  if (isWildcard(month)) return ''
  if (month.includes(',')) {
    return month.split(',').map(m => `${m}月`).join('、')
  }
  return `${month}月`
}

function toChinese(fields: CronFields): string {
  const minDesc = describeMinute(fields.minute)
  const hourDesc = describeHour(fields.hour)
  const dowDesc = describeDayOfWeek(fields.dayOfWeek)
  const domDesc = describeDayOfMonth(fields.dayOfMonth)
  const monthDesc = describeMonth(fields.month)

  // 每分钟 / 每N分钟（无其他限制条件）
  if (minDesc && isWildcard(fields.hour) && isWildcard(fields.dayOfMonth) && isWildcard(fields.month) && isWildcard(fields.dayOfWeek)) {
    return minDesc
  }

  if (!hourDesc) return '无效表达式'

  const scheduleParts: string[] = []

  if (monthDesc) scheduleParts.push(monthDesc)
  if (domDesc) scheduleParts.push(domDesc)
  if (dowDesc) {
    scheduleParts.push(dowDesc)
  }

  let timeStr: string
  if (fields.minute === '0') {
    timeStr = hourDesc
  } else if (isWildcard(fields.minute)) {
    timeStr = `${hourDesc}每分钟`
  } else {
    timeStr = `${hourDesc}:${pad(Number(fields.minute))}`
  }

  if (scheduleParts.length === 0) {
    return `每天 ${timeStr}`
  }

  return `${scheduleParts.join(' ')} ${timeStr}`
}

export const cronToCn = (val: string | undefined | null, tzOffset: number = 8): string | null => {
  if (!val?.trim()) return null

  const fields = parseFields(val)
  if (!fields) return null
  if (!validateCron(fields)) return null

  const localFields = applyTzOffset(fields, tzOffset)
  return toChinese(localFields)
}

function matchCronField(expr: string, val: number, min: number, max: number, normalizeDow = false): boolean {
  if (expr === '*' || expr === '?') return true
  const target = normalizeDow && val === 0 ? 0 : val
  for (const seg of expr.split(',')) {
    const stepIdx = seg.indexOf('/')
    const base = stepIdx >= 0 ? seg.slice(0, stepIdx) : seg
    const step = stepIdx >= 0 ? Number(seg.slice(stepIdx + 1)) : 1
    if (!Number.isInteger(step) || step < 1) return false

    if (base === '*') {
      if ((target - min) % step === 0) return true
      continue
    }

    const dashIdx = base.indexOf('-')
    if (dashIdx >= 0) {
      let lo = Number(base.slice(0, dashIdx))
      let hi = Number(base.slice(dashIdx + 1))
      if (normalizeDow) {
        if (lo === 7) lo = 0
        if (hi === 7) hi = 6
      }
      if (Number.isNaN(lo) || Number.isNaN(hi) || lo < min || hi > max || lo > hi) return false
      if (target >= lo && target <= hi && (target - lo) % step === 0) return true
    } else {
      let n = Number(base)
      if (normalizeDow && n === 7) n = 0
      if (!Number.isNaN(n) && target === n) return true
    }
  }
  return false
}

/**
 * Compute the next `count` local execution timestamps for a valid 5-field cron expression.
 */
export function getNextCronDates(val: string | undefined | null, count = 5, from: Date = new Date()): Date[] {
  if (!val?.trim() || count <= 0) return []
  const fields = parseFields(val)
  if (!fields || !validateCron(fields)) return []

  const results: Date[] = []
  const cursor = new Date(from.getTime())
  cursor.setSeconds(0, 0)
  cursor.setMinutes(cursor.getMinutes() + 1)

  const maxDate = new Date(cursor.getTime() + 366 * 24 * 60 * 60 * 1000)
  while (cursor <= maxDate && results.length < count) {
    const month = cursor.getMonth() + 1
    const dom = cursor.getDate()
    const dow = cursor.getDay()
    if (
      !matchCronField(fields.month, month, 1, 12)
      || !matchCronField(fields.dayOfMonth, dom, 1, 31)
      || !matchCronField(fields.dayOfWeek, dow, 0, 7, true)
    ) {
      cursor.setDate(cursor.getDate() + 1)
      cursor.setHours(0, 0, 0, 0)
      continue
    }

    const hour = cursor.getHours()
    if (!matchCronField(fields.hour, hour, 0, 23)) {
      cursor.setHours(hour + 1, 0, 0, 0)
      continue
    }

    const minute = cursor.getMinutes()
    if (matchCronField(fields.minute, minute, 0, 59)) {
      results.push(new Date(cursor.getTime()))
    }
    cursor.setMinutes(minute + 1, 0, 0)
  }
  return results
}
