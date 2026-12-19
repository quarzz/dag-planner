export const weekdays = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const
export type Weekday = (typeof weekdays)[number]

// Work at local noon. Never parse an ISO day with Date's UTC string constructor.
export function localDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return [
    String(date.getFullYear()).padStart(4, '0'),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
  ].join('-')
}
export function noon(day: string) {
  const [year, month, date] = day.split('-').map(Number)
  const d = new Date(2000, 0, 1, 12)
  d.setFullYear(year, month - 1, date)
  return d
}
export function validDay(day: string) {
  return /^\d{4}-\d\d-\d\d$/.test(day) && !day.startsWith('0000') && localDay(noon(day)) === day
}
function advance(date: Date, n: number) {
  date.setDate(date.getDate() + n)
  if (!Number.isFinite(date.getTime()) || date.getFullYear() > 9999)
    throw Error('Projected date exceeds year 9999. Shorten the schedule.')
}
export function nextDay(day: string) {
  const d = noon(day)
  advance(d, 1)
  return localDay(d)
}
export function workingDay(day: string, calendar: readonly Weekday[], count = 1) {
  const days = new Set(calendar)
  if (!weekdays.some((day) => days.has(day))) throw Error('Select at least one working day.')
  if (!Number.isSafeInteger(count) || count < 1) throw Error('Duration must be a positive whole number.')
  const d = noon(day)
  const working = () => days.has(weekdays[(d.getDay() + 6) % 7])
  while (!working()) advance(d, 1)
  advance(d, 7 * Math.floor((count - 1) / days.size))
  for (let i = (count - 1) % days.size; i > 0; i--) {
    do {
      advance(d, 1)
    } while (!working())
  }
  return localDay(d)
}
