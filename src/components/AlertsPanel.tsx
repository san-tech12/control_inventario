import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { useDataStore } from '../data/DataStore'
import {
  buildAlerts,
  filterAlertsForRole,
  loadDismissedAlerts,
  saveDismissedAlerts,
  type AppAlert,
} from '../data/alerts'
import type { Rol } from '../data/types'
import './AlertsPanel.css'

function AlertNotifyRow({
  alert,
  onSent,
}: {
  alert: AppAlert
  onSent: () => void
}) {
  const { user } = useAuth()
  const { data, enviarNotificacion } = useDataStore()
  const roles = alert.notifyRoles ?? ['Administrador']
  const [rol, setRol] = useState<Rol>(
    alert.defaultNotifyRole ?? roles[0] ?? 'Administrador',
  )
  const [usuarioId, setUsuarioId] = useState<number | ''>('')
  const [open, setOpen] = useState(false)

  const usuarios = data.usuarios.filter((u) => u.activo && u.rol === rol)

  if (!alert.canNotify) return null

  function enviar() {
    if (!user) return
    void (async () => {
      await enviarNotificacion({
        rol_destino: rol,
        id_usuario_destino: usuarioId === '' ? null : Number(usuarioId),
        mensaje: `${alert.title}. ${alert.detail} (avisado por ${user.nombre})`,
        href:
          rol === 'Comprador' && alert.href?.startsWith('/comprador/')
            ? alert.href
            : null,
      })
      setOpen(false)
      onSent()
    })()
  }

  return (
    <div className="alert-notify">
      {!open ? (
        <button
          type="button"
          className="alert-action secondary"
          onClick={() => setOpen(true)}
        >
          Notificar a…
        </button>
      ) : (
        <div className="alert-notify-form">
          <div className="alert-notify-row">
            <select
              aria-label="Rol a notificar"
              value={rol}
              onChange={(e) => {
                setRol(e.target.value as Rol)
                setUsuarioId('')
              }}
            >
              {roles.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <select
              aria-label="Usuario a notificar"
              value={usuarioId}
              onChange={(e) =>
                setUsuarioId(e.target.value === '' ? '' : Number(e.target.value))
              }
            >
              <option value="">Todo el rol</option>
              {usuarios.map((u) => (
                <option key={u.id_usuario} value={u.id_usuario}>
                  {u.nombre}
                </option>
              ))}
            </select>
          </div>
          <div className="alert-notify-actions">
            <button type="button" className="alert-action" onClick={enviar}>
              Enviar
            </button>
            <button
              type="button"
              className="alert-action secondary"
              onClick={() => setOpen(false)}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function OperativeAlertItem({
  alert,
  onDismiss,
}: {
  alert: AppAlert
  onDismiss: (id: string) => void
}) {
  const [phase, setPhase] = useState<'idle' | 'done' | 'hiding'>('idle')
  const [doneLabel, setDoneLabel] = useState('Solucionado')

  function finish(label: string) {
    if (phase !== 'idle') return
    setDoneLabel(label)
    setPhase('done')
    window.setTimeout(() => setPhase('hiding'), 700)
    window.setTimeout(() => onDismiss(alert.id), 1100)
  }

  return (
    <li
      className={`alert-item ${alert.level} ${phase !== 'idle' ? phase : ''}`}
    >
      <div className="alert-item-main">
        <strong>{alert.title}</strong>
        {phase === 'idle' ? <p>{alert.detail}</p> : null}
        <div className="alert-item-actions">
          {phase === 'idle' ? (
            <>
              {alert.href ? (
                <Link className="alert-action" to={alert.href}>
                  Ir
                </Link>
              ) : null}
              <AlertNotifyRow
                alert={alert}
                onSent={() => finish('Aviso enviado')}
              />
              <button
                type="button"
                className="alert-action secondary"
                onClick={() => finish('Solucionado')}
              >
                Solucionado
              </button>
            </>
          ) : (
            <span className="chip success-chip">{doneLabel}</span>
          )}
        </div>
      </div>
    </li>
  )
}

function NotifItem({
  id,
  mensaje,
  href,
  onDone,
}: {
  id: number
  mensaje: string
  href?: string | null
  onDone: (id: number) => void
}) {
  const [phase, setPhase] = useState<'idle' | 'done' | 'hiding'>('idle')

  function enterado() {
    if (phase !== 'idle') return
    setPhase('done')
    window.setTimeout(() => setPhase('hiding'), 700)
    window.setTimeout(() => onDone(id), 1100)
  }

  return (
    <li className={`alert-item info ${phase !== 'idle' ? phase : ''}`}>
      <div className="alert-item-main">
        <strong>Aviso recibido</strong>
        {phase === 'idle' ? <p>{mensaje}</p> : null}
        <div className="alert-item-actions">
          {phase === 'idle' ? (
            <>
              {href ? (
                <Link className="alert-action" to={href}>
                  Ir
                </Link>
              ) : null}
              <button type="button" className="alert-action" onClick={enterado}>
                Enterado
              </button>
            </>
          ) : (
            <span className="chip success-chip">Solucionado</span>
          )}
        </div>
      </div>
    </li>
  )
}

export function AlertsPanel() {
  const { user } = useAuth()
  const { data, marcarNotificacionLeida, refreshFromApi } = useDataStore()
  const [open, setOpen] = useState(false)
  const [dismissed, setDismissed] = useState<Set<string>>(() =>
    user ? loadDismissedAlerts(user.id_usuario) : new Set(),
  )
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    if (!user) return
    setDismissed(loadDismissedAlerts(user.id_usuario))
  }, [user?.id_usuario])

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 30000)
    return () => window.clearInterval(t)
  }, [])

  /** Fase 6: polling de estado API (notificaciones + datos para buildAlerts). */
  useEffect(() => {
    if (!user) return
    const t = window.setInterval(() => {
      void refreshFromApi().catch(() => {})
    }, 30000)
    return () => window.clearInterval(t)
  }, [user?.id_usuario, refreshFromApi])

  const alerts = useMemo(() => {
    if (!user) return []
    return filterAlertsForRole(buildAlerts(data, user.rol, now), user.rol).filter(
      (a) => !dismissed.has(a.id),
    )
  }, [data, user, dismissed, now])

  const notificaciones = useMemo(() => {
    if (!user) return []
    return data.notificaciones.filter((n) => {
      if (n.leida) return false
      if (n.id_usuario_destino != null) {
        return n.id_usuario_destino === user.id_usuario
      }
      return n.rol_destino === user.rol
    })
  }, [data.notificaciones, user])

  useEffect(() => {
    if (alerts.length === 0 && notificaciones.length === 0) {
      setOpen(false)
    }
  }, [alerts.length, notificaciones.length])

  if (!user || (alerts.length === 0 && notificaciones.length === 0)) return null

  const dangers = alerts.filter((a) => a.level === 'danger').length
  const warnings = alerts.filter((a) => a.level === 'warning').length

  function dismissAlert(id: string) {
    setDismissed((prev) => {
      const next = new Set(prev)
      next.add(id)
      saveDismissedAlerts(user!.id_usuario, next)
      return next
    })
  }

  function onNotifDone(id: number) {
    void marcarNotificacionLeida(id)
  }

  return (
    <section className={`alerts-panel ${open ? 'open' : 'collapsed'}`}>
      <button
        type="button"
        className="alerts-toggle"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className="alerts-toggle-left">
          <span className="alerts-pulse" aria-hidden />
          <strong>Alertas operativas</strong>
          <span className="alerts-count">
            {dangers > 0 ? (
              <span className="chip danger">{dangers}</span>
            ) : null}
            {warnings > 0 ? (
              <span className="chip warning">{warnings}</span>
            ) : null}
            {notificaciones.length > 0 ? (
              <span className="chip info">{notificaciones.length}</span>
            ) : null}
            {dangers === 0 &&
            warnings === 0 &&
            notificaciones.length === 0 &&
            alerts.length > 0 ? (
              <span className="chip info">{alerts.length}</span>
            ) : null}
          </span>
        </span>
        <span className="alerts-chevron">{open ? 'Ocultar' : 'Ver'}</span>
      </button>

      {open ? (
        <ul className="alerts-list">
          {alerts.slice(0, 8).map((alert) => (
            <OperativeAlertItem
              key={alert.id}
              alert={alert}
              onDismiss={dismissAlert}
            />
          ))}
          {notificaciones.map((n) => (
            <NotifItem
              key={`n-${n.id_notificacion}`}
              id={n.id_notificacion}
              mensaje={n.mensaje}
              href={n.href}
              onDone={onNotifDone}
            />
          ))}
        </ul>
      ) : null}
    </section>
  )
}
