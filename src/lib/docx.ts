/** Đọc chữ trong file .docx ngay trên máy, không gửi file đi đâu. File .docx là một file ZIP chứa XML. */
import type { WordLine } from './types'

export type DocxResult = { ok: true; lines: WordLine[] } | { ok: false; error: string }

export async function readDocx(file: File): Promise<DocxResult> {
  if (!/\.docx$/i.test(file.name)) {
    return {
      ok: false,
      error: 'Chỉ đọc được file .docx. Mở file bằng Word, chọn File > Save As > Word Document (.docx).',
    }
  }
  try {
    const parts = await unzip(await file.arrayBuffer(), ['word/document.xml', 'word/numbering.xml'])
    const body = parts['word/document.xml']
    if (!body) throw new Error('document.xml')
    return { ok: true, lines: readLines(parseXml(body), readNumbering(parts['word/numbering.xml'])) }
  } catch {
    return { ok: false, error: 'Không đọc được file này. Hãy mở bằng Word, bỏ mật khẩu (nếu có), lưu lại rồi thử lại.' }
  }
}

/* ---------- ZIP ---------- */

async function unzip(buffer: ArrayBuffer, wanted: string[]): Promise<Record<string, string>> {
  const view = new DataView(buffer)
  // Bảng mục lục của ZIP nằm ở cuối file.
  let end = buffer.byteLength - 22
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0) throw new Error('zip')

  const result: Record<string, string> = {}
  let at = view.getUint32(end + 16, true)
  for (let count = view.getUint16(end + 10, true); count > 0; count--) {
    const nameLength = view.getUint16(at + 28, true)
    const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength))
    if (wanted.includes(name)) {
      const deflated = view.getUint16(at + 10, true) === 8
      const size = view.getUint32(at + 20, true)
      const local = view.getUint32(at + 42, true)
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true)
      const data = new Blob([new Uint8Array(buffer, start, size)])
      const stream = deflated ? data.stream().pipeThrough(new DecompressionStream('deflate-raw')) : data.stream()
      result[name] = await new Response(stream).text()
    }
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true)
  }
  return result
}

/* ---------- XML ---------- */

function parseXml(text: string): Document {
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length) throw new Error('xml')
  return doc
}

const child = (element: Element | undefined, name: string): Element | undefined =>
  element && [...element.children].find((item) => item.localName === name)

const attr = (element: Element | undefined, name: string): string =>
  element?.getAttributeNS(element.namespaceURI, name) ?? ''

const byName = (root: Document | Element, name: string): Element[] => [...root.getElementsByTagNameNS('*', name)]

/* ---------- Số thứ tự tự động của Word (chữ "A." hay "Câu 1:" không nằm trong phần chữ) ---------- */

interface ListLevel {
  start: number
  format: string
  text: string
}

interface ListNumber {
  abstractId: string
  levels: Map<string, ListLevel>
  restarts: Map<string, number>
}

function readNumbering(xml: string | undefined): Map<string, ListNumber> {
  const numbers = new Map<string, ListNumber>()
  if (!xml) return numbers
  const doc = parseXml(xml)
  const abstracts = new Map(
    byName(doc, 'abstractNum').map((item) => [
      attr(item, 'abstractNumId'),
      new Map(
        [...item.children]
          .filter((level) => level.localName === 'lvl')
          .map((level): [string, ListLevel] => [
            attr(level, 'ilvl'),
            {
              start: Number(attr(child(level, 'start'), 'val') || 1),
              format: attr(child(level, 'numFmt'), 'val'),
              text: attr(child(level, 'lvlText'), 'val'),
            },
          ]),
      ),
    ]),
  )
  for (const item of byName(doc, 'num')) {
    const abstractId = attr(child(item, 'abstractNumId'), 'val')
    const restarts = new Map<string, number>()
    for (const override of [...item.children].filter((entry) => entry.localName === 'lvlOverride')) {
      const start = attr(child(override, 'startOverride'), 'val')
      if (start) restarts.set(attr(override, 'ilvl'), Number(start))
    }
    numbers.set(attr(item, 'numId'), { abstractId, levels: abstracts.get(abstractId) ?? new Map(), restarts })
  }
  return numbers
}

function formatNumber(value: number, format: string): string {
  if (format === 'upperLetter' || format === 'lowerLetter') {
    const letter = String.fromCharCode(65 + ((value - 1) % 26)).repeat(Math.ceil(value / 26))
    return format === 'upperLetter' ? letter : letter.toLowerCase()
  }
  if (format === 'upperRoman' || format === 'lowerRoman') {
    const signs: [number, string][] = [[50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]
    let rest = value
    let roman = ''
    for (const [amount, sign] of signs) {
      while (rest >= amount) {
        roman += sign
        rest -= amount
      }
    }
    return format === 'upperRoman' ? roman : roman.toLowerCase()
  }
  return String(value)
}

/** Trả hàm tính nhãn tự động của từng đoạn, gọi lần lượt theo thứ tự trong file. */
function labeller(numbers: Map<string, ListNumber>) {
  const counters = new Map<string, number[]>()
  const seen = new Set<string>()
  return (paragraph: Element): string => {
    const numPr = child(child(paragraph, 'pPr'), 'numPr')
    const numId = attr(child(numPr, 'numId'), 'val')
    const list = numbers.get(numId)
    if (!list) return ''
    const depth = Number(attr(child(numPr, 'ilvl'), 'val') || 0)
    const values = counters.get(list.abstractId) ?? []
    counters.set(list.abstractId, values)
    if (!seen.has(numId)) {
      seen.add(numId)
      for (const [level, start] of list.restarts) values[Number(level)] = start - 1
    }
    const level = list.levels.get(String(depth))
    if (!level || level.format === 'bullet' || level.format === 'none') return ''
    values[depth] = (values[depth] ?? level.start - 1) + 1
    values.length = depth + 1
    return level.text.replace(/%(\d)/g, (_, digit: string) => {
      const index = Number(digit) - 1
      const source = list.levels.get(String(index))
      return formatNumber(values[index] ?? source?.start ?? 1, source?.format ?? 'decimal')
    })
  }
}

/* ---------- Từng dòng chữ ---------- */

function readLines(doc: Document, numbers: Map<string, ListNumber>): WordLine[] {
  const labelOf = labeller(numbers)
  const lines: WordLine[] = []

  for (const paragraph of byName(doc, 'p')) {
    // Khung chữ được Word ghi hai lần; bỏ bản dự phòng. `a:p` là chữ trong hình vẽ.
    if (inFallback(paragraph) || !paragraph.namespaceURI?.includes('wordprocessingml')) continue

    let line: WordLine = { text: '', under: [], image: false }
    const add = (text: string, under = false) => {
      line.text += text
      for (let i = 0; i < text.length; i++) line.under.push(under)
    }
    const breakLine = () => {
      lines.push(line)
      line = { text: '', under: [], image: false }
    }

    const readRun = (run: Element) => {
      const underline = attr(child(child(run, 'rPr'), 'u'), 'val')
      const under = underline !== '' && underline !== 'none'
      let text = ''
      const flush = () => {
        // Khoảng trắng gạch chân là chỗ trống để điền.
        if (under && /^\s+$/.test(text) && (text.length > 2 || text.includes('\t'))) add('____')
        else add(text.normalize('NFC'), under)
        text = ''
      }
      for (const item of run.children) {
        if (item.localName === 't') text += item.textContent ?? ''
        else if (item.localName === 'tab') text += '\t'
        else if (item.localName === 'noBreakHyphen') text += '-'
        else if (item.localName === 'br' || item.localName === 'cr') {
          flush()
          breakLine()
        } else if (byName(item, 'blip').length || byName(item, 'imagedata').length) line.image = true
      }
      flush()
    }

    const walk = (element: Element) => {
      for (const item of element.children) {
        if (item.localName === 'r') readRun(item)
        else if (item.localName === 'oMath' || item.localName === 'oMathPara') line.image = true
        // Gồm liên kết, chữ thêm khi theo dõi sửa đổi…; bỏ chữ đã xoá và khung chữ lồng bên trong.
        else if (!['pPr', 'del', 'moveFrom', 'p'].includes(item.localName)) walk(item)
      }
    }

    const label = labelOf(paragraph)
    if (label) add(`${label} `)
    walk(paragraph)
    breakLine()
  }
  return lines
}

function inFallback(element: Element): boolean {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (parent.localName === 'Fallback') return true
  }
  return false
}
