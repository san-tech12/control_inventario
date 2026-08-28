import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { ApiError, setApiToken, getApiToken } from '../api/client'
import { isApiMode } from '../api/env'
import { apiLogin } from '../api/ordenes'
import { useDataStore } from '../data/DataStore'
import type { Usuario } from '../data/types'
import { ROLE_HOME } from './roles'

interface AuthValue {
  user: Usuario | null
  login: (
    username: string,
    password: string,
  ) => Promise<{ ok: true; home: string } | { ok: false; error: string }>
  logout: () => void
}

const AuthContext = createContext<AuthValue | null>(null)
const STORAGE_KEY = 'ci_user_id'
const USER_JSON_KEY = 'ci_api_user'

function loadStoredApiUser(): Usuario | null {
  try {
    const raw = localStorage.getItem(USER_JSON_KEY)
    if (!raw || !getApiToken()) return null
    return JSON.parse(raw) as Usuario
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { data } = useDataStore()
  const [userId, setUserId] = useState<number | null>(() => {
    if (isApiMode()) return loadStoredApiUser()?.id_usuario ?? null
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? Number(raw) : null
  })
  const [apiUser, setApiUser] = useState<Usuario | null>(() =>
    isApiMode() ? loadStoredApiUser() : null,
  )

  const user = useMemo(() => {
    if (isApiMode()) return apiUser
    return data.usuarios.find((u) => u.id_usuario === userId && u.activo) ?? null
  }, [apiUser, data.usuarios, userId])

  const login = useCallback(
    async (username: string, password: string) => {
      if (isApiMode()) {
        try {
          const u = await apiLogin(username.trim(), password)
          localStorage.setItem(STORAGE_KEY, String(u.id_usuario))
          localStorage.setItem(USER_JSON_KEY, JSON.stringify(u))
          setApiUser(u)
          setUserId(u.id_usuario)
          return { ok: true as const, home: ROLE_HOME[u.rol] }
        } catch (e) {
          const msg =
            e instanceof ApiError
              ? e.message
              : 'No se pudo conectar con la API'
          return { ok: false as const, error: msg }
        }
      }

      const found = data.usuarios.find(
        (u) =>
          u.activo &&
          u.username === username.trim() &&
          u.password === password,
      )
      if (!found) {
        return { ok: false as const, error: 'Usuario o contraseña incorrectos' }
      }
      localStorage.setItem(STORAGE_KEY, String(found.id_usuario))
      setUserId(found.id_usuario)
      return { ok: true as const, home: ROLE_HOME[found.rol] }
    },
    [data.usuarios],
  )

  const logout = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY)
    localStorage.removeItem(USER_JSON_KEY)
    setApiToken(null)
    setApiUser(null)
    setUserId(null)
  }, [])

  const value = useMemo(
    () => ({ user, login, logout }),
    [user, login, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider')
  return ctx
}
