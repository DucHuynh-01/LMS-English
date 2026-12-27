import type { Database } from 'firebase/database'
import { useEffect, useState, type ChangeEvent } from 'react'
import { Modal } from '../../components/Modal'
import { errorBox, inputClass, noteBox, primaryButton, secondaryButton } from '../../components/ui'
import { createStudent } from '../../lib/accounts'
import { DEFAULT_PASSWORD } from '../../lib/constants'
import { readStudentExcel } from '../../lib/excel'
import { nameKey } from '../../lib/names'
import { createEmptyClasses, newClassId } from '../../lib/roster'
import { parsePasted, swapDateCell } from '../../lib/studentImport'
import type { ImportTable, NewStudent, Roster } from '../../lib/types'
import { sortedClasses, takenUsernames } from './rosterView'

interface ImportDialogProps {
  db: Database
  roster: Roster
  source: 'excel' | 'paste'
  /** Lớp dùng cho các dòng không ghi lớp */
  defaultClassId?: string
  onClose: () => void
}

interface Job extends NewStudent {
  line: number
  className: string
}

interface Created {
  name: string
  className: string
  username: string
}

interface Failure {
  line: number
  name: string
  error: string
}

const NEW_CLASS = 'new'

export function ImportDialog({ db, roster, source, defaultClassId = '', onClose }: ImportDialogProps) {
  const [table, setTable] = useState<ImportTable | null>(null)
  const [sheetNote, setSheetNote] = useState('')
  const [pasted, setPasted] = useState('')
  const [error, setError] = useState('')

  const [fallbackClassId, setFallbackClassId] = useState(defaultClassId)
  /** Tên lớp lạ trong file → id lớp có sẵn, hoặc NEW_CLASS */
  const [classChoices, setClassChoices] = useState<Record<string, string>>({})
  /** Dòng giáo viên tự tick hoặc bỏ tick */
  const [ticks, setTicks] = useState<Record<number, boolean>>({})

  const [running, setRunning] = useState(false)
  const [total, setTotal] = useState(0)
  const [created, setCreated] = useState<Created[]>([])
  const [failures, setFailures] = useState<Failure[]>([])
  const [waiting, setWaiting] = useState<Job[]>([])
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!running) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [running])

  const classes = sortedClasses(roster)
  const classIdByName = new Map(classes.map(([id, item]) => [nameKey(item.name), id]))

  async function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setError('')
    const result = await readStudentExcel(file)
    if (!result.ok) return setError(result.error)
    if (!result.table.rows.length) return setError('File không có học sinh nào.')
    setTable(result.table)
    setSheetNote(result.sheetNote)
  }

  function readPasted() {
    const result = parsePasted(pasted)
    if (!result.rows.length) return setError('Chưa có học sinh nào trong danh sách dán.')
    setError('')
    setTable(result)
  }

  /** Mỗi dòng sẽ vào lớp nào, có trùng tên không, có được chọn không */
  function planRows(rows: ImportTable['rows']) {
    const seen = new Set(
      Object.values(roster.students).map((student) => `${student.classId}/${nameKey(student.name)}`),
    )
    return rows.map((row) => {
      const name = row.name.text.replace(/\s+/g, ' ').trim().slice(0, 100)
      const className = row.className.text.replace(/\s+/g, ' ').trim().slice(0, 50)
      const classKey = nameKey(className)
      const target = className
        ? (classIdByName.get(classKey) ?? classChoices[classKey] ?? NEW_CLASS)
        : fallbackClassId
      const problem = !name ? 'Thiếu họ tên' : !target ? 'Chưa có lớp' : ''
      const place = `${target === NEW_CLASS ? `new:${classKey}` : target}/${nameKey(name)}`
      const duplicate = !problem && seen.has(place)
      if (!problem) seen.add(place)
      return {
        ...row,
        name,
        rawName: row.name,
        classKey,
        target,
        targetName: target === NEW_CLASS ? className : (roster.classes[target]?.name ?? ''),
        problem,
        duplicate,
        // Trùng tên thì để giáo viên tự tick nếu đúng là em khác.
        selected: !problem && (ticks[row.line] ?? !duplicate),
      }
    })
  }

  function swapDate(shown: string) {
    setTable(
      (old) =>
        old && {
          ...old,
          rows: old.rows.map((row) =>
            row.className.date?.shown === shown ? { ...row, className: swapDateCell(row.className) } : row,
          ),
        },
    )
  }

  async function run(jobs: Job[]) {
    setRunning(true)
    setWaiting([])
    const taken = takenUsernames(roster)
    for (const { username } of created) taken.add(username)

    for (const [index, job] of jobs.entries()) {
      const result = await createStudent(db, job, taken)
      if (result.ok) {
        setCreated((old) => [...old, { name: job.name, className: job.className, username: result.username }])
        continue
      }
      setFailures((old) => [...old, { line: job.line, name: job.name, error: result.error }])
      if (result.stop) {
        setWaiting(jobs.slice(index + 1))
        break
      }
    }
    setRunning(false)
  }

  async function start() {
    if (!table) return
    const selected = planRows(table.rows).filter((row) => row.selected)

    const newIds = new Map<string, string>()
    const newNames = new Map<string, string>()
    for (const row of selected) {
      if (row.target !== NEW_CLASS || newIds.has(row.classKey)) continue
      const id = newClassId(db)
      newIds.set(row.classKey, id)
      newNames.set(id, row.targetName)
    }

    setError('')
    setRunning(true)
    setTotal(selected.length)
    if (newNames.size) {
      const message = await createEmptyClasses(db, newNames)
      if (message) {
        setRunning(false)
        setTotal(0)
        return setError(message)
      }
    }
    await run(
      selected.map((row) => ({
        line: row.line,
        name: row.name,
        englishName: row.englishName.slice(0, 100),
        phone: row.phone,
        className: row.targetName,
        classId: row.target === NEW_CLASS ? (newIds.get(row.classKey) ?? '') : row.target,
      })),
    )
  }

  async function copyAccounts() {
    const lines = created.map((item) => [item.name, item.className, item.username, DEFAULT_PASSWORD].join('\t'))
    try {
      await navigator.clipboard.writeText(['Họ tên\tLớp\tTên đăng nhập\tMật khẩu', ...lines].join('\n'))
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  const title = source === 'excel' ? 'Nhập Excel' : 'Dán danh sách'

  // Bước 3: đang tạo hoặc đã tạo xong
  if (total > 0) {
    return (
      <Modal title={title} onClose={onClose} locked={running}>
        <p role="status" className="mt-3 font-medium">
          {running
            ? `Đang tạo ${created.length + failures.length}/${total}. Đừng đóng trang này.`
            : `Đã tạo ${created.length}/${total} tài khoản.`}
        </p>
        <progress
          max={total}
          value={created.length + failures.length}
          aria-label="Tiến độ tạo tài khoản"
          className="mt-3 h-2 w-full accent-brand"
        />

        {failures.length > 0 && (
          <ul role="alert" className={`mt-4 space-y-1 ${errorBox}`}>
            {failures.map((item) => (
              <li key={`${item.line}-${item.name}`}>
                Dòng {item.line}, {item.name}: {item.error}
              </li>
            ))}
          </ul>
        )}
        {!running && waiting.length > 0 && (
          <button type="button" onClick={() => void run(waiting)} className={`${primaryButton} mt-4`}>
            Tạo tiếp {waiting.length} em còn lại
          </button>
        )}

        {created.length > 0 && (
          <>
            <ul className="mt-4 divide-y divide-stone-200 border-y border-stone-200">
              {created.map((item) => (
                <li key={item.username} className="flex flex-wrap justify-between gap-x-4 py-2">
                  <span>
                    {item.name} <span className="text-stone-600">· {item.className}</span>
                  </span>
                  <span className="font-medium">{item.username}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-sm text-stone-600">Mật khẩu của tất cả là {DEFAULT_PASSWORD}.</p>
            <button
              type="button"
              onClick={() => void copyAccounts()}
              disabled={running}
              className={`${secondaryButton} mt-3`}
            >
              {copied ? 'Đã chép' : 'Chép danh sách tài khoản'}
            </button>
          </>
        )}
      </Modal>
    )
  }

  // Bước 1: chọn file hoặc dán
  if (!table) {
    return (
      <Modal title={title} onClose={onClose}>
        {source === 'excel' ? (
          <div className="mt-4 space-y-4">
            <p className="text-stone-600">
              File .xlsx có dòng tiêu đề với các cột <b>Họ tên</b>, <b>Lớp</b>, <b>SĐT</b>. Cột số điện thoại phụ
              huynh sẽ bị bỏ qua, không lưu.
            </p>
            <label className="block font-medium">
              Chọn file Excel
              <input
                type="file"
                accept=".xlsx"
                onChange={(event) => void chooseFile(event)}
                className={`${inputClass} py-2`}
              />
            </label>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <label className="block font-medium">
              Mỗi dòng một em: họ tên, hoặc họ tên và SĐT cách nhau bằng dấu phẩy. Chép thẳng từ Excel cũng được.
              <textarea
                rows={8}
                value={pasted}
                onChange={(event) => setPasted(event.target.value)}
                placeholder={'Nguyễn Minh Anh, 0912345678\nTrần Gia Bảo'}
                className={`${inputClass} py-2`}
              />
            </label>
            <button type="button" onClick={readPasted} className={`${primaryButton} w-full`}>
              Xem trước
            </button>
          </div>
        )}
        {error && (
          <p role="alert" className={`mt-4 ${errorBox}`}>
            {error}
          </p>
        )}
      </Modal>
    )
  }

  // Bước 2: xem trước
  const rows = planRows(table.rows)
  const selectedCount = rows.filter((row) => row.selected).length
  const duplicateCount = rows.filter((row) => row.duplicate).length
  const noClassCount = rows.filter((row) => row.name && !row.className.text).length

  const unknownClasses = new Map<string, string>()
  const dates = new Map<string, { cell: ImportTable['rows'][number]['className']; lines: number[] }>()
  for (const row of rows) {
    if (row.classKey && !classIdByName.has(row.classKey)) unknownClasses.set(row.classKey, row.className.text)
    const { date } = row.className
    if (date) {
      const group = dates.get(date.shown) ?? { cell: row.className, lines: [] }
      group.lines.push(row.line)
      dates.set(date.shown, group)
    }
  }
  const nameDates = rows.filter((row) => row.rawName.date)

  return (
    <Modal title={title} onClose={onClose} locked={running}>
      <div className="mt-3 space-y-3">
        {sheetNote && <p className={noteBox}>{sheetNote}</p>}
        {table.parentColumns.length > 0 && (
          <p className={noteBox}>Đã bỏ qua, không lưu cột phụ huynh: {table.parentColumns.join(', ')}.</p>
        )}
        {table.ignoredColumns.length > 0 && (
          <p className={noteBox}>Cột không dùng đến: {table.ignoredColumns.join(', ')}.</p>
        )}

        {[...dates].map(([shown, { cell, lines }]) => (
          <div key={shown} className={noteBox}>
            <p>
              <b>Hãy kiểm lại:</b> Excel đã đổi lớp thành ngày {shown}, app đổi ngược thành <b>{cell.text}</b> (dòng{' '}
              {lines.join(', ')}).
            </p>
            {cell.date && cell.date.swapped !== cell.text && (
              <button type="button" onClick={() => swapDate(shown)} className="font-semibold underline">
                Sai, phải là {cell.date.swapped}
              </button>
            )}
          </div>
        ))}
        {nameDates.map((row) => (
          <p key={row.line} className={noteBox}>
            <b>Hãy kiểm lại:</b> ô họ tên ở dòng {row.line} đang là ngày, app đọc thành {row.name}.
          </p>
        ))}

        {duplicateCount > 0 && (
          <p className={noteBox}>
            {duplicateCount} em trùng tên trong cùng lớp nên chưa được chọn. Tick vào nếu đúng là em khác.
          </p>
        )}

        {[...unknownClasses].map(([key, name]) => (
          <label key={key} className="block font-medium">
            Lớp "{name}" chưa có trong app
            <select
              value={classChoices[key] ?? NEW_CLASS}
              onChange={(event) => setClassChoices((old) => ({ ...old, [key]: event.target.value }))}
              className={inputClass}
            >
              <option value={NEW_CLASS}>Tạo lớp mới "{name}"</option>
              {classes.map(([id, item]) => (
                <option key={id} value={id}>
                  Đưa vào lớp {item.name}
                </option>
              ))}
            </select>
          </label>
        ))}

        {noClassCount > 0 && (
          <label className="block font-medium">
            Lớp cho {noClassCount} em không ghi lớp
            <select
              value={fallbackClassId}
              onChange={(event) => setFallbackClassId(event.target.value)}
              className={inputClass}
            >
              <option value="">Chọn lớp</option>
              {classes.map(([id, item]) => (
                <option key={id} value={id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <ul className="mt-4 divide-y divide-stone-200 border-y border-stone-200">
        {rows.map((row) => (
          <li key={row.line}>
            <label className="flex min-h-11 items-center gap-3 py-2">
              <input
                type="checkbox"
                checked={row.selected}
                disabled={Boolean(row.problem)}
                onChange={(event) => setTicks((old) => ({ ...old, [row.line]: event.target.checked }))}
                className="size-5 min-h-0 shrink-0 accent-brand"
              />
              <span className="min-w-0">
                <span className="font-medium">{row.name || `Dòng ${row.line}`}</span>
                {row.targetName && <span className="text-stone-600"> · {row.targetName}</span>}
                {row.phone && <span className="text-stone-600"> · {row.phone}</span>}
                {row.duplicate && <span className="text-amber-800"> · Trùng tên</span>}
                {row.problem && <span className="text-brand-dark"> · {row.problem}</span>}
              </span>
            </label>
          </li>
        ))}
      </ul>

      {error && (
        <p role="alert" className={`mt-4 ${errorBox}`}>
          {error}
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void start()}
          disabled={!selectedCount || running}
          className={primaryButton}
        >
          {running ? 'Đang chuẩn bị…' : `Tạo ${selectedCount} tài khoản`}
        </button>
        <button
          type="button"
          onClick={() => {
            setTable(null)
            setTicks({})
            setClassChoices({})
            setError('')
          }}
          disabled={running}
          className={secondaryButton}
        >
          {source === 'excel' ? 'Chọn file khác' : 'Sửa danh sách'}
        </button>
      </div>
    </Modal>
  )
}
