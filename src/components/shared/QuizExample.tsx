'use client'

import { useState } from 'react'

const options = [
  { id: 'A', answer: 'R$ 400' },
  { id: 'B', answer: 'R$ 425' },
  { id: 'C', answer: 'R$ 440' },
  { id: 'D', answer: 'R$ 450' },
]

export function QuizExample() {
  const [selected, setSelected] = useState('')
  const [submitted, setSubmitted] = useState(false)

  return (
    <form onSubmit={event => { event.preventDefault(); if (selected) setSubmitted(true) }} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <fieldset disabled={submitted}>
        <legend className="text-lg font-bold">Uma apostila de R$ 500 recebe um desconto de 20%. Em seguida, o preço com desconto aumenta 10%. Qual é o preço final?</legend>
        <div className="my-5 space-y-3">
          {options.map(({ id, answer }) => (
            <label key={id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-300 p-3 text-slate-700 has-[:checked]:border-blue-500">
              <input type="radio" name="answer" value={id} checked={selected === id} onChange={event => setSelected(event.target.value)} className="h-4 w-4 accent-blue-600" />
              <span>{id}) {answer}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {!submitted && <button type="submit" disabled={!selected} className="rounded-xl bg-blue-700 px-4 py-3 font-bold text-white hover:bg-blue-800 disabled:opacity-50">Conferir resposta</button>}
      <div role="status" aria-live="polite">
        {submitted && <div className="rounded-xl border border-blue-300 bg-blue-50 p-4 text-slate-900 dark:text-slate-100">
          <p className="font-bold">{selected === 'C' ? 'Você acertou!' : 'A resposta correta é C) R$ 440.'}</p>
          <p className="mt-1">O desconto reduz o preço para R$ 400. Depois, 10% de R$ 400 são R$ 40. Somando, o preço final é R$ 440.</p>
          <details className="mt-3 border-t border-blue-200 pt-3">
            <summary className="cursor-pointer font-bold">Trecho do material demonstrativo</summary>
            <p className="mt-2 text-sm font-semibold">Porcentagem · Página 1</p>
            <blockquote className="mt-1 border-l-2 border-blue-300 pl-3 text-sm">Ao aplicar dois percentuais em sequência, o segundo é calculado sobre o valor que resultou do primeiro.</blockquote>
          </details>
        </div>}
      </div>
      {submitted && <button type="button" onClick={() => { setSelected(''); setSubmitted(false) }} className="mt-4 font-bold text-blue-800 underline dark:text-[#93c5fd]">Tentar novamente</button>}
    </form>
  )
}
