'use client'

import { createContext, useContext, useCallback, useEffect, useRef, useState, ReactNode } from 'react'

interface User {
  id: string
  email: string
  name: string | null
  imageUrl: string | null
  isAdmin: boolean
}

interface AuthContextType {
  user: User | null
  isLoading: boolean
  sessionUnavailable: boolean
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const [sessionUnavailable, setSessionUnavailable] = useState(false)
  const pending = useRef<AbortController | null>(null)
  const refresh = useCallback(async () => {
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    const timeout = window.setTimeout(() => controller.abort(), 10_000)
    try {
      const response = await fetch('/api/auth/me', { cache: 'no-store', signal: controller.signal })
      if (!response.ok) throw new Error('Session unavailable')
      const data = await response.json()
      if (pending.current !== controller || controller.signal.aborted) return
      if (data?.user !== null && typeof data?.user?.id !== 'string') throw new Error('Invalid session response')
      setUser(data.user)
      setSessionUnavailable(false)
    } catch {
      if (pending.current === controller) setSessionUnavailable(true)
    } finally {
      window.clearTimeout(timeout)
      if (pending.current === controller) {
        pending.current = null
        setIsLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    const reconnect = () => { void refresh() }
    reconnect()
    window.addEventListener('online', reconnect)
    return () => {
      window.removeEventListener('online', reconnect)
      const request = pending.current
      pending.current = null
      request?.abort()
    }
  }, [refresh])

  return (
    <AuthContext.Provider value={{ user, isLoading, sessionUnavailable, refresh }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return context
}
