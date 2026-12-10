'use client'

import { Moon, Sun } from 'lucide-react'
import { useTheme } from '@/components/theme-provider'

export function ThemeToggle({ showLabel = false }: { showLabel?: boolean }) {
  const { theme, toggleTheme } = useTheme()
  const dark = theme === 'dark'

  return <button
    type="button"
    onClick={toggleTheme}
    aria-label={dark ? 'Ativar modo claro' : 'Ativar modo escuro'}
    title={dark ? 'Ativar modo claro' : 'Ativar modo escuro'}
    className={`brand-icon-control ${showLabel ? 'px-4 text-sm font-bold' : ''}`}
  >
    {dark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-blue-700" />}
    {showLabel && <span>{dark ? 'Modo claro' : 'Modo escuro'}</span>}
  </button>
}
