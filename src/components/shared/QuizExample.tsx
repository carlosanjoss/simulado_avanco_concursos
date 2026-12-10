'use client'

import { useRef, useState } from 'react'

const options = [
  { id: 'A', answer: 'R$ 400' },
  { id: 'B', answer: 'R$ 425' },
  { id: 'C', answer: 'R$ 440' },
  { id: 'D', answer: 'R$ 450' },
]

export const EXAMPLE_SOURCE = {
  page: 'Página 1',
  quote: 'Ao aplicar dois percentuais em sequência, o segundo é calculado sobre o valor que resultou do primeiro.',
} as const

export function QuizExample({ afterFeedback }: { afterFeedback?: React.ReactNode } = {}) {
  const [selected, setSelected] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const firstOption = useRef<HTMLInputElement>(null)
  const resultHeading = useRef<HTMLDivElement>(null)

  function reveal(event: React.FormEvent) {
    event.preventDefault()
    if (!selected) return
    setSubmitted(true)
    requestAnimationFrame(() => resultHeading.current?.focus())
  }

  function reset() {
    setSelected('')
    setSubmitted(false)
    requestAnimationFrame(() => firstOption.current?.focus())
  }

  return (
    <form onSubmit={reveal} className="brand-card brand-quiz">
      <div className="brand-sheet-meta mb-3"><span>MATEMÁTICA · PORCENTAGEM</span><span>EXEMPLO</span></div>
      <fieldset disabled={submitted}>
        <legend>Uma apostila de R$ 500 recebe um desconto de 20%. Em seguida, o preço com desconto aumenta 10%. Qual é o preço final?</legend>
        <div className="brand-options max-[360px]:!grid-cols-1">
          {options.map(({ id, answer }, index) => (
            <label key={id}>
              <input ref={index === 0 ? firstOption : undefined} type="radio" name="answer" value={id} checked={selected === id} onChange={event => setSelected(event.target.value)} />
              <span>{id}) {answer}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {!submitted && <button type="submit" disabled={!selected} className="brand-cta">Conferir resposta</button>}
      <div role="status" aria-live="polite" tabIndex={-1} ref={resultHeading}>
        {submitted && <div className="brand-feedback" data-correct={selected === 'C'}>
          <p className="font-bold">{selected === 'C' ? 'Você acertou!' : 'A resposta correta é C) R$ 440.'}</p>
          <p className="mt-1">O desconto reduz o preço para R$ 400. Depois, 10% de R$ 400 são R$ 40. Somando, o preço final é R$ 440.</p>
          <details className="brand-citation">
            <summary>Trecho do material demonstrativo</summary>
            <p className="mt-2 font-semibold">Porcentagem · {EXAMPLE_SOURCE.page}</p>
            <blockquote>{EXAMPLE_SOURCE.quote}</blockquote>
          </details>
        </div>}
      </div>
      {submitted && <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={reset} className="brand-cta brand-secondary">Tentar novamente</button>
        {afterFeedback}
      </div>}
    </form>
  )
}
