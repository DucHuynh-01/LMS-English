import { dateCell, parseTable } from './studentImport'
import type { ImportCell, ImportTable } from './types'

/** Mã định dạng "ngày ngắn" có sẵn của Excel: thứ tự ngày/tháng tuỳ máy, ở Việt Nam là ngày trước. */
const LOCALE_DATE_FORMAT_ID = 14

export type ExcelResult = { ok: true; table: ImportTable; sheetNote: string } | { ok: false; error: string }

/** Đọc file .xlsx ngay trên máy, không gửi file đi đâu. */
export async function readStudentExcel(file: File): Promise<ExcelResult> {
  if (!/\.xlsx$/i.test(file.name)) {
    return {
      ok: false,
      error: 'Chỉ đọc được file .xlsx. Mở file bằng Excel, chọn File > Save As > Excel Workbook (.xlsx).',
    }
  }

  try {
    const { default: readXlsxFile } = await import('read-excel-file/browser')
    const sheets = await readXlsxFile(file, { detailed: true })

    for (const { sheet, cells } of sheets) {
      const rows = cells.map((row) =>
        Array.from(row, (cell): ImportCell => {
          const value = cell?.value
          if (value === undefined || value === null) return { text: '' }
          if (value instanceof Date) {
            return dateCell(value, cell.formatId === LOCALE_DATE_FORMAT_ID ? '' : cell.format)
          }
          return { text: String(value).trim() }
        }),
      )
      const table = parseTable(rows)
      if (table) {
        const sheetNote = sheets.length > 1 ? `File có ${sheets.length} sheet, chỉ đọc sheet "${sheet}".` : ''
        return { ok: true, table, sheetNote }
      }
    }
    return { ok: false, error: 'Không thấy cột "Họ tên" trong file.' }
  } catch {
    return { ok: false, error: 'Không đọc được file này. Hãy mở bằng Excel, lưu lại rồi thử lại.' }
  }
}
