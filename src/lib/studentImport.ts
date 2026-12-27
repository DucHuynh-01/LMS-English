import { plainText } from './names'
import type { ImportCell, ImportRow, ImportTable } from './types'

const HEADER_SEARCH_ROWS = 15

const PARENT = /\b(phu huynh|ph|bo|me|ba|cha|ong|parents?|mother|father|mom|dad|gia dinh|giam ho|nguoi than)\b/
const PHONE = /\b(sdt|dt|so dt|dien thoai|di dong|phone|mobile|zalo)\b/
const NAME = /^(ho (va )?ten( (day du|hoc sinh|hs|hoc vien))?|ten( (hoc sinh|hs|hoc vien))?|hoc sinh|hoc vien|(full |student )?name)$/
const FAMILY_NAME = /^ho( (dem|lot|va dem|va ten dem|ten dem|va ten lot))?$/
const ENGLISH_NAME = /^(ten (tieng )?anh|english name)$/
const CLASS = /^(lop( hoc)?|ten lop|class)$/

const EMPTY: ImportCell = { text: '' }

/**
 * Excel tự biến "9.3" hoặc "9/3" thành ngày. Đổi ngược về "9.3".
 * Định dạng ghi rõ tháng trước ngày thì theo đúng thứ tự đang hiện trên Excel.
 */
export function dateCell(date: Date, format = ''): ImportCell {
  const day = date.getUTCDate()
  const month = date.getUTCMonth() + 1
  // Bỏ phần [$-409] và chữ trong ngoặc kép trước khi xem thứ tự ngày tháng.
  const order = format.toLowerCase().replace(/\[[^\]]*\]|"[^"]*"/g, '')
  const monthFirst = /^[^dm]*m{1,2}[^dm]+d/.test(order)
  const [first, second] = monthFirst ? [month, day] : [day, month]
  return {
    text: `${first}.${second}`,
    date: { shown: `${first}/${second}`, swapped: `${second}.${first}` },
  }
}

/** Đổi ngày ↔ tháng của ô ngày, khi giáo viên thấy app đọc ngược. */
export function swapDateCell(cell: ImportCell): ImportCell {
  if (!cell.date) return cell
  const [first, second] = cell.date.swapped.split('.')
  return {
    text: cell.date.swapped,
    date: { shown: `${first}/${second}`, swapped: cell.text },
  }
}

/** Chỉ giữ chữ số; thêm lại số 0 đầu mà Excel hay làm mất, đổi 84 thành 0. */
export function cleanPhone(text: string): string {
  const digits = text.replace(/\D/g, '')
  if (/^84\d{9}$/.test(digits)) return `0${digits.slice(2)}`
  if (/^[1-9]\d{8}$/.test(digits)) return `0${digits}`
  return digits.slice(0, 20)
}

interface Columns {
  headerRow: number
  name: number
  familyName: number
  englishName: number
  className: number
  phone: number
  parentColumns: string[]
  ignoredColumns: string[]
}

function findColumns(rows: ImportCell[][]): Columns | null {
  for (const [headerRow, row] of rows.slice(0, HEADER_SEARCH_ROWS).entries()) {
    const columns: Columns = {
      headerRow,
      name: -1,
      familyName: -1,
      englishName: -1,
      className: -1,
      phone: -1,
      parentColumns: [],
      ignoredColumns: [],
    }
    for (const [index, { text }] of row.entries()) {
      const key = plainText(text)
      if (!key) continue
      // Xét cột phụ huynh trước tiên để không bao giờ lấy nhầm.
      if (PARENT.test(key)) columns.parentColumns.push(text)
      else if (columns.englishName < 0 && ENGLISH_NAME.test(key)) columns.englishName = index
      else if (columns.name < 0 && NAME.test(key)) columns.name = index
      else if (columns.familyName < 0 && FAMILY_NAME.test(key)) columns.familyName = index
      else if (columns.className < 0 && CLASS.test(key)) columns.className = index
      else if (columns.phone < 0 && PHONE.test(key)) columns.phone = index
      else if (!/^(stt|tt|so tt|no)$/.test(key)) columns.ignoredColumns.push(text)
    }
    if (columns.name >= 0) return columns
  }
  return null
}

/** Đọc bảng có dòng tiêu đề. `null` nếu không thấy cột Họ tên. */
export function parseTable(rows: ImportCell[][]): ImportTable | null {
  const columns = findColumns(rows)
  if (!columns) return null

  const result: ImportRow[] = []
  for (const [index, row] of rows.entries()) {
    if (index <= columns.headerRow) continue
    const cell = (column: number) => row[column] ?? EMPTY
    const familyName = cell(columns.familyName).text
    const givenName = cell(columns.name)
    const name = familyName ? { text: `${familyName} ${givenName.text}`.trim() } : givenName
    const className = cell(columns.className)
    const phone = cleanPhone(cell(columns.phone).text)
    if (!name.text && !className.text && !phone) continue
    result.push({ line: index + 1, name, className, phone, englishName: cell(columns.englishName).text })
  }
  return { rows: result, parentColumns: columns.parentColumns, ignoredColumns: columns.ignoredColumns }
}

/** Đọc danh sách dán vào: chép từ Excel, hoặc mỗi dòng "Họ tên, SĐT". */
export function parsePasted(text: string): ImportTable {
  const rows = text
    .split(/\r?\n/)
    .map((line) => line.split(line.includes('\t') ? '\t' : /[,;]/).map((part) => ({ text: part.trim() })))

  const table = parseTable(rows)
  if (table) return table

  const result: ImportRow[] = []
  for (const [index, row] of rows.entries()) {
    const values = row.map((cell) => cell.text).filter(Boolean)
    // Bỏ số thứ tự ở đầu dòng: "1", "1." hoặc "1) Nguyễn Văn A"
    if (values.length > 1 && /^\d{1,3}[.)]?$/.test(values[0] ?? '')) values.shift()
    const name = (values.shift() ?? '').replace(/^\d{1,3}[.)]\s*/, '')
    const phones = values.map(cleanPhone).filter((value) => /^0\d{9}$/.test(value))
    if (!name && !phones.length) continue
    result.push({
      line: index + 1,
      name: { text: name },
      className: EMPTY,
      englishName: '',
      // Có từ hai số trở lên thì không biết số nào của học sinh nên không lưu số nào.
      phone: phones.length === 1 ? (phones[0] ?? '') : '',
    })
  }
  return { rows: result, parentColumns: [], ignoredColumns: [] }
}
