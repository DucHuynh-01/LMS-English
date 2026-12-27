import { Marked } from '../../components/QuestionText'
import { card, listCard, noteBox } from '../../components/ui'
import { allQuestions } from '../../lib/lesson'
import type { Assignment, Submission } from '../../lib/types'

/** Điểm và các câu sai, chỉ có sau khi nộp. */
export function ResultView({ assignment, submission }: { assignment: Assignment; submission: Submission }) {
  const questions = allQuestions(assignment.sections)
  const items = Object.values(submission.items ?? [])
  const wrong = items.filter((item) => !item.correct)

  return (
    <>
      <div className={`mt-2 ${card}`}>
        <h1 className="text-2xl font-bold">{assignment.title}</h1>
        <p className="mt-4 text-5xl font-bold text-brand">
          {submission.score}
          <span className="text-2xl text-stone-600"> / 10</span>
        </p>
        <p className="mt-1">
          Đúng {submission.correct}/{submission.total} câu
        </p>
        {submission.leftPage && <p className={`mt-3 ${noteBox}`}>Bài đã tự nộp vì em rời khỏi bài thi hai lần.</p>}
        {submission.reason === 'closed' && (
          <p className={`mt-3 ${noteBox}`}>Bài đã tự nộp vì em đóng trang quá lâu hoặc tải lại quá 5 lần.</p>
        )}
        {submission.reason === 'deadline' && <p className={`mt-3 ${noteBox}`}>Bài đã tự nộp vì hết hạn.</p>}
        {submission.pending > 0 && (
          <p className={`mt-3 ${noteBox}`}>
            Điểm tạm tính: còn {submission.pending} câu viết chờ chấm.
          </p>
        )}
      </div>

      {wrong.length === 0 ? (
        <p className="mt-4 rounded-xl bg-emerald-100 p-4 font-semibold text-emerald-900">Em làm đúng hết. Giỏi lắm!</p>
      ) : (
        <>
          <h2 className="mt-6 text-lg font-bold">Câu cần xem lại</h2>
          <ol className={`mt-2 ${listCard}`}>
            {wrong.map((item) => {
              const index = questions.findIndex((question) => question.id === item.id)
              const question = questions[index]
              return (
                <li key={item.id} data-wrong className="py-3 break-words">
                  <p>
                    <b>{index + 1}.</b> <Marked text={question?.prompt || (question?.words?.join(' / ') ?? '')} />
                  </p>
                  <p className="mt-1">
                    Em trả lời: {item.given ? <Marked text={item.given} /> : <i>bỏ trống</i>}
                  </p>
                  {item.pending ? (
                    <p className="text-stone-600">Câu này đang chờ chấm.</p>
                  ) : (
                    <p className="font-semibold text-emerald-800">
                      Đáp án: <Marked text={item.expected} />
                    </p>
                  )}
                  {(item.comment || item.explanation) && !item.pending && (
                    <p className="text-sm text-stone-600">{item.comment || item.explanation}</p>
                  )}
                </li>
              )
            })}
          </ol>
        </>
      )}
    </>
  )
}
