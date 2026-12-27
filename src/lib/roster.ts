import { onValue, push, ref, update, type Database } from 'firebase/database'
import { useEffect, useState } from 'react'
import { withTimeout } from './retry'
import type { Roster, ScheduleSlot, SchoolClass, Student } from './types'

const SAVE_TIMEOUT_MS = 10_000

const branches = {
  classes: 'classes',
  schedules: 'class_schedules',
  students: 'students',
  deleted: 'deleted_students',
} as const

/** Theo dõi lớp và học sinh. `null` khi đang tải. */
export function useRoster(db: Database): { roster: Roster | null; failed: boolean } {
  const [parts, setParts] = useState<Partial<Roster>>({})
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const stops = Object.entries(branches).map(([key, path]) =>
      onValue(
        ref(db, path),
        (snapshot) => setParts((old) => ({ ...old, [key]: (snapshot.val() as object | null) ?? {} })),
        () => setFailed(true),
      ),
    )
    return () => stops.forEach((stop) => stop())
  }, [db])

  const { classes, schedules, students, deleted } = parts
  const roster = classes && schedules && students && deleted ? { classes, schedules, students, deleted } : null
  return { roster, failed }
}

/** Ghi nhiều nhánh cùng lúc. Trả về câu báo lỗi, hoặc `null` nếu xong. */
async function save(db: Database, changes: Record<string, unknown>): Promise<string | null> {
  try {
    await withTimeout(update(ref(db), changes), SAVE_TIMEOUT_MS)
    return null
  } catch (error) {
    return error instanceof Error && error.message === 'timeout'
      ? 'Mạng yếu nên chưa lưu xong. Giữ trang này mở, thay đổi sẽ tự gửi khi có mạng.'
      : 'Firebase không cho lưu. Kiểm tra đã Publish luật Database mới chưa.'
  }
}

export function newClassId(db: Database): string {
  const id = push(ref(db, 'classes')).key
  if (!id) throw new Error('Không tạo được mã lớp')
  return id
}

export function saveClass(
  db: Database,
  id: string,
  schoolClass: SchoolClass,
  schedule: ScheduleSlot[],
): Promise<string | null> {
  return save(db, {
    [`classes/${id}`]: { ...schoolClass, curriculumId: schoolClass.curriculumId || null },
    [`class_schedules/${id}`]: schedule.map((slot) => ({ ...slot, room: slot.room || null })),
  })
}

/** Tạo các lớp mới gặp trong file nhập, chưa có chương trình và lịch học. */
export function createEmptyClasses(db: Database, names: Map<string, string>): Promise<string | null> {
  const createdAt = Date.now()
  return save(
    db,
    Object.fromEntries([...names].map(([id, name]) => [`classes/${id}`, { name, createdAt }])),
  )
}

/** Chỉ gọi khi lớp không còn học sinh. */
export function deleteEmptyClass(db: Database, id: string): Promise<string | null> {
  return save(db, { [`classes/${id}`]: null, [`class_schedules/${id}`]: null })
}

export function updateStudent(
  db: Database,
  id: string,
  changes: Pick<Student, 'name' | 'classId'> & { englishName: string; phone: string },
): Promise<string | null> {
  return save(db, {
    [`students/${id}/name`]: changes.name,
    [`students/${id}/englishName`]: changes.englishName || null,
    [`students/${id}/classId`]: changes.classId,
    [`students/${id}/phone`]: changes.phone || null,
    [`users/${id}/name`]: changes.name,
    [`users/${id}/classId`]: changes.classId,
  })
}

/** Xoá mềm: chuyển hồ sơ sang `deleted_students`, em mất quyền đăng nhập ngay. */
export function softDeleteStudent(db: Database, id: string, student: Student): Promise<string | null> {
  return save(db, {
    [`deleted_students/${id}`]: { ...student, deletedAt: Date.now() },
    [`students/${id}`]: null,
    [`users/${id}`]: null,
  })
}
