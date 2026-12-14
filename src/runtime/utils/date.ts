import dayjs from 'dayjs'
import customParseFormat from 'dayjs/plugin/customParseFormat.js'

dayjs.extend(customParseFormat)

export function parseDateStrict(value: string, format = 'YYYY-MM-DD') {
  return dayjs(value, format, true)
}
const dateTimeFormatterCache = new Map<string, Intl.DateTimeFormat>()

export function calendarQuarter(monthIndex: number) {
  return Math.floor(monthIndex / 3) + 1
}

export function formatDateTimeCached(
  value: string | number | Date,
  localeTag: string,
  options: Intl.DateTimeFormatOptions
): string {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return typeof value === 'string' ? value : ''
  const key = `${localeTag}|${JSON.stringify(options)}`
  let formatter = dateTimeFormatterCache.get(key)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(localeTag, options)
    dateTimeFormatterCache.set(key, formatter)
  }
  return formatter.format(date)
}
