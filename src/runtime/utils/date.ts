import dayjs from 'dayjs'
import customParseFormat from 'dayjs/plugin/customParseFormat.js'

dayjs.extend(customParseFormat)

export function parseDateStrict(value: string, format = 'YYYY-MM-DD') {
  return dayjs(value, format, true)
}
export function calendarQuarter(monthIndex: number) {
  return Math.floor(monthIndex / 3) + 1
}
