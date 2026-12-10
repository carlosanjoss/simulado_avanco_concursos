'use client'

import { useState } from 'react'

export function ResendVerificationButton({ email }: { email: string }) {
  const [loading, setLoading] = useState(false)
  const [feedback, setFeedback] = useState<{ message: string; failed: boolean }>()
  async function resend() {
    setLoading(true)
    setFeedback(undefined)
    try {
      const response = await fetch('/api/auth/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      if (!response.ok) throw new Error()
      setFeedback({ message: 'Se a conta precisar de confirmação, enviaremos um novo e-mail. Confira também a caixa de spam.', failed: false })
    } catch {
      setFeedback({ message: 'O reenvio está indisponível no momento. Tente novamente mais tarde.', failed: true })
    } finally {
      setLoading(false)
    }
  }

  return <div className="account-state">
    <button type="button" onClick={resend} disabled={loading || !email.trim()} className="account-link">
      {loading ? 'Solicitando reenvio…' : 'Reenviar confirmação de e-mail'}
    </button>
    {feedback && <p role="status" className={feedback.failed ? 'account-feedback account-feedback--error' : 'account-feedback'}>{feedback.message}</p>}
  </div>
}
