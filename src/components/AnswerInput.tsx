import { isChoice } from '../lib/lesson'
import type { Question, Skill } from '../lib/types'
import { Marked } from './QuestionText'
import { inputClass } from './ui'

interface AnswerInputProps {
  question: Question
  skill: Skill
  value: string
  onChange: (value: string) => void
}

/** Tắt tự sửa và gợi ý của bàn phím, để điện thoại không làm bài hộ */
const plainTyping = { autoComplete: 'off', autoCorrect: 'off', autoCapitalize: 'none', spellCheck: false } as const

export function AnswerInput({ question, skill, value, onChange }: AnswerInputProps) {
  if (isChoice(skill)) {
    return (
      <div role="radiogroup" aria-label="Lựa chọn" className="space-y-2">
        {(question.options ?? []).map((option, index) => (
          <label
            key={option}
            className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 ${
              value === option ? 'border-brand bg-brand-soft' : 'border-stone-300 bg-white hover:bg-stone-50'
            }`}
          >
            <input
              type="radio"
              name={question.id}
              checked={value === option}
              onChange={() => onChange(option)}
              className="size-5 min-h-0 shrink-0 accent-brand"
            />
            <span>
              {String.fromCharCode(65 + index)}. <Marked text={option} />
            </span>
          </label>
        ))}
      </div>
    )
  }
  if (skill === 'ordering') return <OrderingInput words={question.words ?? []} value={value} onChange={onChange} />
  if (skill === 'fill') {
    return (
      <label className="block font-medium">
        Từ cần điền
        <input
          {...plainTyping}
          maxLength={100}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={inputClass}
        />
      </label>
    )
  }
  return (
    <label className="block font-medium">
      Câu trả lời
      <textarea
        {...plainTyping}
        rows={3}
        maxLength={500}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`${inputClass} py-2`}
      />
    </label>
  )
}

/** Bấm từ để xếp vào câu, bấm lại từ đã xếp để lấy ra. */
function OrderingInput({ words, value, onChange }: { words: string[]; value: string; onChange: (value: string) => void }) {
  const chosen = value ? value.split(' ') : []
  // Một từ có thể xuất hiện hai lần nên đánh dấu theo vị trí.
  const used = new Set<number>()
  for (const word of chosen) {
    const index = words.findIndex((item, i) => item === word && !used.has(i))
    if (index >= 0) used.add(index)
  }
  const chip = 'min-w-11 rounded-lg border px-3 font-medium'

  return (
    <div>
      <div
        aria-label="Câu của em"
        className="flex min-h-14 flex-wrap items-center gap-2 rounded-lg border-2 border-dashed border-stone-300 p-2"
      >
        {chosen.length === 0 && <span className="text-stone-600">Bấm các từ bên dưới theo thứ tự đúng</span>}
        {chosen.map((word, index) => (
          <button
            key={index}
            type="button"
            aria-label={`Bỏ từ ${word}`}
            onClick={() => onChange(chosen.filter((_, i) => i !== index).join(' '))}
            className={`${chip} border-brand bg-brand-soft text-brand-dark`}
          >
            {word}
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {words.map((word, index) => (
          <button
            key={index}
            type="button"
            disabled={used.has(index)}
            onClick={() => onChange([...chosen, word].join(' '))}
            className={`${chip} border-stone-300 bg-white disabled:opacity-30`}
          >
            {word}
          </button>
        ))}
      </div>
    </div>
  )
}
