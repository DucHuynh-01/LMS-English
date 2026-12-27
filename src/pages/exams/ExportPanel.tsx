import { useEffect, useMemo, useRef, useState } from 'react'
import { primaryButton, secondaryButton, inputClass, noteBox } from '../../components/ui'
import { buildPaper, downloadWord, layoutPaper, printDocument, printPaper } from '../../lib/examDoc'
import type { Section } from '../../lib/types'

const MIN_SIZE = 10.5
const MAX_SIZE = 14
const A4_WIDTH_PX = 794
const A4_HEIGHT_PX = 1137

interface ExportPanelProps {
  title: string
  minutes: number
  fileName: string
  sections: Section[]
  defaultPages: number
}

export function ExportPanel({ title, minutes, fileName, sections, defaultPages }: ExportPanelProps) {
  const [pages, setPages] = useState(defaultPages)
  /** Trống = tự chọn cỡ chữ cho vừa số trang */
  const [manual, setManual] = useState<number>()
  const [includeExtras, setIncludeExtras] = useState(false)
  const [width, setWidth] = useState(0)
  const box = useRef<HTMLDivElement>(null)

  const paper = useMemo(() => buildPaper({ title, minutes }, sections), [title, minutes, sections])
  const layout = useMemo(
    () => layoutPaper(paper, { target: pages, size: manual, includeExtras }),
    [paper, pages, manual, includeExtras],
  )

  useEffect(() => {
    if (!box.current) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry?.contentRect.width ?? 0))
    observer.observe(box.current)
    return () => observer.disconnect()
  }, [])

  const size = Math.min(MAX_SIZE, Math.max(MIN_SIZE, manual ?? layout.size))
  const scale = width / A4_WIDTH_PX
  const fits = layout.questionPages === pages

  return (
    <section className="rounded-xl border border-stone-200 bg-white p-4 shadow-xs sm:p-5">
      <h2 className="text-lg font-bold">In và xuất file</h2>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <label className="block font-medium">
          Số trang đề
          <select value={pages} onChange={(e) => setPages(Number(e.target.value))} className={inputClass}>
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>
                {n} trang
              </option>
            ))}
          </select>
        </label>
        <label className="block font-medium">
          Cỡ chữ: {manual ?? layout.size}pt {manual === undefined && '(tự chọn)'}
          <input
            type="range"
            min={MIN_SIZE}
            max={MAX_SIZE}
            step={0.25}
            value={size}
            onChange={(e) => setManual(Number(e.target.value))}
            className="mt-1 block h-11 w-full accent-brand"
          />
        </label>
      </div>
      {manual !== undefined && (
        <button type="button" onClick={() => setManual(undefined)} className={`${secondaryButton} mt-2`}>
          Tự chọn cỡ cho vừa {pages} trang
        </button>
      )}
      <label className="mt-2 flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          checked={includeExtras}
          onChange={(e) => setIncludeExtras(e.target.checked)}
          className="size-5 min-h-0 shrink-0 accent-brand"
        />
        <span>PDF kèm trang Speaking và đáp án</span>
      </label>

      <p role="status" data-pages={layout.questionPages} className="mt-2 font-medium">
        Đề: {layout.questionPages} trang, cỡ {layout.size}pt
      </p>
      {!fits && (
        <p className={`mt-2 ${noteBox}`}>
          Chưa vừa {pages} trang. {manual === undefined ? 'Hãy đổi số trang hoặc bớt câu.' : 'Hãy kéo lại cỡ chữ.'}
        </p>
      )}
      {manual === undefined && layout.size < MIN_SIZE && (
        <p className={`mt-2 ${noteBox}`}>Chữ nhỏ hơn 10,5pt, nên tăng số trang.</p>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => printPaper(layout, fileName)} className={primaryButton}>
          In / Lưu PDF
        </button>
        <button type="button" onClick={() => downloadWord(paper, size, fileName)} className={secondaryButton}>
          Tải Word (.doc)
        </button>
      </div>
      <p className="mt-2 text-sm text-stone-600">
        Để lưu PDF, ở hộp thoại in chọn máy in "Save as PDF". Word có thể ngắt trang lệch một chút so với PDF.
      </p>

      <div ref={box} className="mt-3 max-h-[32rem] overflow-y-auto rounded-lg border border-stone-300 bg-stone-300">
        <div style={{ height: layout.pages.length * A4_HEIGHT_PX * scale, overflow: 'hidden' }}>
          <iframe
            title="Xem trước bản in"
            srcDoc={printDocument(layout, fileName)}
            scrolling="no"
            style={{
              width: A4_WIDTH_PX,
              height: layout.pages.length * A4_HEIGHT_PX,
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
              border: 0,
            }}
          />
        </div>
      </div>
    </section>
  )
}
