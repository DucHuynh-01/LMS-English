import { useState, type FormEvent } from 'react'
import { replaceQuestion } from '../lib/compose'
import type { FirebaseServices } from '../lib/firebase'
import { flatSections, hasAcceptable, isChoice, mapSections, skillLabels } from '../lib/lesson'
import { createAudio, playAudio, unlockAudio } from '../lib/tts'
import type { LessonPlan, Level, Question, Section, VoiceName } from '../lib/types'
import { ListenButton } from './ListenButton'
import { Marked } from './QuestionText'
import { errorBox, inputClass, listCard, noteBox, primaryButton, quietButton, secondaryButton } from './ui'

interface PlanEditorProps {
  services: FirebaseServices
  plan: LessonPlan
  level: Level
  context: string
  onChange: (plan: LessonPlan) => void
  /** Lời nhắc hiện ở từng câu, khoá là id câu */
  notes?: Record<string, string>
  /** Bài nhập từ Word: cho xoá câu, không có nút Đổi câu bằng AI */
  imported?: boolean
}

export function PlanEditor({ services, plan, level, context, onChange, notes, imported }: PlanEditorProps) {
  const [editing, setEditing] = useState('')
  const [busy, setBusy] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})

  const sections = flatSections(plan.sections)
  let number = 0

  const changeSection = (id: string, change: (section: Section) => Section) =>
    onChange({ ...plan, sections: mapSections(plan.sections, (s) => (s.id === id ? change(s) : s)) })

  const changeQuestion = (section: Section, question: Question) =>
    changeSection(section.id, (old) => ({
      ...old,
      questions: old.questions.map((item) => (item.id === question.id ? question : item)),
    }))

  /** Bỏ một câu; phần không còn câu nào thì bỏ luôn. */
  const remove = (id: string) =>
    onChange({
      ...plan,
      sections: mapSections(plan.sections, (section) => ({
        ...section,
        questions: section.questions.filter((item) => item.id !== id),
      })).filter((section) => section.questions.length || section.sections?.length),
    })

  const setError = (id: string, message: string) => setErrors((old) => ({ ...old, [id]: message }))

  async function swap(section: Section, question: Question) {
    setBusy(question.id)
    setError(question.id, '')
    try {
      const fresh = await replaceQuestion(services.auth, plan, section, question, level, context)
      changeSection(section.id, (old) => ({
        ...old,
        questions: old.questions.map((item) => (item.id === question.id ? fresh : item)),
      }))
    } catch (error) {
      setError(question.id, error instanceof Error ? error.message : 'Chưa đổi được câu.')
    }
    setBusy('')
  }

  async function readByAi(section: Section, question: Question, voice: VoiceName) {
    unlockAudio()
    setBusy(question.id)
    setError(question.id, '')
    const result = await createAudio(services.auth, services.db, question.audioText ?? '', voice)
    setBusy('')
    if (!result.ok) return setError(question.id, result.error)
    changeQuestion(section, { ...question, voice })
    await playAudio(result.audio)
  }

  return (
    <div className="space-y-8">
      {sections.map((section, index) => (
        <section key={section.id}>
          {section.part && section.part !== sections[index - 1]?.part && (
            <h3 className="mb-2 text-lg font-bold text-brand-dark">{section.part}</h3>
          )}
          <h4 className="font-bold">
            {skillLabels[section.skill]} ({section.questions.length} câu)
          </h4>
          <p className="text-stone-600 italic">{section.instruction}</p>

          {section.skill === 'reading' && (
            <label className="mt-2 block font-medium">
              Bài đọc
              {/* Chỉ lưu khi rời ô: lưu từng phím thì dấu cách cuối bị cắt mất. */}
              <textarea
                key={section.passage}
                rows={6}
                defaultValue={section.passage}
                disabled={busy !== ''}
                onBlur={(event) => {
                  const passage = event.target.value.trim()
                  if (!passage) event.target.value = section.passage ?? ''
                  else if (passage !== section.passage) changeSection(section.id, (old) => ({ ...old, passage }))
                }}
                className={`${inputClass} py-2`}
              />
            </label>
          )}

          <ol className={`mt-3 ${listCard}`}>
            {section.questions.map((question) => {
              number++
              const voice: VoiceName = question.voice === 'Puck' ? 'Puck' : 'Kore'
              return (
                <li key={question.id} data-question className="py-3">
                  {editing === question.id ? (
                    <QuestionForm
                      section={section}
                      question={question}
                      onCancel={() => setEditing('')}
                      onSave={(next) => {
                        changeQuestion(section, next)
                        setEditing('')
                      }}
                    />
                  ) : (
                    <>
                      <p className="break-words">
                        <b>{number}.</b> <Marked text={question.prompt} />{question.words?.join(' / ')}
                      </p>
                      {question.options && (
                        <ul className="mt-1 grid gap-x-4 sm:grid-cols-2">
                          {question.options.map((option, i) => (
                            <li
                              key={i}
                              className={option === question.answer ? 'font-semibold text-emerald-800' : ''}
                            >
                              {String.fromCharCode(65 + i)}. <Marked text={option} />
                              {option === question.answer && ' ✓'}
                            </li>
                          ))}
                        </ul>
                      )}
                      {!question.options && question.answer && (
                        <p className="mt-1 text-emerald-800">Đáp án: {question.answer}</p>
                      )}
                      {question.acceptable && (
                        <p className="text-sm text-emerald-800">Cũng đúng: {question.acceptable.join('; ')}</p>
                      )}
                      {question.audioText !== undefined && (
                        <div className="mt-2 rounded-lg bg-stone-50 p-2">
                          <p className="text-sm text-stone-600">Lời băng: {question.audioText}</p>
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <ListenButton auth={services.auth} text={question.audioText} voice={question.voice} />
                            <button
                              type="button"
                              disabled={busy !== ''}
                              onClick={() => void readByAi(section, question, voice)}
                              className={secondaryButton}
                            >
                              AI đọc
                            </button>
                            <button
                              type="button"
                              disabled={busy !== ''}
                              onClick={() =>
                                changeQuestion(section, { ...question, voice: voice === 'Kore' ? 'Puck' : 'Kore' })
                              }
                              className={quietButton}
                            >
                              Đổi giọng ({voice === 'Kore' ? 'đang nữ' : 'đang nam'})
                            </button>
                            <button
                              type="button"
                              aria-pressed={question.voice === 'device'}
                              disabled={busy !== ''}
                              onClick={() => changeQuestion(section, { ...question, voice: 'device' })}
                              className={`${quietButton} aria-pressed:bg-brand-soft aria-pressed:text-brand-dark`}
                            >
                              Dùng giọng máy
                            </button>
                          </div>
                        </div>
                      )}
                      <div className="mt-2 flex flex-wrap gap-2">
                        {!imported && (
                          <button
                            type="button"
                            disabled={busy !== ''}
                            onClick={() => void swap(section, question)}
                            className={secondaryButton}
                          >
                            {busy === question.id ? 'Đang làm…' : 'Đổi câu'}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy !== ''}
                          onClick={() => setEditing(question.id)}
                          className={quietButton}
                        >
                          Sửa
                        </button>
                        {imported && (
                          <button
                            type="button"
                            disabled={busy !== ''}
                            onClick={() => remove(question.id)}
                            className={quietButton}
                          >
                            Xoá câu
                          </button>
                        )}
                      </div>
                      {notes?.[question.id] && <p className={`mt-2 ${noteBox}`}>{notes[question.id]}</p>}
                    </>
                  )}
                  {errors[question.id] && (
                    <p role="alert" className={`mt-2 ${errorBox}`}>
                      {errors[question.id]}
                    </p>
                  )}
                </li>
              )
            })}
          </ol>
          {section.skill === 'speaking' && (
            <p className="mt-2 text-sm text-stone-600">Phần Nói chỉ in ra giấy, không giao làm trực tuyến.</p>
          )}
        </section>
      ))}
    </div>
  )
}

interface QuestionFormProps {
  section: Section
  question: Question
  onSave: (question: Question) => void
  onCancel: () => void
}

function QuestionForm({ section, question, onSave, onCancel }: QuestionFormProps) {
  const choice = isChoice(section.skill)
  const [prompt, setPrompt] = useState(question.prompt)
  const [options, setOptions] = useState((question.options ?? []).join('\n'))
  const [answer, setAnswer] = useState(question.answer)
  const [audioText, setAudioText] = useState(question.audioText ?? '')
  const [acceptable, setAcceptable] = useState((question.acceptable ?? []).join('\n'))
  const [error, setError] = useState('')

  const optionList = options
    .split('\n')
    .map((option) => option.trim())
    .filter(Boolean)

  function submit(event: FormEvent) {
    event.preventDefault()
    const next: Question = { ...question, prompt: prompt.trim(), answer: answer.trim() }
    if (choice) {
      if (optionList.length < 2 || new Set(optionList).size !== optionList.length) {
        return setError('Cần ít nhất 2 lựa chọn khác nhau, mỗi dòng một lựa chọn.')
      }
      if (!optionList.includes(next.answer)) return setError('Hãy chọn đáp án trong các lựa chọn.')
      next.options = optionList
    } else if (!next.answer && section.skill !== 'speaking') {
      return setError('Hãy nhập đáp án.')
    }
    if (section.skill === 'fill' && !next.prompt.includes('__')) return setError('Câu hỏi cần có chỗ trống, gõ ____.')
    if (hasAcceptable(section.skill)) {
      const others = acceptable
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
      if (others.length) next.acceptable = others
      else delete next.acceptable
    }
    if (section.skill === 'ordering' && next.answer !== question.answer) {
      next.words = next.answer
        .replace(/[.?!]+$/, '')
        .split(/\s+/)
        .sort(() => Math.random() - 0.5)
    }
    if (section.skill === 'listening') {
      if (!audioText.trim()) return setError('Hãy nhập lời băng.')
      next.audioText = audioText.trim()
    }
    // Đã sửa tay thì dẫn chứng cũ không còn đúng.
    delete next.evidence
    onSave(next)
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <label className="block font-medium">
        Câu hỏi
        <textarea rows={2} value={prompt} onChange={(e) => setPrompt(e.target.value)} className={`${inputClass} py-2`} />
      </label>
      {choice ? (
        <>
          <label className="block font-medium">
            Lựa chọn (mỗi dòng một)
            <textarea rows={4} value={options} onChange={(e) => setOptions(e.target.value)} className={`${inputClass} py-2`} />
          </label>
          <label className="block font-medium">
            Đáp án
            <select value={answer} onChange={(e) => setAnswer(e.target.value)} className={inputClass}>
              <option value="">Chọn đáp án</option>
              {[...new Set(optionList)].map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
        </>
      ) : (
        <label className="block font-medium">
          Đáp án
          <input value={answer} onChange={(e) => setAnswer(e.target.value)} className={inputClass} />
        </label>
      )}
      {hasAcceptable(section.skill) && (
        <label className="block font-medium">
          Đáp án khác cũng đúng (mỗi dòng một)
          <textarea
            rows={3}
            value={acceptable}
            onChange={(e) => setAcceptable(e.target.value)}
            className={`${inputClass} py-2`}
          />
        </label>
      )}
      {section.skill === 'listening' && (
        <label className="block font-medium">
          Lời băng
          <textarea rows={3} value={audioText} onChange={(e) => setAudioText(e.target.value)} className={`${inputClass} py-2`} />
        </label>
      )}
      {error && (
        <p role="alert" className={errorBox}>
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" className={primaryButton}>
          Lưu câu
        </button>
        <button type="button" onClick={onCancel} className={secondaryButton}>
          Huỷ
        </button>
      </div>
    </form>
  )
}
