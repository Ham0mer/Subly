import dayjs, { type Dayjs } from 'dayjs'
import utc from 'dayjs/plugin/utc.js'
import isoWeek from 'dayjs/plugin/isoWeek.js'

dayjs.extend(utc)
dayjs.extend(isoWeek)

// The ledger already assigned a calendar day. UTC avoids device timezone and DST shifts.
const isoDay = (date: Dayjs) => date.toISOString().split('T', 1)[0]
export const days = (a: string, b: string) => dayjs.utc(a).diff(dayjs.utc(b), 'day')
export function monthsBetween(a: string, b: string) {
  // Count crossed month boundaries even when the last month is incomplete.
  const left = dayjs.utc(a)
  const right = dayjs.utc(b)
  return (left.year() - right.year()) * 12 + left.month() - right.month()
}
export const addDays = (day: string, n: number) => isoDay(dayjs.utc(day).add(n, 'day'))
export const addMonths = (anchor: string, n: number) => isoDay(dayjs.utc(anchor).add(n, 'month'))
export const weekday = (day: string) => '周' + '日一二三四五六'[dayjs.utc(day).day()]

export function calendarMonth(day: string) {
  const date = dayjs.utc(day)
  const start = date.startOf('month')
  const end = date.endOf('month')
  const first = start.startOf('isoWeek')
  const count = end.endOf('isoWeek').diff(first, 'day') + 1
  const dates = Array.from({ length: count }, (_, i) => isoDay(first.add(i, 'day')))
  return { start: isoDay(start), end: isoDay(end), dates }
}

export function local(now: Date, zone: string) {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now)
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]))
  return { date: map.year + '-' + map.month + '-' + map.day, time: map.hour + ':' + map.minute }
}
