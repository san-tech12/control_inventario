import { useCallback, useMemo, useState, type FormEvent } from 'react'
import { ListFilter } from '../../components/ListFilter'
import { Modal } from '../../components/Modal'
import { useDataStore } from '../../data/DataStore'
import type { Rol } from '../../data/types'
import { DEMO_PASSWORD } from '../../data/seed'
import { onAltaFormKeyDown } from '../../utils/altaFormKeyboard'
import { matchesSearch } from '../../utils/search'

const ROLES: Rol[] = [
  'Administrador',
  'Comprador',
  'Encargado de Producción',
  'Encargado de Almacén',
  'Picker',
  'Operador de Montacargas',
  'Vendedor',
]

export function UsuariosPage() {
  const { data, addUsuario, updateUsuario } = useDataStore()
  const [nombre, setNombre] = useState('')
  const [username, setUsername] = useState('')
  const [rol, setRol] = useState<Rol>('Picker')
  const [msg, setMsg] = useState('')
  const [q, setQ] = useState('')
  const [chip, setChip] = useState('all')
  const [altaOpen, setAltaOpen] = useState(false)

  const filtrados = useMemo(() => {
    return data.usuarios.filter((u) => {
      if (chip === 'activo' && !u.activo) return false
      if (chip === 'inactivo' && u.activo) return false
      if (
        chip !== 'all' &&
        chip !== 'activo' &&
        chip !== 'inactivo' &&
        u.rol !== chip
      ) {
        return false
      }
      return matchesSearch(q, u.nombre, u.username, u.rol)
    })
  }, [data.usuarios, q, chip])

  const closeAlta = useCallback(() => {
    setAltaOpen(false)
    setNombre('')
    setUsername('')
    setRol('Picker')
  }, [])

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!nombre.trim() || !username.trim()) return
    addUsuario({
      nombre: nombre.trim(),
      username: username.trim(),
      password: DEMO_PASSWORD,
      rol,
      activo: true,
      foto: null,
      frase: '',
    })
    closeAlta()
    setMsg(
      `Usuario «${username.trim()}» creado. Clave temporal asignada (no se muestra). Puede recuperarla con «Olvidé mi contraseña» en el login.`,
    )
  }

  function resetPassword(usernameLabel: string) {
    const u = data.usuarios.find((x) => x.username === usernameLabel)
    if (!u) return
    updateUsuario(u.id_usuario, { password: DEMO_PASSWORD })
    setMsg(
      `Restablecimiento aplicado a «${usernameLabel}». La clave no se muestra: el usuario debe usar self-service en el login si la necesita.`,
    )
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Gestión de usuarios</h1>
          <p>
            Alta, rol y estado. Las contraseñas no se consultan: reset o
            self-service en login.
          </p>
        </div>
      </div>

      {msg ? <div className="alert success">{msg}</div> : null}

      <ListFilter
        value={q}
        onChange={setQ}
        placeholder="Buscar por nombre, usuario o rol…"
        chips={[
          { id: 'all', label: 'Todos' },
          { id: 'activo', label: 'Activos' },
          { id: 'inactivo', label: 'Inactivos' },
          ...ROLES.map((r) => ({ id: r, label: r })),
        ]}
        chip={chip}
        onChipChange={setChip}
        resultCount={filtrados.length}
        totalCount={data.usuarios.length}
        action={
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setAltaOpen(true)}
          >
            Agregar usuario
          </button>
        }
      />

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Nombre</th>
              <th>Usuario</th>
              <th>Rol</th>
              <th>Acceso</th>
              <th>Estado</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filtrados.length === 0 ? (
              <tr>
                <td colSpan={6} className="muted">
                  Sin resultados.
                </td>
              </tr>
            ) : (
              filtrados.map((u) => (
                <tr key={u.id_usuario}>
                  <td>{u.nombre}</td>
                  <td className="mono">{u.username}</td>
                  <td>
                    <select
                      className="data-select"
                      value={u.rol}
                      aria-label={`Rol de ${u.nombre}`}
                      onChange={(e) => {
                        const next = e.target.value as Rol
                        updateUsuario(u.id_usuario, { rol: next })
                        setMsg(`Rol de «${u.username}» actualizado a ${next}.`)
                      }}
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => resetPassword(u.username)}
                    >
                      Restablecer
                    </button>
                  </td>
                  <td>
                    <span
                      className={`badge ${u.activo ? 'success' : 'danger'}`}
                    >
                      {u.activo ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  <td className="col-actions">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        const next = !u.activo
                        updateUsuario(u.id_usuario, { activo: next })
                        setMsg(
                          next
                            ? `«${u.username}» quedó Activo.`
                            : `«${u.username}» quedó Inactivo.`,
                        )
                      }}
                    >
                      {u.activo ? 'Desactivar' : 'Activar'}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={altaOpen}
        title="Agregar usuario"
        subtitle="Se asigna clave temporal (no visible). El usuario puede usar self-service en login."
        onClose={closeAlta}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={closeAlta}>
              Cancelar
            </button>
            <button
              type="submit"
              form="alta-usuario-form"
              className="btn btn-primary"
              disabled={!nombre.trim() || !username.trim()}
            >
              Guardar
            </button>
          </>
        }
      >
        <form
          id="alta-usuario-form"
          className="stack"
          onSubmit={onSubmit}
          onKeyDown={onAltaFormKeyDown}
        >
          <div className="form-grid">
            <div className="field">
              <label>Nombre</label>
              <input
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Usuario</label>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="nombre.apellido"
              />
            </div>
            <div className="field">
              <label>Rol</label>
              <select
                value={rol}
                onChange={(e) => setRol(e.target.value as Rol)}
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  )
}
