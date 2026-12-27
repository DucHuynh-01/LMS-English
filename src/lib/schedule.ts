import type { ScheduleSlot, Weekday } from './types'

export const weekdays: { value: Weekday; label: string }[] = [
  { value: 1, label: 'Thứ Hai' },
  { value: 2, label: 'Thứ Ba' },
  { value: 3, label: 'Thứ Tư' },
  { value: 4, label: 'Thứ Năm' },
  { value: 5, label: 'Thứ Sáu' },
  { value: 6, label: 'Thứ Bảy' },
  { value: 7, label: 'Chủ nhật' },
]

/** Thứ trong tuần theo quy ước của app: 1 = Thứ Hai … 7 = Chủ nhật */
export function weekdayOf(date: Date): Weekday {
  return (((date.getDay() + 6) % 7) + 1) as Weekday
}

export function sortSlots(slots: ScheduleSlot[]): ScheduleSlot[] {
  return [...slots].sort((a, b) => a.day - b.day || a.start.localeCompare(b.start))
}

/** "Thứ Hai 18:00–19:30, phòng 2" */
export function formatSlot(slot: ScheduleSlot): string {
  const day = weekdays.find(({ value }) => value === slot.day)?.label ?? ''
  return `${day} ${slot.start}–${slot.end}${slot.room ? `, phòng ${slot.room}` : ''}`
}
