import { useCallback, useMemo, useState, type FormEvent } from 'react'
import { useDataStore } from '../../data/DataStore'
import type { Distribuidor } from '../../data/types'
import { ListFilter } from '../../components/ListFilter'
import { Modal } from '../../components/Modal'
import { PhoneField } from '../../components/PhoneField'
import { displayPhone } from '../../utils/format'
import { focusAltaRow, onAltaFormKeyDown } from '../../utils/altaFormKeyboard'
import { matchesSearch } from '../../utils/search'
import { useAuth } from '../../auth/AuthContext'

type DetalleDraft = Pick<
  Distribuidor,
  | 'contacto_nombre'
  | 'telefono'
  | 'rfc'
  | 'razon_social'
  | 'correo'
  | 'whatsapp'
  | 'direccion_entrega'
  | 'zona'
  | 'notas'
>

type AltaDistribuidor = {
  key: string
  nombre: string
  contactoNombre: string
  telefono: string
  rfc: string
  razon_social: string
  correo: string
  whatsapp: string
  direccion_entrega: string
  zona: string
  notas: string
}

function emptyDistribuidor(): AltaDistribuidor {
  return {
    key: crypto.randomUUID(),
    nombre: '',
    contactoNombre: '',
    telefono: '',
    rfc: '',
    razon_social: '',
    correo: '',
    whatsapp: '',
    direccion_entrega: '',
    zona: '',
    notas: '',
  }
}

function draftFrom(d: Distribuidor): DetalleDraft {
  return {
    contacto_nombre: d.contacto_nombre,
    telefono: d.telefono,
    rfc: d.rfc,
    razon_social: d.razon_social,
    correo: d.correo,
    whatsapp: d.whatsapp,
    direccion_entrega: d.direccion_entrega,
    zona: d.zona,
    notas: d.notas,
  }
}

export function DistribuidoresPage() {
  const { user } = useAuth()
  const { data, addDistribuidor, updateDistribuidor } = useDataStore()
  const [rows, setRows] = useState<AltaDistribuidor[]>([emptyDistribuidor()])
  const [editId, setEditId] = useState<number | null>(null)
  const [draft, setDraft] = useState<DetalleDraft | null>(null)
  const [modalError, setModalError] = useState('')
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null)
  const [q, setQ] = useState('')
  const [chip, setChip] = useState('all')
  const [altaOpen, setAltaOpen] = useState(false)

  const editRow = data.distribuidores.find((d) => d.id_distribuidor === editId)
  const filtrados = useMemo(
    () =>
      data.distribuidores.filter((d) => {
        const tieneFiscal = Boolean(d.rfc?.trim() || d.razon_social?.trim())
        if (chip === 'con_fiscal' && !tieneFiscal) return false
        if (chip === 'sin_fiscal' && tieneFiscal) return false
        if (chip === 'con_zona' && !d.zona?.trim()) return false
        return matchesSearch(
          q,
          d.id_distribuidor,
          d.nombre,
          d.contacto_nombre,
          d.telefono,
          d.rfc,
          d.razon_social,
          d.correo,
          d.zona,
        )
      }),
    [data.distribuidores, q, chip],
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
    setRows([emptyDistribuidor()])
  }, [])

  function updateRow(key: string, patch: Partial<AltaDistribuidor>) {
    setRows((prev) =>
      prev.map((r) => (r.key === key ? { ...r, ...patch } : r)),
    )
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (validRows.length === 0) return
    for (const r of validRows) {
      addDistribuidor({
        nombre: r.nombre.trim(),
        contacto_nombre: r.contactoNombre.trim(),
        telefono: r.telefono,
        rfc: r.rfc.trim(),
        razon_social: r.razon_social.trim(),
        correo: r.correo.trim(),
        whatsapp: r.whatsapp.trim(),
        direccion_entrega: r.direccion_entrega.trim(),
        zona: r.zona.trim(),
        notas: r.notas.trim(),
        muelle: '',
        id_muelle: null,
        id_usuario_registro: user?.id_usuario ?? null,
      })
    }
    closeAlta()
    setMsg({
      text:
        validRows.length === 1
          ? 'Cliente/ruta agregado.'
          : `${validRows.length} clientes/rutas agregados.`,
      ok: true,
    })
  }

  function openDetalles(id: number) {
    const d = data.distribuidores.find((x) => x.id_distribuidor === id)
    if (!d) return
    setEditId(id)
    setDraft(draftFrom(d))
    setModalError('')
    setMsg(null)
  }

  function guardarDetalle() {
    if (!draft || editId == null) return
    if (draft.telefono.length > 0 && draft.telefono.length < 10) {
      setModalError('El teléfono debe tener 10 dígitos.')
      return
    }
    const r = updateDistribuidor(editId, draft)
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
          <h1>Catálogo de distribuidores</h1>
          <p>
            Alta con factura y entrega; el muelle se asigna al despachar cada OV.
          </p>
        </div>
      </div>

      {msg ? (
        <div className={`alert ${msg.ok ? 'success' : 'danger'}`}>{msg.text}</div>
      ) : null}

      <ListFilter
        value={q}
        onChange={setQ}
        placeholder="Buscar por ruta, contacto, teléfono, RFC, zona…"
        chips={[
          { id: 'all', label: 'Todos' },
          { id: 'con_fiscal', label: 'Con datos fiscales' },
          { id: 'sin_fiscal', label: 'Sin datos fiscales' },
          { id: 'con_zona', label: 'Con zona' },
        ]}
        chip={chip}
        onChipChange={setChip}
        resultCount={filtrados.length}
        totalCount={data.distribuidores.length}
        action={
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setAltaOpen(true)}
          >
            Agregar distribuidor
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
              filtrados.map((d) => (
                <tr key={d.id_distribuidor}>
                  <td className="mono">{d.id_distribuidor}</td>
                  <td>{d.nombre}</td>
                  <td>{d.contacto_nombre || '—'}</td>
                  <td className="mono">{displayPhone(d.telefono)}</td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => openDetalles(d.id_distribuidor)}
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
        title="Agregar distribuidores"
        subtitle="Usa + para dar de alta más de uno · Incluye facturación y entrega"
        onClose={closeAlta}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={closeAlta}>
              Cancelar
            </button>
            <button
              type="submit"
              form="alta-distribuidor-form"
              className="btn btn-primary"
              disabled={validRows.length === 0}
            >
              Guardar{validRows.length > 1 ? ` (${validRows.length})` : ''}
            </button>
          </>
        }
      >
        <form
          id="alta-distribuidor-form"
          className="alta-rows"
          onSubmit={onSubmit}
          onKeyDown={onAltaFormKeyDown}
        >
          {rows.map((row, idx) => (
            <div key={row.key} className="alta-row" data-alta-row={row.key}>
              <div className="alta-row-head">
                <p className="alta-row-title">Distribuidor {idx + 1}</p>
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
                      aria-label="Agregar otro distribuidor"
                      onClick={() => {
                        const next = emptyDistribuidor()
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
                  <label>Nombre / ruta</label>
                  <input
                    value={row.nombre}
                    onChange={(e) =>
                      updateRow(row.key, { nombre: e.target.value })
                    }
                    placeholder="Ruta Oriente"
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
                  <label>Correo</label>
                  <input
                    type="email"
                    value={row.correo}
                    onChange={(e) =>
                      updateRow(row.key, { correo: e.target.value })
                    }
                  />
                </div>
                <PhoneField
                  label="WhatsApp operativo"
                  value={row.whatsapp}
                  onChange={(v) => updateRow(row.key, { whatsapp: v })}
                />
                <div className="field">
                  <label>Zona</label>
                  <input
                    value={row.zona}
                    onChange={(e) =>
                      updateRow(row.key, { zona: e.target.value })
                    }
                  />
                </div>
                <div className="field" style={{ gridColumn: '1 / -1' }}>
                  <label>Dirección de entrega</label>
                  <input
                    value={row.direccion_entrega}
                    onChange={(e) =>
                      updateRow(row.key, {
                        direccion_entrega: e.target.value,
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
                <label>Correo</label>
                <input
                  type="email"
                  value={draft.correo}
                  onChange={(e) =>
                    setDraft({ ...draft, correo: e.target.value })
                  }
                />
              </div>
              <PhoneField
                label="WhatsApp operativo"
                value={draft.whatsapp}
                onChange={(v) => setDraft({ ...draft, whatsapp: v })}
              />
              <div className="field">
                <label>Zona</label>
                <input
                  value={draft.zona}
                  onChange={(e) =>
                    setDraft({ ...draft, zona: e.target.value })
                  }
                />
              </div>
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <label>Dirección de entrega</label>
                <input
                  value={draft.direccion_entrega}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      direccion_entrega: e.target.value,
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
