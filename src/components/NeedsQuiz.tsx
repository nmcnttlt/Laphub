import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { filtersToParams } from '../lib/filters'
import { NEEDS_QUESTIONS, resolveQuizFilters, type QuizAnswers } from '../lib/needsQuiz'
import { useApp } from '../store/AppContext'
import { Modal } from './Modal'

export function NeedsQuizModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { products, toast } = useApp()
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [answers, setAnswers] = useState<QuizAnswers>({})

  const question = NEEDS_QUESTIONS[step]

  const choose = (value: string) => {
    if (!question) return
    const nextAnswers = { ...answers, [question.id]: value }
    setAnswers(nextAnswers)
    if (step < NEEDS_QUESTIONS.length - 1) {
      setStep(step + 1)
      return
    }
    const result = resolveQuizFilters(nextAnswers, products)
    const params = filtersToParams(result.filters)
    const query = params.toString()
    onClose()
    navigate(`/products${query ? `?${query}` : ''}`)
    toast(
      result.relaxed
        ? `Đã nới lỏng một số tiêu chí để tìm thấy ${result.matchCount} laptop phù hợp.`
        : `Đã tìm thấy ${result.matchCount} laptop phù hợp với nhu cầu của bạn.`,
      'success',
    )
  }

  return (
    <Modal open={open} onClose={onClose} title="Tư vấn chọn laptop" size="md">
      <div className="needs-quiz">
        <div className="quiz-progress">
          <span style={{ width: `${((step + 1) / NEEDS_QUESTIONS.length) * 100}%` }} />
        </div>
        <div className="quiz-step">Câu {step + 1} / {NEEDS_QUESTIONS.length}</div>
        <h3 className="quiz-question">{question?.title}</h3>
        <div className="quiz-options">
          {question?.options.map((option) => (
            <button key={option.value} type="button" className="quiz-option" onClick={() => choose(option.value)}>
              {option.label}
            </button>
          ))}
        </div>
        <div className="quiz-footer">
          {step > 0 ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStep(step - 1)}>
              <ArrowLeft size={14} /> Quay lại
            </button>
          ) : (
            <span>Chọn đáp án phù hợp nhất</span>
          )}
        </div>
      </div>
    </Modal>
  )
}
