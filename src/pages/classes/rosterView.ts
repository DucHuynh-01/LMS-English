import { compareNames } from '../../lib/names'
import type { Roster, SchoolClass, Student } from '../../lib/types'

export function sortedClasses(roster: Roster): [string, SchoolClass][] {
  return Object.entries(roster.classes).sort(([, a], [, b]) =>
    a.name.localeCompare(b.name, 'vi', { numeric: true }),
  )
}

export function studentsOfClass(roster: Roster, classId: string): [string, Student][] {
  return Object.entries(roster.students)
    .filter(([, student]) => student.classId === classId)
    .sort(([, a], [, b]) => compareNames(a.name, b.name))
}

/** Mọi tên đăng nhập đã dùng, kể cả của học sinh đã nghỉ (tài khoản cũ vẫn giữ chỗ). */
export function takenUsernames(roster: Roster): Set<string> {
  return new Set(
    [...Object.values(roster.students), ...Object.values(roster.deleted)].map(({ username }) => username),
  )
}
