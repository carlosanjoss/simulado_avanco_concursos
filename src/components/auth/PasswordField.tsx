'use client'

import { useState } from 'react'
import type { ComponentPropsWithoutRef, Ref } from 'react'

type Props = Omit<ComponentPropsWithoutRef<'input'>, 'id' | 'type'> & {
  id: string
  label: string
  hint?: string
  inputRef?: Ref<HTMLInputElement>
}

export function PasswordField({ id, label, hint, inputRef, ...props }: Props) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="account-field">
      <div className="account-field-bar">
        <label htmlFor={id}>{label}</label>
        <button
          type="button"
          className="account-link account-password-toggle"
          aria-controls={id}
          aria-label={`${visible ? 'Ocultar' : 'Mostrar'} ${label.toLowerCase()}`}
          onClick={() => setVisible(value => !value)}
        >
          {visible ? 'Ocultar' : 'Mostrar'}
        </button>
      </div>
      {hint && <p id={`${id}-hint`} className="account-help">{hint}</p>}
      <input {...props} ref={inputRef} id={id} type={visible ? 'text' : 'password'} aria-describedby={[hint && `${id}-hint`, props['aria-describedby']].filter(Boolean).join(' ') || undefined} />
    </div>
  )
}
