import type { Database } from 'firebase/database'
import { useState, type FormEvent } from 'react'
import { Modal } from '../../components/Modal'
import { errorBox, inputClass, noteBox, primaryButton, secondaryButton } from '../../components/ui'
import { createStudent } from '../../lib/accounts'
import { DEFAULT_PASSWORD } from '../../lib/constants'
import { nameKey } from '../../lib/names'
import { updateStudent } from '../../lib/roster'
import { cleanPhone } from '../../lib/studentImport'
import type { Roster } from '../../lib/types'
import { sortedClasses, takenUsernames } from './rosterView'

interface StudentFormProps {
  db: Database
  roster: Roster
  /** Lớp chọn sẵn khi thêm em mới */
  classId: string
  /** Có thì sửa em này, không có thì tạo tài khoản mới */
  studentId?: string
  onClose: () => void
}

export function StudentForm({ db, roster, classId: startClassId, studentId, onClose }: StudentFormProps) {
  const current = studentId ? roster.students[studentId] : undefined
  const [name, setName] = useState(current?.name ?? '')
  const [englishName, setEnglishName] = useState(current?.englishName ?? '')
  const [classId, setClassId] = useState(current?.classId ?? startClassId)
  const [phone, setPhone] = useState(current?.phone ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [created, setCreated] = useState<{ name: string; username: string } | null>(null)

  const cleanName = name.replace(/\s+/g, ' ').trim()
  const sameName = Object.entries(roster.students).filter(
    ([id, student]) =>
      id !== studentId && student.classId === classId && cleanName && nameKey(student.name) === nameKey(cleanName),
  )

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!cleanName) return setError('Hãy nhập họ tên.')
    const input = { name: cleanName, englishName: englishName.trim(), classId, phone: cleanPhone(phone) }

    setBusy(true)
    setError('')
    if (studentId) {
      const message = await updateStudent(db, studentId, input)
      setBusy(false)
      if (message) setError(message)
      else onClose()
      return
    }

    const result = await createStudent(db, input, takenUsernames(roster))
    setBusy(false)
    if (result.ok) setCreated({ name: cleanName, username: result.username })
    else setError(result.error)
  }

  function addAnother() {
    setCreated(null)
    setName('')
    setEnglishName('')
    setPhone('')
  }

  if (created) {
    return (
      <Modal title="Đã tạo tài khoản" onClose={onClose}>
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
          <dt className="text-stone-600">Họ tên</dt>
          <dd className="font-medium">{created.name}</dd>
          <dt className="text-stone-600">Tên đăng nhập</dt>
          <dd className="font-medium">{created.username}</dd>
          <dt className="text-stone-600">Mật khẩu</dt>
          <dd className="font-medium">{DEFAULT_PASSWORD}</dd>
        </dl>
        <button type="button" onClick={addAnother} className={`${secondaryButton} mt-6`}>
          Thêm em nữa
        </button>
      </Modal>
    )
  }

  return (
    <Modal title={studentId ? 'Sửa học sinh' : 'Thêm học sinh'} onClose={onClose} locked={busy}>
      <form onSubmit={(event) => void handleSubmit(event)} className="mt-4 space-y-4">
        <label className="block font-medium">
          Họ tên
          <input
            required
            maxLength={100}
            autoComplete="off"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={inputClass}
          />
        </label>
        {sameName.length > 0 && (
          <p role="status" className={noteBox}>
            Lớp này đã có em cùng tên ({sameName.map(([, student]) => student.username).join(', ')}). Chỉ lưu nếu
            đây là em khác.
          </p>
        )}
        <label className="block font-medium">
          Tên tiếng Anh
          <input
            maxLength={100}
            autoComplete="off"
            value={englishName}
            onChange={(event) => setEnglishName(event.target.value)}
            className={inputClass}
          />
        </label>
        <label className="block font-medium">
          Lớp
          <select value={classId} onChange={(event) => setClassId(event.target.value)} className={inputClass}>
            {sortedClasses(roster).map(([id, item]) => (
              <option key={id} value={id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block font-medium">
          Số điện thoại của học sinh
          <input
            type="tel"
            inputMode="tel"
            maxLength={20}
            autoComplete="off"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            className={inputClass}
          />
        </label>
        <p className="text-sm text-stone-600">
          {current
            ? `Tên đăng nhập: ${current.username} (không đổi được)`
            : `App tự tạo tên đăng nhập, mật khẩu là ${DEFAULT_PASSWORD}.`}
        </p>

        {error && (
          <p role="alert" className={errorBox}>
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className={`${primaryButton} w-full`}>
          {busy ? 'Đang lưu…' : studentId ? 'Lưu' : 'Tạo tài khoản'}
        </button>
      </form>
    </Modal>
  )
}
