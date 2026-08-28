import { useCallback, useMemo, useState, type FormEvent } from 'react'
import { useAuth } from '../../auth/AuthContext'
import { useDataStore } from '../../data/DataStore'
import type { Proveedor } from '../../data/types'
import { ListFilter } from '../../components/ListFilter'
import { Modal } from '../../components/Modal'
import { PhoneField } from '../../components/PhoneField'
import { displayPhone } from '../../utils/format'
import { focusAltaRow, onAltaFormKeyDown } from '../../utils/altaFormKeyboard'
import { matchesSearch } from '../../utils/search'

type DetalleDraft = Pick<
  Proveedor,
  | 'contacto_nombre'
  | 'telefono'
  | 'rfc'
  | 'razon_social'
  | 'regimen_fiscal'
  | 'correo_facturacion'
  | 'clabe'
  | 'banco'
  | 'direccion_fiscal'
  | 'notas'
>

type AltaProveedor = {
  key: string
  nombre: string
  contactoNombre: string
  telefono: string
  rfc: string
  razon_social: string
  regimen_fiscal: string
  correo_facturacion: string
  clabe: string
  banco: string
  direccion_fiscal: string
  notas: string
}

function emptyProveedor(): AltaProveedor {
  return {
    key: crypto.randomUUID(),
    nombre: '',
    contactoNombre: '',
    telefono: '',
    rfc: '',
    razon_social: '',
    regimen_fiscal: '',
    correo_facturacion: '',
    clabe: '',
    banco: '',
    direccion_fiscal: '',
    notas: '',
  }
}

function draftFrom(p: Proveedor): DetalleDraft {
  return {
    contacto_nombre: p.contacto_nombre,
    telefono: p.telefono,
    rfc: p.rfc,
    razon_social: p.razon_social,
    regimen_fiscal: p.regimen_fiscal,
    correo_facturacion: p.correo_facturacion,
    clabe: p.clabe,
    banco: p.banco,
    direccion_fiscal: p.direccion_fiscal,
    notas: p.notas,
  }
}

export function ProveedoresAdminPage() {
  const { user } = useAuth()
  const { data, addProveedor, updateProveedor } = useDataStore()
  const [rows, setRows] = useState<AltaProveedor[]>([emptyProveedor()])
  const [editId, setEditId] = useState<number | null>(null)
  const [draft, setDraft] = useState<DetalleDraft | null>(null)
  const [modalError, setModalError] = useState('')
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null)
  const [q, setQ] = useState('')
  const [chip, setChip] = useState('all')
  const [altaOpen, setAltaOpen] = useState(false)

  const editRow = data.proveedores.find((p) => p.id_proveedor === editId)
  const filtrados = useMemo(
    () =>
      data.proveedores.filter((p) => {
        const tieneFiscal = Boolean(p.rfc?.trim() || p.razon_social?.trim())
        if (chip === 'con_fiscal' && !tieneFiscal) return false
        if (chip === 'sin_fiscal' && tieneFiscal) return false
        return matchesSearch(
          q,
          p.id_proveedor,
          p.nombre,
          p.contacto_nombre,
          p.telefono,
          p.rfc,
          p.razon_social,
          p.correo_facturacion,
        )
      }),
    [data.proveedores, q, chip],
  )

  const validRows = rows.filter(
    (r) => r.nombre.trim() && r.telefono.length >= 10,
  )

  const closeModal = useCallback(() => {
    setEditId(null)
    setDraft(null)
    setModalError('')
  }, [])

  const closeAlta = useCallback(() => {
    setAltaOpen(false)
    setRows([emptyProveedor()])
  }, [])

  function updateRow(key: string, patch: Partial<AltaProveedor>) {
    setRows((prev) =>
      prev.map((r) => (r.key === key ? { ...r, ...patch } : r)),
    )
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (validRows.length === 0) return
    for (const r of validRows) {
      addProveedor({
        nombre: r.nombre.trim(),
        contacto_nombre: r.contactoNombre.trim(),
        telefono: r.telefono,
        rfc: r.rfc.trim(),
        razon_social: r.razon_social.trim(),
        regimen_fiscal: r.regimen_fiscal.trim(),
        correo_facturacion: r.correo_facturacion.trim(),
        clabe: r.clabe.trim(),
        banco: r.banco.trim(),
        direccion_fiscal: r.direccion_fiscal.trim(),
        notas: r.notas.trim(),
        id_usuario_registro: user?.id_usuario,
      })
    }
    closeAlta()
    setMsg({
      text:
        validRows.length === 1
          ? 'Proveedor agregado.'
          : `${validRows.length} proveedores agregados.`,
      ok: true,
    })
  }

  function openDetalles(id: number) {
    const p = data.proveedores.find((x) => x.id_proveedor === id)
    if (!p) return
    setEditId(id)
    setDraft(draftFrom(p))
    setModalError('')
    setMsg(null)
  }

  function guardarDetalle() {
    if (!draft || editId == null) return
    if (draft.telefono.length > 0 && draft.telefono.length < 10) {
      setModalError('El teléfono debe tener 10 dígitos.')
      return
    }
    const r = updateProveedor(editId, draft)
    if (!r.ok) {
      setModalError(r.error)
      return
    }
    setMsg({ text: 'Datos de factura / operación guardados.', ok: true })
    closeModal()
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Catálogo de proveedores</h1>
          <p>
            Alta con contacto y facturación; Detalles para editar después.
          </p>
        </div>
      </div>

      {msg ? (
        <div className={`alert ${msg.ok ? 'success' : 'danger'}`}>{msg.text}</div>
      ) : null}

      <ListFilter
        value={q}
        onChange={setQ}
        placeholder="Buscar por nombre, contacto, teléfono, RFC…"
        chips={[
          { id: 'all', label: 'Todos' },
          { id: 'con_fiscal', label: 'Con datos fiscales' },
          { id: 'sin_fiscal', label: 'Sin datos fiscales' },
        ]}
        chip={chip}
        onChipChange={setChip}
        resultCount={filtrados.length}
        totalCount={data.proveedores.length}
        action={
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setAltaOpen(true)}
          >
            Agregar proveedor
          </button>
        }
      />

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>ID</th>
              <th>Nombre</th>
              <th>Contacto</th>
              <th>Teléfono</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filtrados.length === 0 ? (
              <tr>
                <td colSpan={5} className="muted">
                  Sin resultados para «{q}».
                </td>
              </tr>
            ) : (
              filtrados.map((p) => (
                <tr key={p.id_proveedor}>
                  <td className="mono">{p.id_proveedor}</td>
                  <td>{p.nombre}</td>
                  <td>{p.contacto_nombre || '—'}</td>
                  <td className="mono">{displayPhone(p.telefono)}</td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => openDetalles(p.id_proveedor)}
                    >
                      Detalles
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
        title="Agregar proveedores"
        subtitle="Usa + para dar de alta más de uno · Incluye facturación y operación"
        onClose={closeAlta}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={closeAlta}>
              Cancelar
            </button>
            <button
              type="submit"
              form="alta-proveedor-form"
              className="btn btn-primary"
              disabled={validRows.length === 0}
            >
              Guardar{validRows.length > 1 ? ` (${validRows.length})` : ''}
            </button>
          </>
        }
      >
        <form
          id="alta-proveedor-form"
          className="alta-rows"
          onSubmit={onSubmit}
          onKeyDown={onAltaFormKeyDown}
        >
          {rows.map((row, idx) => (
            <div key={row.key} className="alta-row" data-alta-row={row.key}>
              <div className="alta-row-head">
                <p className="alta-row-title">Proveedor {idx + 1}</p>
                <div className="alta-row-actions">
                  {rows.length > 1 ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      aria-label="Quitar fila"
                      onClick={() =>
                        setRows((prev) => prev.filter((r) => r.key !== row.key))
                      }
                    >
                      −
                    </button>
                  ) : null}
                  {idx === rows.length - 1 ? (
                    <button
                      type="button"
                      className="btn btn-primary btn-icon"
                      aria-label="Agregar otro proveedor"
                      onClick={() => {
                        const next = emptyProveedor()
                        setRows((prev) => [...prev, next])
                        focusAltaRow(next.key)
                      }}
                    >
                      +
                    </button>
                  ) : null}
                </div>
              </div>
              <div className="form-grid">
                <div className="field">
                  <label>Nombre comercial</label>
                  <input
                    value={row.nombre}
                    onChange={(e) =>
                      updateRow(row.key, { nombre: e.target.value })
                    }
                  />
                </div>
                <div className="field">
                  <label>Contacto</label>
                  <input
                    value={row.contactoNombre}
                    onChange={(e) =>
                      updateRow(row.key, { contactoNombre: e.target.value })
                    }
                    placeholder="Nombre de la persona"
                  />
                </div>
                <PhoneField
                  label="Teléfono"
                  value={row.telefono}
                  onChange={(v) => updateRow(row.key, { telefono: v })}
                />
              </div>
              <p className="alta-row-section">Facturación y operación</p>
              <div className="form-grid">
                <div className="field">
                  <label>RFC</label>
                  <input
                    value={row.rfc}
                    onChange={(e) =>
                      updateRow(row.key, { rfc: e.target.value })
                    }
                  />
                </div>
                <div className="field">
                  <label>Razón social</label>
                  <input
                    value={row.razon_social}
                    onChange={(e) =>
                      updateRow(row.key, { razon_social: e.target.value })
                    }
                  />
                </div>
                <div className="field">
                  <label>Régimen fiscal</label>
                  <input
                    value={row.regimen_fiscal}
                    onChange={(e) =>
                      updateRow(row.key, { regimen_fiscal: e.target.value })
                    }
                  />
                </div>
                <div className="field">
                  <label>Correo facturación</label>
                  <input
                    type="email"
                    value={row.correo_facturacion}
                    onChange={(e) =>
                      updateRow(row.key, {
                        correo_facturacion: e.target.value,
                      })
                    }
                  />
                </div>
                <div className="field">
                  <label>CLABE</label>
                  <input
                    className="mono"
                    value={row.clabe}
                    onChange={(e) =>
                      updateRow(row.key, { clabe: e.target.value })
                    }
                  />
                </div>
                <div className="field">
                  <label>Banco</label>
                  <input
                    value={row.banco}
                    onChange={(e) =>
                      updateRow(row.key, { banco: e.target.value })
                    }
                  />
                </div>
                <div className="field" style={{ gridColumn: '1 / -1' }}>
                  <label>Dirección fiscal</label>
                  <input
                    value={row.direccion_fiscal}
                    onChange={(e) =>
                      updateRow(row.key, {
                        direccion_fiscal: e.target.value,
                      })
                    }
                  />
                </div>
                <div className="field" style={{ gridColumn: '1 / -1' }}>
                  <label>Notas</label>
                  <textarea
                    rows={2}
                    value={row.notas}
                    onChange={(e) =>
                      updateRow(row.key, { notas: e.target.value })
                    }
                  />
                </div>
              </div>
            </div>
          ))}
        </form>
      </Modal>

      <Modal
        open={editId != null && draft != null}
        title="Factura y operación"
        subtitle={editRow ? editRow.nombre : undefined}
        onClose={closeModal}
        footer={
          <>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={closeModal}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={guardarDetalle}
            >
              Guardar
            </button>
          </>
        }
      >
        {draft ? (
          <div className="stack" style={{ gap: '0.85rem' }}>
            {modalError ? (
              <div className="alert danger">{modalError}</div>
            ) : null}
            <div className="form-grid">
              <div className="field">
                <label>Contacto</label>
                <input
                  value={draft.contacto_nombre}
                  onChange={(e) =>
                    setDraft({ ...draft, contacto_nombre: e.target.value })
                  }
                />
              </div>
              <PhoneField
                label="Teléfono"
                value={draft.telefono}
                onChange={(v) => setDraft({ ...draft, telefono: v })}
              />
              <div className="field">
                <label>RFC</label>
                <input
                  value={draft.rfc}
                  onChange={(e) => setDraft({ ...draft, rfc: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Razón social</label>
                <input
                  value={draft.razon_social}
                  onChange={(e) =>
                    setDraft({ ...draft, razon_social: e.target.value })
                  }
                />
              </div>
              <div className="field">
                <label>Régimen fiscal</label>
                <input
                  value={draft.regimen_fiscal}
                  onChange={(e) =>
                    setDraft({ ...draft, regimen_fiscal: e.target.value })
                  }
                />
              </div>
              <div className="field">
                <label>Correo facturación</label>
                <input
                  type="email"
                  value={draft.correo_facturacion}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      correo_facturacion: e.target.value,
                    })
                  }
                />
              </div>
              <div className="field">
                <label>CLABE</label>
                <input
                  className="mono"
                  value={draft.clabe}
                  onChange={(e) =>
                    setDraft({ ...draft, clabe: e.target.value })
                  }
                />
              </div>
              <div className="field">
                <label>Banco</label>
                <input
                  value={draft.banco}
                  onChange={(e) =>
                    setDraft({ ...draft, banco: e.target.value })
                  }
                />
              </div>
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <label>Dirección fiscal</label>
                <input
                  value={draft.direccion_fiscal}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      direccion_fiscal: e.target.value,
                    })
                  }
                />
              </div>
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <label>Notas</label>
                <textarea
                  rows={2}
                  value={draft.notas}
                  onChange={(e) =>
                    setDraft({ ...draft, notas: e.target.value })
                  }
                />
              </div>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
