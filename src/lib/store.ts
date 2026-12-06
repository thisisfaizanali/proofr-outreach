import { useEffect, useState } from 'react'
import type { UserProfile } from '../types'

export function usePersistentState<T>(
  key: string,
  initial: T,
): [T, (v: T | ((p: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw === null ? initial : (JSON.parse(raw) as T)
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      // storage full or blocked: keep working in memory
    }
  }, [key, value])
  return [value, setValue]
}

export const emptyProfile: UserProfile = {
  name: '',
  email: '',
  headline: '',
  education: [],
  companies: [],
  skills: [],
  interests: [],
  roles: [],
  cities: [],
  pitch: '',
  cvText: '',
}
