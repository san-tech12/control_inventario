import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import type { Rol } from '../data/types'
import { ROLE_HOME } from '../auth/roles'

export function RequireAuth({
  roles,
  children,
}: {
  roles?: Rol[]
  children: React.ReactNode
}) {
  const { user } = useAuth()
  const location = useLocation()

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  if (roles && !roles.includes(user.rol)) {
    return <Navigate to={ROLE_HOME[user.rol]} replace />
  }

  return children
}
