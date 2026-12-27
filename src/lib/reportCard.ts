/** Vẽ phiếu báo cáo tháng lên canvas cỡ A4 (150 dpi), dùng chung cho xem trước, ảnh PNG và PDF. */
import { formatScore, monthLabel, reportSkills } from './report'
import type { ReportFacts } from './types'

export const CARD_WIDTH = 1240
export const CARD_HEIGHT = 1754

export const CENTER_NAME = 'Ms Jenny English'
export const SLOGAN = 'Tiếng Anh không khó'

const BRAND = '#DC2626'
const BRAND_SOFT = '#FEF2F2'
const INK = '#1C1917'
const MUTED = '#57534E'
const FONT = "'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
const MARGIN = 90

/** Logo giống biểu tượng của app (public/favicon.svg), khung 32×32 */
const LOGO_PATH = 'M19 7v12.5a4.5 4.5 0 0 1-9 0'

export interface CardData {
  studentName: string
  englishName?: string
  className: string
  facts: ReportFacts
  comment: string
}

function font(size: number, weight = 400): string {
  return `${weight} ${size}px ${FONT}`
}

/** Thu nhỏ chữ cho vừa bề ngang */
function fitFont(ctx: CanvasRenderingContext2D, text: string, size: number, weight: number, width: number): void {
  let current = size
  ctx.font = font(current, weight)
  while (current > 20 && ctx.measureText(text).width > width) {
    current -= 2
    ctx.font = font(current, weight)
  }
}

/** Ngắt dòng theo từ */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = []
  for (const paragraph of text.split('\n')) {
    let line = ''
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word
      if (line && ctx.measureText(next).width > width) {
        lines.push(line)
        line = word
      } else line = next
    }
    lines.push(line)
  }
  return lines
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

function drawLogo(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  ctx.fillStyle = '#FFFFFF'
  roundRect(ctx, x, y, size, size, size * 0.22)
  ctx.fill()
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size / 32, size / 32)
  ctx.strokeStyle = BRAND
  ctx.lineWidth = 3.5
  ctx.lineCap = 'round'
  ctx.stroke(new Path2D(LOGO_PATH))
  ctx.restore()
}

export function drawCard(canvas: HTMLCanvasElement, data: CardData): void {
  canvas.width = CARD_WIDTH
  canvas.height = CARD_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const inner = CARD_WIDTH - MARGIN * 2
  ctx.textBaseline = 'alphabetic'

  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT)

  // Đầu phiếu: logo, tên trung tâm, khẩu hiệu
  ctx.fillStyle = BRAND
  ctx.fillRect(0, 0, CARD_WIDTH, 250)
  drawLogo(ctx, MARGIN, 65, 120)
  ctx.fillStyle = '#FFFFFF'
  ctx.textAlign = 'left'
  ctx.font = font(64, 700)
  ctx.fillText(CENTER_NAME, MARGIN + 150, 132)
  ctx.font = font(36)
  ctx.fillText(SLOGAN, MARGIN + 150, 186)

  // Tiêu đề
  ctx.textAlign = 'center'
  ctx.fillStyle = INK
  ctx.font = font(52, 700)
  ctx.fillText('PHIẾU BÁO CÁO HỌC TẬP', CARD_WIDTH / 2, 360)
  ctx.fillStyle = BRAND
  ctx.font = font(38, 600)
  ctx.fillText(`Tháng ${monthLabel(data.facts.month)}`, CARD_WIDTH / 2, 418)

  // Thông tin học sinh
  ctx.fillStyle = BRAND_SOFT
  roundRect(ctx, MARGIN, 470, inner, 210, 24)
  ctx.fill()
  ctx.textAlign = 'left'
  ctx.fillStyle = INK
  const name = data.englishName ? `${data.studentName} (${data.englishName})` : data.studentName
  fitFont(ctx, name, 46, 700, inner - 80)
  ctx.fillText(name, MARGIN + 40, 545)
  ctx.font = font(36)
  ctx.fillStyle = MUTED
  const className = `Lớp: ${data.className}`
  fitFont(ctx, className, 36, 400, inner - 80)
  ctx.fillText(className, MARGIN + 40, 603)
  ctx.font = font(34)
  const work = `Bài đã nộp: ${data.facts.submitted}${data.facts.missed ? ` · Quá hạn chưa nộp: ${data.facts.missed}` : ''}`
  ctx.fillText(work, MARGIN + 40, 652)

  // Kỹ năng
  ctx.fillStyle = INK
  ctx.font = font(40, 700)
  ctx.fillText('Kết quả kỹ năng (thang 10)', MARGIN, 770)
  const barX = MARGIN + 210
  const barWidth = inner - 210 - 190
  reportSkills.forEach(({ skill, label }, index) => {
    const y = 830 + index * 115
    const score = data.facts.skills[skill]
    ctx.textAlign = 'left'
    ctx.fillStyle = INK
    ctx.font = font(40, 600)
    ctx.fillText(label, MARGIN, y + 36)
    ctx.fillStyle = '#F5F5F4'
    roundRect(ctx, barX, y, barWidth, 48, 24)
    ctx.fill()
    if (score !== null && score > 0) {
      ctx.fillStyle = BRAND
      roundRect(ctx, barX, y, Math.max(48, (barWidth * score) / 10), 48, 24)
      ctx.fill()
    }
    ctx.textAlign = 'right'
    if (score === null) {
      ctx.fillStyle = MUTED
      ctx.font = font(30)
      ctx.fillText('Chưa có bài', CARD_WIDTH - MARGIN, y + 35)
    } else {
      ctx.fillStyle = INK
      ctx.font = font(46, 700)
      ctx.fillText(formatScore(score), CARD_WIDTH - MARGIN, y + 40)
    }
  })

  // Nhận xét
  const boxTop = 1210
  const boxHeight = 400
  ctx.textAlign = 'left'
  ctx.fillStyle = INK
  ctx.font = font(40, 700)
  ctx.fillText('Nhận xét của giáo viên', MARGIN, boxTop - 24)
  ctx.strokeStyle = '#E7E5E4'
  ctx.lineWidth = 3
  roundRect(ctx, MARGIN, boxTop, inner, boxHeight, 24)
  ctx.stroke()
  const comment = data.comment.trim()
  let size = 36
  let lines: string[] = []
  // Nhận xét dài thì thu nhỏ chữ cho vừa khung.
  for (; size >= 22; size -= 2) {
    ctx.font = font(size)
    lines = wrap(ctx, comment, inner - 80)
    if (lines.length * size * 1.5 <= boxHeight - 60) break
  }
  ctx.fillStyle = comment ? INK : MUTED
  if (!comment) lines = ['(Chưa có nhận xét)']
  ctx.save()
  roundRect(ctx, MARGIN, boxTop, inner, boxHeight, 24)
  ctx.clip()
  lines.forEach((line, index) => ctx.fillText(line, MARGIN + 40, boxTop + 40 + size + index * size * 1.5))
  ctx.restore()

  // Chân phiếu
  ctx.textAlign = 'center'
  ctx.fillStyle = MUTED
  ctx.font = font(28)
  ctx.fillText(`${CENTER_NAME} · ${SLOGAN}`, CARD_WIDTH / 2, CARD_HEIGHT - 60)
}

/** Tên file không dấu: "03-nguyen-minh-anh" */
export function cardFileName(index: number, name: string, plain: (text: string) => string): string {
  return `${String(index + 1).padStart(2, '0')}-${plain(name).replace(/\s+/g, '-') || 'hoc-sinh'}`
}
