import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { isApiMode } from '../api/env'
import { useAuth } from '../auth/AuthContext'
import { DEMO_FLOW_USERS, ROLE_HOME } from '../auth/roles'
import { Modal } from '../components/Modal'
import { useDataStore } from '../data/DataStore'
import { DEMO_PASSWORD } from '../data/seed'
import './LoginPage.css'

export function LoginPage() {
  const { user, login } = useAuth()
  const { data, updateUsuario, refreshFromApi } = useDataStore()
  const navigate = useNavigate()
  const [username, setUsername] = useState('diana.vende')
  const [password, setPassword] = useState(DEMO_PASSWORD)
  const [error, setError] = useState('')
  const [forgotOpen, setForgotOpen] = useState(false)
  const [forgotUser, setForgotUser] = useState('')
  const [forgotMsg, setForgotMsg] = useState('')
  const [forgotError, setForgotError] = useState('')

  if (user) {
    return <Navigate to={ROLE_HOME[user.rol]} replace />
  }

  async function enterAs(userName: string) {
    setUsername(userName)
    setPassword(DEMO_PASSWORD)
    setError('')
    const result = await login(userName, DEMO_PASSWORD)
    if (!result.ok) {
      setError(result.error)
      return
    }
    if (isApiMode()) {
      try {
        await refreshFromApi()
      } catch {
        /* catálogos opcionales al entrar */
      }
    }
    navigate(result.home)
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const result = await login(username, password)
    if (!result.ok) {
      setError(result.error)
      return
    }
    if (isApiMode()) {
      try {
        await refreshFromApi()
      } catch {
        /* ignore */
      }
    }
    navigate(result.home)
  }

  function openForgot() {
    setForgotUser(username.trim())
    setForgotMsg('')
    setForgotError('')
    setForgotOpen(true)
  }

  function closeForgot() {
    setForgotOpen(false)
    setForgotMsg('')
    setForgotError('')
  }

  function onForgotSubmit(e: FormEvent) {
    e.preventDefault()
    setForgotMsg('')
    setForgotError('')
    const name = forgotUser.trim()
    if (!name) {
      setForgotError('Indica tu usuario.')
      return
    }

    if (isApiMode()) {
      setForgotError(
        'En modo API el self-service de contraseña aún no está conectado. Usa la clave de práctica del entorno o pide reset al administrador.',
      )
      return
    }

    const found = data.usuarios.find((u) => u.username === name)
    if (!found) {
      // Misma respuesta genérica (no filtrar usuarios)
      setForgotMsg(
        'Si el usuario existe y está activo, el acceso quedó restablecido. Vuelve a iniciar sesión.',
      )
      return
    }
    if (!found.activo) {
      setForgotError(
        'Esa cuenta está inactiva. Contacta al administrador para reactivarla.',
      )
      return
    }

    updateUsuario(found.id_usuario, { password: DEMO_PASSWORD })
    setUsername(found.username)
    setPassword(DEMO_PASSWORD)
    setForgotMsg(
      'Acceso restablecido. Ya puedes iniciar sesión con tu usuario y la clave temporal de la demo (no la mostramos en pantalla).',
    )
  }

  return (
    <div className="login-screen">
      <div className="login-shell">
        <aside className="login-hero">
          <img
            className="login-hero-img"
            src="/login-hero.png"
            alt="Canasta de tacos de canasta con inventario y acceso seguro"
          />
          <div className="login-hero-copy">
            <p className="login-hero-kicker">Tacos de canasta</p>
            <h2>Listo para surtir</h2>
            <p>
              Del canasto al camión, sin enredos. Tu equipo sabe qué falta,
              qué caduca y qué sale hoy.
            </p>
          </div>
        </aside>

        <form className="login-card" onSubmit={onSubmit}>
          <div className="login-brand">
            <img
              className="login-brand-thumb"
              src="/login-hero.png"
              alt=""
              aria-hidden
            />
            <h1>Control de inventario</h1>
            <p>Tacos de canasta</p>
          </div>

          <div className="stack">
            <div className="field">
              <label htmlFor="username">Usuario</label>
              <input
                id="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="nombre.apellido"
                autoComplete="username"
              />
            </div>
            <div className="field">
              <label htmlFor="password">Contraseña</label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
            </div>
            <div className="login-forgot-row">
              <button
                type="button"
                className="login-forgot-link"
                onClick={openForgot}
              >
                ¿Olvidaste tu contraseña?
              </button>
            </div>
            {error ? <div className="alert error">{error}</div> : null}
            <button type="submit" className="btn btn-primary">
              Iniciar sesión
            </button>
          </div>

          <p className="login-note">
            Flujo central OV — toca un rol (clave de práctica en demo)
          </p>

          <div className="role-chips role-chips-flow">
            {DEMO_FLOW_USERS.map((chip) => (
              <button
                key={chip.username}
                type="button"
                className="role-chip role-chip-btn"
                onClick={() => enterAs(chip.username)}
                title={chip.username}
              >
                <span className="role-dot" />
                <span className="role-chip-text">
                  <strong>{chip.short}</strong>
                  <small>{chip.paso}</small>
                </span>
              </button>
            ))}
          </div>

          <p className="login-hint dim">
            Tip: recarga la página (F5) para reiniciar datos mock · sin F5 al
            cambiar de rol
          </p>
        </form>
      </div>

      <Modal
        open={forgotOpen}
        title="Recuperar acceso"
        subtitle="Self-service: el administrador no ve ni entrega tu contraseña"
        onClose={closeForgot}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={closeForgot}>
              Cerrar
            </button>
            <button
              type="submit"
              form="forgot-password-form"
              className="btn btn-primary"
              disabled={!forgotUser.trim()}
            >
              Restablecer
            </button>
          </>
        }
      >
        <form
          id="forgot-password-form"
          className="stack"
          onSubmit={onForgotSubmit}
        >
          {forgotError ? (
            <div className="alert danger">{forgotError}</div>
          ) : null}
          {forgotMsg ? (
            <div className="alert success">{forgotMsg}</div>
          ) : null}
          <div className="field">
            <label htmlFor="forgot-username">Usuario</label>
            <input
              id="forgot-username"
              value={forgotUser}
              onChange={(e) => setForgotUser(e.target.value)}
              placeholder="nombre.apellido"
              autoComplete="username"
            />
          </div>
          <p className="muted" style={{ margin: 0, fontSize: '0.85rem' }}>
            Demo: se aplica una clave temporal interna. En producción enviarías
            un enlace por correo.
          </p>
        </form>
      </Modal>
    </div>
  )
}
