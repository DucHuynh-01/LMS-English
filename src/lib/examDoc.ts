/** Dàn đề ra trang giấy: xuất Word, và chia trang A4 để in PDF đúng số trang. */
import { flatSections, isChoice } from './lesson'
import type { Question, Section } from './types'

export interface PaperInfo {
  title: string
  minutes: number
}

interface Block {
  html: string
  /** Tiêu đề, không để rơi ở cuối trang một mình */
  keepNext?: boolean
}

export interface Paper {
  /** Phần đề phát cho học sinh */
  questions: Block[]
  /** Mỗi nhóm bắt đầu ở trang mới: Speaking, rồi đáp án */
  extras: Block[][]
}

const escape = (text: string) =>
  text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string)

/** "c[a]t" → chữ a gạch chân */
const marked = (text: string) => escape(text).replace(/\[([^\]]+)\]/g, '<u>$1</u>')

const letter = (index: number) => String.fromCharCode(65 + index)

const line = '.'.repeat(90)

function optionTable(options: string[]): string {
  const longest = Math.max(...options.map((option) => option.length))
  const columns = longest <= 14 ? options.length : longest <= 34 ? 2 : 1
  const rows: string[] = []
  for (let i = 0; i < options.length; i += columns) {
    const cells = options
      .slice(i, i + columns)
      .map((option, j) => `<td width="${Math.floor(100 / columns)}%">${letter(i + j)}. ${marked(option)}</td>`)
    rows.push(`<tr>${cells.join('')}</tr>`)
  }
  return `<table class="opt" width="100%">${rows.join('')}</table>`
}

function questionBlock(question: Question, section: Section, number: number): Block {
  const head = `<b>${number}.</b> `
  if (isChoice(section.skill)) {
    // Câu ngữ âm chung một lời dặn nên chỉ in các lựa chọn.
    const prompt = section.skill === 'phonetics' ? '' : escape(question.prompt)
    return { html: `<div class="q"><p class="stem">${head}${prompt}</p>${optionTable(question.options ?? [])}</div>` }
  }
  if (section.skill === 'ordering') {
    return {
      html: `<div class="q"><p class="stem">${head}${(question.words ?? []).map(escape).join(' / ')}</p><p>→ ${line}</p></div>`,
    }
  }
  return { html: `<div class="q"><p class="stem">${head}${escape(question.prompt)}</p><p>→ ${line}</p></div>` }
}

export function buildPaper(info: PaperInfo, sections: Section[]): Paper {
  const questions: Block[] = [
    {
      html: `<div class="q center"><p><b>TRUNG TÂM TIẾNG ANH MS JENNY ENGLISH</b></p><p><b>${escape(info.title)}</b></p><p><i>Thời gian làm bài: ${info.minutes} phút</i></p><p>Họ và tên: ${'.'.repeat(45)} Lớp: ${'.'.repeat(12)}</p></div>`,
    },
  ]
  const speaking: Block[] = []
  const key: Block[] = [{ html: '<div class="q center"><p><b>ĐÁP ÁN (chỉ dành cho giáo viên)</b></p></div>', keepNext: true }]
  const transcripts: Block[] = []

  let number = 0
  let part = ''
  for (const section of flatSections(sections)) {
    if (section.skill === 'speaking') {
      speaking.push({ html: `<div class="q"><p><b>${escape(section.part ?? 'SPEAKING')}</b></p></div>`, keepNext: true })
      for (const [index, question] of section.questions.entries()) {
        const sample = question.answer ? `<p><i>Gợi ý: ${escape(question.answer)}</i></p>` : ''
        speaking.push({ html: `<div class="q"><p><b>${index + 1}.</b> ${escape(question.prompt)}</p>${sample}</div>` })
      }
      continue
    }
    if (section.part && section.part !== part) {
      part = section.part
      questions.push({ html: `<div class="q"><p><b>${escape(part)}</b></p></div>`, keepNext: true })
    }
    questions.push({ html: `<div class="q"><p><b><i>${escape(section.instruction)}</i></b></p></div>`, keepNext: true })
    for (const [index, paragraph] of (section.passage?.split(/\n+/) ?? []).entries()) {
      questions.push({ html: `<div class="q passage"><p>${escape(paragraph)}</p></div>`, keepNext: index === 0 })
    }
    const answers: string[] = []
    for (const question of section.questions) {
      number++
      questions.push(questionBlock(question, section, number))
      const at = question.options?.indexOf(question.answer) ?? -1
      answers.push(`<b>${number}.</b>&nbsp;${at >= 0 ? `${letter(at)}.&nbsp;` : ''}${marked(question.answer)}`)
      if (question.audioText) transcripts.push({ html: `<div class="q"><p><b>${number}.</b> ${escape(question.audioText)}</p></div>` })
    }
    const short = isChoice(section.skill)
    key.push({ html: `<div class="q"><p>${answers.join(short ? ' &nbsp;&nbsp; ' : '<br>')}</p></div>` })
  }

  if (transcripts.length) {
    key.push({ html: '<div class="q"><p><b>Lời băng phần nghe</b></p></div>', keepNext: true }, ...transcripts)
  }
  return { questions, extras: [speaking, key].filter((group) => group.length) }
}

const bodyCss = (size: number, spacing: number) => `
  body { font-family: 'Times New Roman', serif; font-size: ${size}pt; line-height: ${spacing}; color: #000; margin: 0; }
  p { margin: 0; }
  .q { padding: 0 0 0.45em; }
  .center { text-align: center; }
  .passage p { text-align: justify; text-indent: 1.5em; }
  table.opt { border-collapse: collapse; }
  table.opt td { padding: 0 6pt 0 14pt; vertical-align: top; }
`

/** File .doc: HTML mà Word mở được, có ngắt trang cứng trước Speaking và đáp án. */
export function wordDocument(paper: Paper, size: number): string {
  const pageBreak = '<br clear="all" style="mso-special-character:line-break;page-break-before:always">'
  const groups = [paper.questions, ...paper.extras].map((blocks) => blocks.map((block) => block.html).join(''))
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View></w:WordDocument></xml><![endif]-->
<style>
  @page WordSection1 { size: 595.3pt 841.9pt; margin: 40pt 42pt 40pt 42pt; }
  div.WordSection1 { page: WordSection1; }
  ${bodyCss(size, 1.2)}
  p, li { mso-margin-top-alt: 0; mso-margin-bottom-alt: 0; }
  div.q { margin-bottom: 4pt; }
  /* Word: giữ câu hỏi cùng trang với các lựa chọn */
  p.stem { page-break-after: avoid; }
</style></head>
<body><div class="WordSection1">${groups.join(pageBreak)}</div></body></html>`
}

export function downloadWord(paper: Paper, size: number, name: string): void {
  const blob = new Blob(['\ufeff', wordDocument(paper, size)], { type: 'application/msword' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = `${name}.doc`
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 5000)
}

/* ---------- Chia trang để in PDF ---------- */

const PX_PER_MM = 96 / 25.4
const CONTENT_WIDTH_MM = 180
const CONTENT_HEIGHT_PX = 267 * PX_PER_MM

export interface Layout {
  pages: string[]
  /** Số trang phần đề */
  questionPages: number
  size: number
  spacing: number
}

function paginate(doc: Document, groups: Block[][], size: number, spacing: number): string[][] {
  doc.head.innerHTML = `<style>${bodyCss(size, spacing)} #m { width: ${CONTENT_WIDTH_MM}mm; } .q { display: flow-root; }</style>`
  return groups.map((blocks) => {
    doc.body.innerHTML = `<div id="m">${blocks.map((block) => block.html).join('')}</div>`
    const heights = [...(doc.getElementById('m')?.children ?? [])].map((el) => el.getBoundingClientRect().height)
    const pages: string[] = []
    let html = ''
    let used = 0
    for (let i = 0; i < blocks.length; ) {
      // Gom tiêu đề với khối ngay sau nó.
      let end = i
      while (blocks[end]?.keepNext && end + 1 < blocks.length) end++
      const height = heights.slice(i, end + 1).reduce((sum, value) => sum + value, 0)
      if (used && used + height > CONTENT_HEIGHT_PX) {
        pages.push(html)
        html = ''
        used = 0
      }
      for (; i <= end; i++) html += blocks[i]?.html ?? ''
      used += height
    }
    if (html) pages.push(html)
    return pages
  })
}

function hiddenFrame(): HTMLIFrameElement {
  const frame = document.createElement('iframe')
  frame.setAttribute('aria-hidden', 'true')
  frame.tabIndex = -1
  frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0;visibility:hidden'
  document.body.append(frame)
  return frame
}

export interface LayoutOptions {
  /** Số trang muốn ép phần đề vào */
  target: number
  /** Trống = tự chọn cỡ chữ cho vừa `target` trang */
  size?: number
  includeExtras: boolean
}

export function layoutPaper(paper: Paper, { target, size, includeExtras }: LayoutOptions): Layout {
  const frame = hiddenFrame()
  const doc = frame.contentDocument as Document
  // Bản in ở chế độ chuẩn nên lúc đo cũng phải vậy, nếu không cỡ chữ trong bảng bị đo sai.
  doc.open()
  doc.write('<!doctype html><html><head></head><body></body></html>')
  doc.close()
  try {
    const count = (s: number, spacing: number) => paginate(doc, [paper.questions], s, spacing)[0]?.length ?? 0
    let chosen = size ?? 14
    let spacing = 1.2
    if (size === undefined) {
      while (chosen > 8 && count(chosen, spacing) > target) chosen -= 0.25
      // Cỡ lớn nhất mà vẫn thiếu trang thì giãn dòng.
      while (spacing < 2 && count(chosen, spacing) < target) spacing = Math.round((spacing + 0.05) * 100) / 100
      while (spacing > 1.2 && count(chosen, spacing) > target) spacing = Math.round((spacing - 0.05) * 100) / 100
    }
    const groups = paginate(doc, [paper.questions, ...(includeExtras ? paper.extras : [])], chosen, spacing)
    return { pages: groups.flat(), questionPages: groups[0]?.length ?? 0, size: chosen, spacing }
  } finally {
    frame.remove()
  }
}

export function printDocument(layout: Layout, title: string): string {
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${escape(title)}</title><style>
  @page { size: A4; margin: 0; }
  ${bodyCss(layout.size, layout.spacing)}
  .q { display: flow-root; }
  .page { box-sizing: border-box; width: 210mm; height: 296.6mm; padding: 14mm 15mm; overflow: hidden; background: #fff; break-after: page; }
  .page:last-child { break-after: auto; }
  @media screen { body { background: #d6d3d1; } .page { margin-bottom: 4mm; } }
</style></head><body>${layout.pages.map((page) => `<div class="page">${page}</div>`).join('')}</body></html>`
}

/** Mở hộp thoại in. Chọn "Save as PDF" để được file đúng số trang. */
export function printPaper(layout: Layout, title: string): void {
  const frame = hiddenFrame()
  frame.onload = () => {
    const view = frame.contentWindow
    if (!view) return
    view.onafterprint = () => frame.remove()
    view.focus()
    view.print()
  }
  frame.srcdoc = printDocument(layout, title)
}
