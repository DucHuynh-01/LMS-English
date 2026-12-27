import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { card, listCard, noteBox, primaryButton, quietButton, secondaryButton } from '../../components/ui'
import { resetPassword } from '../../lib/accounts'
import { DEFAULT_PASSWORD } from '../../lib/constants'
import { findCurriculum } from '../../lib/curriculum'
import type { FirebaseServices } from '../../lib/firebase'
import { findDuplicates } from '../../lib/names'
import { deleteEmptyClass, softDeleteStudent } from '../../lib/roster'
import { formatSlot } from '../../lib/schedule'
import { CLASSES_PATH } from '../../lib/teacherPages'
import type { Curriculum, Roster, Student } from '../../lib/types'
import { ClassForm } from './ClassForm'
import { ImportDialog } from './ImportDialog'
import { studentsOfClass } from './rosterView'
import { StudentForm } from './StudentForm'

type Dialog =
  | { type: 'edit-class' | 'delete-class' | 'add-student' | 'paste' }
  | { type: 'edit-student' | 'reset-password' | 'delete-student'; id: string; student: Student }

function CurriculumOutline({ curriculum }: { curriculum: Curriculum }) {
  return (
    <details className="mt-3">
      <summary className="flex min-h-11 cursor-pointer items-center font-medium text-brand-dark">
        {curriculum.program === 'global-success' ? 'Xem danh sách Unit' : 'Xem chủ đề và Part đề gợi ý'}
      </summary>
      {curriculum.program === 'global-success' ? (
        <ol className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
          {curriculum.units.map((unit, index) => (
            <li key={unit}>
              <span className="text-stone-600">Unit {index + 1}.</span> {unit}
            </li>
          ))}
        </ol>
      ) : (
        <div className="space-y-3">
          <p>
            <b>Chủ đề:</b> {curriculum.topics.join(', ')}.
          </p>
          {curriculum.papers.length === 0 && (
            <p className="text-stone-600">Cấp làm quen, Cambridge không có đề thi riêng.</p>
          )}
          {curriculum.papers.map((paper) => (
            <div key={paper.name}>
              <p className="font-semibold">{paper.name}</p>
              <ol className="space-y-1">
                {paper.parts.map((part, index) => (
                  <li key={part}>
                    <span className="text-stone-600">Part {index + 1}.</span> {part}
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      )}
    </details>
  )
}

export function ClassDetail({ services, roster }: { services: FirebaseServices; roster: Roster }) {
  const { classId = '' } = useParams()
  const navigate = useNavigate()
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const close = () => setDialog(null)

  const schoolClass = roster.classes[classId]
  if (!schoolClass) return <Navigate to={CLASSES_PATH} replace />

  const { auth, db } = services
  const students = studentsOfClass(roster, classId)
  const duplicates = findDuplicates(Object.fromEntries(students))
  const schedule = roster.schedules[classId] ?? []
  const curriculum = findCurriculum(schoolClass.curriculumId)
  // Giữ bản chụp lúc mở, để hộp thoại không biến mất khi danh sách đổi giữa chừng.
  const selected = dialog && 'id' in dialog ? dialog.student : undefined

  return (
    <>
      <Link to={CLASSES_PATH} className="inline-flex min-h-11 items-center font-medium text-stone-600">
        ← Tất cả lớp
      </Link>
      <div className={card}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="min-w-0 text-2xl font-bold break-words">{schoolClass.name}</h1>
        <div className="flex gap-1">
          <button type="button" onClick={() => setDialog({ type: 'edit-class' })} className={secondaryButton}>
            Sửa lớp
          </button>
          {students.length === 0 && (
            <button type="button" onClick={() => setDialog({ type: 'delete-class' })} className={quietButton}>
              Xoá lớp
            </button>
          )}
        </div>
      </div>

      <p className="mt-2">{curriculum?.label ?? 'Chưa chọn chương trình sách'}</p>
      {schedule.length > 0 ? (
        <ul className="mt-1 text-stone-600">
          {schedule.map((slot) => (
            <li key={`${slot.day}-${slot.start}-${slot.room ?? ''}`}>{formatSlot(slot)}</li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-stone-600">Chưa có lịch học</p>
      )}
      {curriculum && <CurriculumOutline curriculum={curriculum} />}
      </div>

      <h2 className="mt-8 text-lg font-bold">Học sinh ({students.length})</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => setDialog({ type: 'add-student' })} className={primaryButton}>
          Thêm học sinh
        </button>
        <button type="button" onClick={() => setDialog({ type: 'paste' })} className={secondaryButton}>
          Dán danh sách
        </button>
      </div>

      {duplicates.size > 0 && (
        <p className={`mt-4 ${noteBox}`}>
          Có {duplicates.size} tài khoản trùng tên trong lớp này. App không tự xoá, hãy kiểm tra rồi quyết định.
        </p>
      )}

      {students.length === 0 ? (
        <p className="mt-4 text-stone-600">Lớp chưa có học sinh.</p>
      ) : (
        <ul className={`mt-4 ${listCard}`}>
          {students.map(([id, student]) => (
            <li key={id} className="py-3 md:flex md:items-center md:justify-between md:gap-4">
              <div className="min-w-0">
                <p className="font-medium">
                  {student.name}
                  {student.englishName && <span className="font-normal text-stone-600"> ({student.englishName})</span>}
                  {duplicates.has(id) && (
                    <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-sm text-amber-900">Trùng tên</span>
                  )}
                </p>
                <p className="text-sm text-stone-600">
                  {student.username}
                  {student.phone && ` · ${student.phone}`}
                </p>
              </div>
              <div className="-ml-3 flex flex-wrap md:ml-0 md:shrink-0">
                <button type="button" onClick={() => setDialog({ type: 'edit-student', id, student })} className={quietButton}>
                  Sửa
                </button>
                <button
                  type="button"
                  onClick={() => setDialog({ type: 'reset-password', id, student })}
                  className={quietButton}
                >
                  Đặt lại mật khẩu
                </button>
                <button
                  type="button"
                  onClick={() => setDialog({ type: 'delete-student', id, student })}
                  className={`${quietButton} text-brand-dark!`}
                >
                  Xoá
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {dialog?.type === 'edit-class' && <ClassForm db={db} roster={roster} classId={classId} onClose={close} />}
      {dialog?.type === 'delete-class' && (
        <ConfirmDialog
          title="Xoá lớp?"
          confirmLabel="Xoá lớp"
          onClose={close}
          onConfirm={async () => {
            const error = await deleteEmptyClass(db, classId)
            if (!error) void navigate(CLASSES_PATH, { replace: true })
            return error
          }}
        >
          <p>
            Lớp <b>{schoolClass.name}</b> và lịch học của lớp sẽ bị xoá hẳn.
          </p>
        </ConfirmDialog>
      )}
      {dialog?.type === 'add-student' && (
        <StudentForm db={db} roster={roster} classId={classId} onClose={close} />
      )}
      {dialog?.type === 'paste' && (
        <ImportDialog db={db} roster={roster} source="paste" defaultClassId={classId} onClose={close} />
      )}
      {dialog?.type === 'edit-student' && selected && (
        <StudentForm db={db} roster={roster} classId={classId} studentId={dialog.id} onClose={close} />
      )}
      {dialog?.type === 'reset-password' && selected && (
        <ConfirmDialog
          title="Đặt lại mật khẩu?"
          confirmLabel={`Đặt về ${DEFAULT_PASSWORD}`}
          doneMessage={`Xong. ${selected.name} đăng nhập bằng ${selected.username}, mật khẩu ${DEFAULT_PASSWORD}.`}
          onClose={close}
          onConfirm={() => resetPassword(auth, dialog.id)}
        >
          <p>
            Mật khẩu của <b>{selected.name}</b> ({selected.username}) sẽ thành {DEFAULT_PASSWORD}. Em sẽ phải đăng nhập
            lại trên các máy đang dùng.
          </p>
        </ConfirmDialog>
      )}
      {dialog?.type === 'delete-student' && selected && (
        <ConfirmDialog
          title="Xoá học sinh?"
          confirmLabel="Xoá"
          onClose={close}
          onConfirm={() => softDeleteStudent(db, dialog.id, selected)}
        >
          <p>
            <b>{selected.name}</b> ({selected.username}) sẽ không vào app được nữa.
          </p>
          <p>Hồ sơ được giữ trong mục "Học sinh mới / nghỉ học".</p>
        </ConfirmDialog>
      )}
    </>
  )
}
