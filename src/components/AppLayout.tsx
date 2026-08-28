import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { ROLE_NAV } from '../auth/roles'
import { useTheme } from '../theme/ThemeContext'
import { AlertsPanel } from './AlertsPanel'
import './AppLayout.css'

function userInitials(nombre: string) {
  return nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')
}

function GearIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
      <path
        fill="currentColor"
        d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.03 7.03 0 0 0-1.63-.94l-.36-2.54A.5.5 0 0 0 13.9 2h-3.8a.5.5 0 0 0-.49.42l-.36 2.54c-.6.24-1.15.55-1.63.94l-2.39-.96a.5.5 0 0 0-.6.22L2.71 8.48a.5.5 0 0 0 .12.64l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94L2.83 14.58a.5.5 0 0 0-.12.64l1.92 3.32c.14.24.43.34.68.22l2.39-.96c.48.39 1.03.7 1.63.94l.36 2.54c.05.24.25.42.49.42h3.8c.24 0 .44-.18.49-.42l.36-2.54c.6-.24 1.15-.55 1.63-.94l2.39.96c.25.12.54.02.68-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58ZM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7Z"
      />
    </svg>
  )
}

export function AppLayout() {
  const { user, logout } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const location = useLocation()
  const [navOpen, setNavOpen] = useState(false)

  useEffect(() => {
    setNavOpen(false)
  }, [location.pathname])

  useEffect(() => {
    document.body.style.overflow = navOpen ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [navOpen])

  if (!user) return null

  const nav = ROLE_NAV[user.rol]

  return (
    <div className={`shell ${navOpen ? 'nav-open' : ''}`}>
      <button
        type="button"
        className="sidebar-backdrop"
        aria-label="Cerrar menú"
        onClick={() => setNavOpen(false)}
      />

      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark" aria-hidden />
          <div>
            <strong>Tacos de canasta</strong>
            <span>Listo para surtir</span>
          </div>
        </div>

        <nav className="side-nav">
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === ROLE_NAV[user.rol][0]?.to}
              className={({ isActive }) => (isActive ? 'active' : undefined)}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="side-footer">
          <div className="user-chip">
            <div className="user-chip-top">
              <div className="profile-avatar sm" aria-hidden>
                {user.foto ? (
                  <img src={user.foto} alt="" />
                ) : (
                  <span>{userInitials(user.nombre)}</span>
                )}
              </div>
              <div className="user-chip-text">
                <strong>{user.nombre}</strong>
                <span>{user.rol}</span>
              </div>
              <NavLink
                to="/perfil"
                className="profile-gear"
                aria-label="Configuración de perfil"
                title="Configuración de perfil"
              >
                <GearIcon />
              </NavLink>
            </div>
            {user.frase ? (
              <p className="user-frase">“{user.frase}”</p>
            ) : null}
          </div>
          <button
            type="button"
            className="theme-toggle"
            onClick={toggleTheme}
            aria-label={
              theme === 'light' ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro'
            }
          >
            {theme === 'light' ? 'Oscuro' : 'Claro'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={logout}>
            Salir
          </button>
        </div>
      </aside>

      <main className="main">
        <div className="topbar">
          <button
            type="button"
            className="menu-btn"
            aria-expanded={navOpen}
            onClick={() => setNavOpen((v) => !v)}
          >
            <span aria-hidden />
            Menú
          </button>
          <div className="row">
            <button
              type="button"
              className="theme-toggle"
              onClick={toggleTheme}
            >
              {theme === 'light' ? 'Oscuro' : 'Claro'}
            </button>
            <strong style={{ fontSize: '0.9rem' }}>{user.rol}</strong>
          </div>
        </div>

        <AlertsPanel />
        <Outlet />
      </main>
    </div>
  )
}
