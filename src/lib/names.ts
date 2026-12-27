import type { Student } from './types'

/** Bỏ dấu tiếng Việt, về chữ thường, mọi ký tự lạ thành khoảng trắng. */
export function plainText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** Khoá so trùng tên: không phân biệt hoa thường và khoảng trắng, nhưng phân biệt dấu. */
export function nameKey(name: string): string {
  return name.normalize('NFC').toLocaleLowerCase('vi').replace(/\s+/g, ' ').trim()
}

/** Tên đăng nhập gốc: hai chữ cuối của họ tên, không dấu ("Nguyễn Minh Anh" → "minhanh"). */
function usernameBase(name: string): string {
  const words = plainText(name).split(' ').filter(Boolean)
  const short = words.slice(-2).join('')
  const base = short.length >= 3 ? short : words.join('')
  return (base.length >= 3 ? base : `hs${base}`).slice(0, 24).padEnd(3, '0')
}

/** Lần lượt minhanh, minhanh2, minhanh3… bỏ qua tên đã có người dùng. */
export function* usernameCandidates(name: string, taken: ReadonlySet<string>): Generator<string> {
  const base = usernameBase(name)
  for (let number = 1; ; number++) {
    const username = number === 1 ? base : `${base}${number}`
    if (!taken.has(username)) yield username
  }
}

/** Xếp theo tên gọi (chữ cuối) rồi đến cả họ tên, như sổ lớp. */
export function compareNames(a: string, b: string): number {
  const last = (name: string) => name.trim().split(/\s+/).at(-1) ?? ''
  return last(a).localeCompare(last(b), 'vi') || a.localeCompare(b, 'vi')
}

/** Id các học sinh trùng tên với em khác trong cùng lớp */
export function findDuplicates(students: Record<string, Student>): Set<string> {
  const groups = new Map<string, string[]>()
  for (const [id, student] of Object.entries(students)) {
    const key = `${student.classId}/${nameKey(student.name)}`
    groups.set(key, [...(groups.get(key) ?? []), id])
  }
  return new Set([...groups.values()].filter((ids) => ids.length > 1).flat())
}
