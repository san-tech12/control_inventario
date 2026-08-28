import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { useDataStore } from '../../data/DataStore'
import { fileToDataUrl } from '../../data/fileAttach'
import {
  formatoPagoLineas,
  formatMoneyMx,
} from '../../data/ordenPago'
import { precioPorTipo, TIPO_PRECIO_LABEL } from '../../data/precios'
import type { TipoPrecioVenta } from '../../data/types'
import { PhoneField } from '../../components/PhoneField'
import {
  formatClabeInput,
  PaymentDataFields,
} from '../../components/PaymentDataFields'
import { StockHintCard } from '../../components/StockHintCard'
import { FlujoPasoBanner } from '../../components/FlujoPasoBanner'
import { stockProductoDisponible } from '../../data/reposicion'

type LineaPedido = {
  id_producto: number
  cantidad: number
  tipo_precio: TipoPrecioVenta
}

type PasoWizard = 1 | 2

export function NuevaOrdenPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { data, createOrdenCarga, addDistribuidor } = useDataStore()
  const productosActivos = data.productos.filter((p) => p.activo)
  const [paso, setPaso] = useState<PasoWizard>(1)
  const [idDistribuidor, setIdDistribuidor] = useState(
    data.distribuidores[0]?.id_distribuidor ?? 0,
  )
  const [lineas, setLineas] = useState<LineaPedido[]>([
    {
      id_producto: productosActivos[0]?.id_producto ?? 0,
      cantidad: 30,
      tipo_precio: 'menudeo',
    },
  ])
  const [nuevoDist, setNuevoDist] = useState(false)
  const [distNombre, setDistNombre] = useState('')
  const [distContactoNombre, setDistContactoNombre] = useState('')
  const [distTelefono, setDistTelefono] = useState('')
  const [distMsg, setDistMsg] = useState('')
  const [error, setError] = useState('')
  const [soporteNotas, setSoporteNotas] = useState('')
  const [soporte, setSoporte] = useState<{
    nombre: string
    mime: string
    data: string
  } | null>(null)
  const [fileError, setFileError] = useState('')
  const [fileBusy, setFileBusy] = useState(false)
  const [pagoNombre, setPagoNombre] = useState('Tacos de Canasta SA de CV')
  const [pagoClabe, setPagoClabe] = useState('014180009876543210')
  const [pagoReferencia, setPagoReferencia] = useState(() => {
    const dist = data.distribuidores[0]
    return dist
      ? `PED-${dist.nombre.replace(/\s+/g, '-').slice(0, 16)}`
      : 'PED-VENTA'
  })
  const [ovContactoNombre, setOvContactoNombre] = useState(
    () => data.distribuidores[0]?.contacto_nombre ?? '',
  )
  const [ovContactoTelefono, setOvContactoTelefono] = useState(
    () => data.distribuidores[0]?.telefono ?? '',
  )
  const [ovCondiciones, setOvCondiciones] = useState('Contado · transferencia')
  const [ovDiasCredito, setOvDiasCredito] = useState<number | null>(0)
  const lineasEndRef = useRef<HTMLDivElement>(null)

  const formato = useMemo(
    () => formatoPagoLineas(data.productos, lineas),
    [data.productos, lineas],
  )

  const cliente = useMemo(
    () =>
      nuevoDist
        ? null
        : data.distribuidores.find((d) => d.id_distribuidor === idDistribuidor) ??
          null,
    [data.distribuidores, idDistribuidor, nuevoDist],
  )

  const puedeFinalizarPedido =
    !nuevoDist &&
    Boolean(idDistribuidor) &&
    formato.lineas.length > 0 &&
    lineas.every((l) => l.cantidad > 0)

  useEffect(() => {
    const dist = data.distribuidores.find(
      (d) => d.id_distribuidor === idDistribuidor,
    )
    if (!dist || nuevoDist) return
    setPagoReferencia((prev) => {
      if (prev && !prev.startsWith('PED-')) return prev
      return `PED-${dist.nombre.replace(/\s+/g, '-').slice(0, 16)}`
    })
    setOvContactoNombre(dist.contacto_nombre)
    setOvContactoTelefono(dist.telefono)
  }, [idDistribuidor, nuevoDist, data.distribuidores])

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [paso])

  function updateLinea(index: number, patch: Partial<LineaPedido>) {
    setLineas((prev) =>
      prev.map((l, i) => (i === index ? { ...l, ...patch } : l)),
    )
  }

  function addLinea() {
    const tipoBase = lineas[lineas.length - 1]?.tipo_precio ?? 'menudeo'
    const used = new Set(lineas.map((l) => `${l.id_producto}:${l.tipo_precio}`))
    const next =
      productosActivos.find(
        (p) => !used.has(`${p.id_producto}:${tipoBase}`),
      ) ?? productosActivos[0]
    if (!next) return
    setLineas((prev) => [
      ...prev,
      {
        id_producto: next.id_producto,
        cantidad: 10,
        tipo_precio: tipoBase,
      },
    ])
    requestAnimationFrame(() => {
      lineasEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
    })
  }

  function removeLinea(index: number) {
    setLineas((prev) =>
      prev.length <= 1 ? prev : prev.filter((_, i) => i !== index),
    )
  }

  function irACobro() {
    setError('')
    setDistMsg('')
    if (nuevoDist) {
      setDistMsg('Guarda el distribuidor nuevo o cancela antes de continuar.')
      return
    }
    if (!idDistribuidor || formato.lineas.length === 0) {
      setError('Elige cliente y al menos un producto con cantidad.')
      return
    }
    setPaso(2)
  }

  function guardarDistribuidorRapido() {
    if (!user || !distNombre.trim() || distTelefono.length < 10) return
    const creado = addDistribuidor({
      nombre: distNombre.trim(),
      contacto_nombre: distContactoNombre.trim(),
      telefono: distTelefono,
      rfc: '',
      razon_social: '',
      correo: '',
      whatsapp: '',
      direccion_entrega: '',
      zona: '',
      notas: '',
      muelle: '',
      id_muelle: null,
      id_usuario_registro: user.id_usuario,
    })
    setIdDistribuidor(creado.id_distribuidor)
    setNuevoDist(false)
    setDistNombre('')
    setDistContactoNombre('')
    setDistTelefono('')
    setDistMsg(
      `${creado.nombre} quedó en catálogo. El muelle se asigna al despachar la OV.`,
    )
  }

  async function onFile(file: File | null) {
    setFileError('')
    if (!file) {
      setSoporte(null)
      return
    }
    setFileBusy(true)
    try {
      const attached = await fileToDataUrl(file)
      setSoporte(attached)
    } catch (err) {
      setSoporte(null)
      setFileError(err instanceof Error ? err.message : 'No se pudo adjuntar')
    } finally {
      setFileBusy(false)
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!user || paso !== 2) return
    setError('')
    if (nuevoDist) {
      setDistMsg('Guarda el distribuidor nuevo o cancela antes de crear la orden.')
      return
    }
    if (!idDistribuidor) return
    const merged = new Map<
      string,
      {
        id_producto: number
        cantidad: number
        tipo_precio: TipoPrecioVenta
        precio_aplicado: number
      }
    >()
    for (const l of lineas) {
      if (l.cantidad <= 0) continue
      const prod = data.productos.find((p) => p.id_producto === l.id_producto)
      if (!prod) continue
      const key = `${l.id_producto}:${l.tipo_precio}`
      const precio_aplicado = precioPorTipo(prod, l.tipo_precio)
      const prev = merged.get(key)
      if (prev) {
        prev.cantidad += l.cantidad
      } else {
        merged.set(key, {
          id_producto: l.id_producto,
          cantidad: l.cantidad,
          tipo_precio: l.tipo_precio,
          precio_aplicado,
        })
      }
    }
    const productos = [...merged.values()]
    if (productos.length === 0) {
      setError('Agrega al menos un producto con cantidad')
      return
    }
    if (
      !pagoNombre.trim() ||
      pagoClabe.length !== 18 ||
      !pagoReferencia.trim()
    ) {
      setError(
        'Completa datos de cobro: beneficiario, CLABE (18 dígitos) y referencia',
      )
      return
    }
    if (!ovContactoNombre.trim() || ovContactoTelefono.length < 10) {
      setError('Completa el contacto de esta OV (nombre y teléfono).')
      return
    }
    if (!ovCondiciones.trim()) {
      setError('Indica las condiciones de pago pactadas con el cliente.')
      return
    }
    const result = await createOrdenCarga({
      id_distribuidor: idDistribuidor,
      id_usuario: user.id_usuario,
      fecha: new Date().toISOString().slice(0, 10),
      productos,
      contacto: {
        nombre: ovContactoNombre.trim(),
        telefono: ovContactoTelefono,
      },
      condiciones: {
        texto: ovCondiciones.trim(),
        dias: ovDiasCredito,
      },
      pago: {
        nombre: pagoNombre,
        clabe: pagoClabe,
        referencia: pagoReferencia,
      },
      soporte: soporte
        ? { ...soporte, notas: soporteNotas.trim() || null }
        : soporteNotas.trim()
          ? {
              nombre: 'notas-pedido.txt',
              mime: 'text/plain',
              data: `data:text/plain;charset=utf-8,${encodeURIComponent(soporteNotas.trim())}`,
              notas: soporteNotas.trim(),
            }
          : null,
    })
    if (!result.ok) {
      setError(result.error)
      return
    }
    navigate('/vendedor/historial', {
      state: { createdId: result.orden.id_orden_carga },
    })
  }

  return (
    <div className={`page ov-wizard${paso === 1 ? ' ov-wizard-paso1' : ''}`}>
      <div className="page-header">
        <div>
          <h1>Generar orden de venta</h1>
            <p>
              {paso === 1
                ? 'Paso 1: elige cliente y productos; luego finaliza el pedido.'
                : 'Paso 2: revisa resumen, datos de cobro y envía al administrador.'}
            </p>
        </div>
      </div>

      <FlujoPasoBanner
        paso={1}
        titulo="Crea la OV y envía a cobro"
        detalle="El cliente deposita. Tú envías a cobro. ana.admin verifica el depósito y confirma."
      />

      <nav className="ov-stepper" aria-label="Pasos de la orden">
        <button
          type="button"
          className={`ov-step${paso === 1 ? ' active' : ''}${paso > 1 ? ' done' : ''}`}
          onClick={() => setPaso(1)}
        >
          <span className="ov-step-num">1</span>
          Productos
        </button>
        <span className="ov-step-sep" aria-hidden>
          →
        </span>
        <button
          type="button"
          className={`ov-step${paso === 2 ? ' active' : ''}`}
          onClick={() => {
            if (puedeFinalizarPedido) irACobro()
          }}
          disabled={!puedeFinalizarPedido && paso !== 2}
        >
          <span className="ov-step-num">2</span>
          Resumen y cobro
        </button>
      </nav>

      <form className="card stack" onSubmit={onSubmit}>
        {paso === 1 ? (
          <>
            <div className="field">
              <label>Cliente / distribuidor</label>
              <select
                value={nuevoDist ? '__nuevo__' : idDistribuidor}
                onChange={(e) => {
                  const v = e.target.value
                  if (v === '__nuevo__') {
                    setNuevoDist(true)
                    return
                  }
                  setNuevoDist(false)
                  setIdDistribuidor(Number(v))
                }}
              >
                {data.distribuidores.map((d) => (
                  <option key={d.id_distribuidor} value={d.id_distribuidor}>
                    {d.nombre}
                  </option>
                ))}
                <option value="__nuevo__">＋ Añadir nuevo distribuidor…</option>
              </select>
              {cliente ? (
                <p className="ov-cliente-contacto muted">
                  Contacto:{' '}
                  <strong>{cliente.contacto_nombre || 'Sin nombre'}</strong>
                  {cliente.telefono ? (
                    <>
                      {' · '}
                      <span className="mono">{cliente.telefono}</span>
                    </>
                  ) : null}
                </p>
              ) : null}
            </div>

            {nuevoDist ? (
              <div className="stack">
                <strong>Nuevo distribuidor (queda en catálogo al guardar)</strong>
                <div className="form-grid">
                  <div className="field">
                    <label>Nombre / ruta comercial</label>
                    <input
                      value={distNombre}
                      onChange={(e) => setDistNombre(e.target.value)}
                      placeholder="Ruta Oriente"
                    />
                  </div>
                  <div className="field">
                    <label>Contacto</label>
                    <input
                      value={distContactoNombre}
                      onChange={(e) => setDistContactoNombre(e.target.value)}
                      placeholder="Nombre de la persona"
                    />
                  </div>
                  <PhoneField
                    label="Teléfono"
                    value={distTelefono}
                    onChange={setDistTelefono}
                  />
                </div>
                <div className="form-actions">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={!distNombre.trim() || distTelefono.length < 10}
                    onClick={guardarDistribuidorRapido}
                  >
                    Guardar distribuidor
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => {
                      setNuevoDist(false)
                      setDistNombre('')
                      setDistContactoNombre('')
                      setDistTelefono('')
                    }}
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            ) : null}

            <div className="stack ov-lineas-wrap">
              <strong>Productos del pedido</strong>
              <p className="muted" style={{ margin: 0, fontSize: '0.88rem' }}>
                {lineas.length} línea{lineas.length === 1 ? '' : 's'} · total
                provisional {formatMoneyMx(formato.totalImporte)}
              </p>
              {lineas.map((linea, index) => {
                const prod = data.productos.find(
                  (p) => p.id_producto === linea.id_producto,
                )
                const precio = prod
                  ? precioPorTipo(prod, linea.tipo_precio)
                  : 0
                const importe = precio * linea.cantidad
                const stock = stockProductoDisponible(data, linea.id_producto)
                return (
                  <div className="linea-pedido-block" key={index}>
                    <div className="linea-pedido-main">
                      <div className="linea-pedido-fields">
                        <div className="form-grid">
                          <div className="field">
                            <label>Producto</label>
                            <select
                              value={linea.id_producto}
                              onChange={(e) =>
                                updateLinea(index, {
                                  id_producto: Number(e.target.value),
                                })
                              }
                            >
                              {productosActivos.map((p) => (
                                <option
                                  key={p.id_producto}
                                  value={p.id_producto}
                                >
                                  {p.tipo_producto === 'accesorio'
                                    ? 'Accesorio · '
                                    : ''}
                                  {p.nombre}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="field">
                            <label>Lista de precios</label>
                            <select
                              value={linea.tipo_precio}
                              onChange={(e) =>
                                updateLinea(index, {
                                  tipo_precio: e.target.value as TipoPrecioVenta,
                                })
                              }
                            >
                              {(
                                Object.keys(
                                  TIPO_PRECIO_LABEL,
                                ) as TipoPrecioVenta[]
                              ).map((t) => (
                                <option key={t} value={t}>
                                  {TIPO_PRECIO_LABEL[t]}
                                  {prod
                                    ? ` · ${formatMoneyMx(precioPorTipo(prod, t))}`
                                    : ''}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="field">
                            <label>Cantidad</label>
                            <input
                              type="number"
                              min={1}
                              value={linea.cantidad}
                              onChange={(e) =>
                                updateLinea(index, {
                                  cantidad: Number(e.target.value),
                                })
                              }
                            />
                          </div>
                          <div className="field">
                            <label>Importe</label>
                            <input value={formatMoneyMx(importe)} readOnly />
                          </div>
                          <div
                            className="field"
                            style={{ justifyContent: 'flex-end' }}
                          >
                            <label>&nbsp;</label>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => removeLinea(index)}
                              disabled={lineas.length <= 1}
                            >
                              Quitar
                            </button>
                          </div>
                        </div>
                      </div>
                      <StockHintCard
                        compact
                        nombre={prod?.nombre ?? 'Producto'}
                        stock={stock}
                        pedida={linea.cantidad}
                        tipo={prod?.tipo_producto}
                      />
                    </div>
                  </div>
                )
              })}
              <div ref={lineasEndRef} />
            </div>

            {distMsg ? <div className="alert info">{distMsg}</div> : null}
            {error ? <div className="alert danger">{error}</div> : null}

            <div className="ov-wizard-bar" role="group" aria-label="Acciones del pedido">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={addLinea}
                disabled={productosActivos.length === 0}
              >
                ＋ Añadir producto
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!puedeFinalizarPedido}
                onClick={irACobro}
              >
                Finalizar pedido · {formatMoneyMx(formato.totalImporte)}
              </button>
              <Link to="/vendedor" className="btn btn-nav">
                Cancelar
              </Link>
            </div>
          </>
        ) : (
          <>
            <section className="stack ov-resumen-cobro">
              <div
                className="row"
                style={{
                  gap: '0.5rem',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <strong>Resumen para cobro</strong>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setPaso(1)}
                >
                  ← Editar productos
                </button>
              </div>
              <p className="muted" style={{ margin: 0, fontSize: '0.9em' }}>
                El <strong>cliente</strong> puede depositar (contado) o pactar
                crédito. Tú <strong>envías a Admin</strong>. Allí confirman cobro
                o autorizan despacho a crédito.
              </p>

              <div className="stack ov-datos-cliente">
                <strong>Datos del cliente y contacto</strong>
                <p className="muted" style={{ margin: 0, fontSize: '0.88rem' }}>
                  El cliente/ruta queda fijo. El contacto es de{' '}
                  <strong>esta OV</strong>: puedes cambiarlo si atiende otra
                  persona (no modifica el catálogo).
                </p>
                <div className="form-grid">
                  <div className="field">
                    <label>Cliente / ruta</label>
                    <input value={cliente?.nombre ?? '—'} readOnly />
                  </div>
                  <div className="field">
                    <label>Contacto (esta OV)</label>
                    <input
                      value={ovContactoNombre}
                      onChange={(e) => setOvContactoNombre(e.target.value)}
                      placeholder="Nombre de quien recibe / coordina"
                    />
                  </div>
                  <PhoneField
                    label="Teléfono del contacto"
                    value={ovContactoTelefono}
                    onChange={setOvContactoTelefono}
                  />
                </div>
                {cliente ? (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setOvContactoNombre(cliente.contacto_nombre)
                      setOvContactoTelefono(cliente.telefono)
                    }}
                  >
                    Restaurar contacto del catálogo
                  </button>
                ) : null}
              </div>

              <div className="stack ov-datos-cliente">
                <strong>Condiciones de pago (pactadas con el cliente)</strong>
                <p className="muted" style={{ margin: 0, fontSize: '0.88rem' }}>
                  Tú las defines con el cliente. El administrador las ve al
                  cobrar; no cambian el flujo (sigue haciendo falta confirmar
                  cobro antes del plan).
                </p>
                <div className="form-grid">
                  <div className="field" style={{ gridColumn: '1 / -1' }}>
                    <label>Condición</label>
                    <input
                      value={ovCondiciones}
                      onChange={(e) => setOvCondiciones(e.target.value)}
                      placeholder="Ej. Contado · Crédito 15 días · transferencia"
                      required
                    />
                  </div>
                  <div className="field">
                    <label>Días de crédito</label>
                    <input
                      type="number"
                      min={0}
                      value={ovDiasCredito ?? ''}
                      onChange={(e) => {
                        const raw = e.target.value
                        setOvDiasCredito(
                          raw === '' ? null : Math.max(0, Number(raw) || 0),
                        )
                      }}
                      placeholder="0 = contado"
                    />
                  </div>
                </div>
              </div>

              <div className="table-wrap">
                <table className="data">
                  <thead>
                    <tr>
                      <th>Producto</th>
                      <th>Lista</th>
                      <th>Cant.</th>
                      <th>Importe</th>
                    </tr>
                  </thead>
                  <tbody>
                    {formato.lineas.map((l) => (
                      <tr key={`${l.id_producto}-${l.tipo_precio}`}>
                        <td>{l.producto}</td>
                        <td>{TIPO_PRECIO_LABEL[l.tipo_precio]}</td>
                        <td>{l.cantidad}</td>
                        <td>{formatMoneyMx(l.importe)}</td>
                      </tr>
                    ))}
                    <tr>
                      <td colSpan={3}>
                        <strong>Total a cobrar</strong>
                      </td>
                      <td>
                        <strong>{formatMoneyMx(formato.totalImporte)}</strong>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="muted" style={{ margin: 0, fontSize: '0.9em' }}>
                {cliente?.nombre ?? 'Cliente'} ·{' '}
                {ovContactoNombre.trim() || 'Sin contacto'}
                {ovContactoTelefono ? ` · ${ovContactoTelefono}` : ''} ·{' '}
                {formato.totalUnidades} unidades
              </p>

              <PaymentDataFields
                title="Datos de cobro (cuenta empresa)"
                hint="Comparte estos datos al cliente para el depósito. No es un pago tuyo: es la cuenta donde el cliente deposita."
                nombre={pagoNombre}
                clabe={pagoClabe}
                referencia={pagoReferencia}
                onNombre={setPagoNombre}
                onClabe={setPagoClabe}
                onReferencia={setPagoReferencia}
              />

              <div className="stack">
                <strong>Comprobante del cliente</strong>
                <p className="muted" style={{ margin: 0, fontSize: '0.9em' }}>
                  Adjunta el comprobante del depósito del cliente para que el
                  administrador lo verifique al confirmar el cobro (opcional,
                  recomendado).
                </p>
                <div className="field">
                  <label>Adjunto (PDF, imagen o texto · máx. 1.5 MB)</label>
                  <input
                    type="file"
                    accept=".pdf,image/*,.txt,.doc,.docx"
                    disabled={fileBusy}
                    onChange={(e) => onFile(e.target.files?.[0] ?? null)}
                  />
                  {soporte ? (
                    <span className="muted" style={{ fontSize: '0.9em' }}>
                      Archivo: {soporte.nombre}
                    </span>
                  ) : null}
                  {fileError ? (
                    <div className="alert danger">{fileError}</div>
                  ) : null}
                </div>
                <div className="field">
                  <label>Notas (opcional)</label>
                  <textarea
                    rows={2}
                    value={soporteNotas}
                    onChange={(e) => setSoporteNotas(e.target.value)}
                    placeholder="Ej. transferencia SPEI · folio del banco…"
                  />
                </div>
              </div>

              <div
                className="ov-preview-cobro"
                aria-label="Vista previa para enviar a cobro"
              >
                <div
                  className="row"
                  style={{ gap: '0.5rem', flexWrap: 'wrap' }}
                >
                  <span className="badge success">Vista previa</span>
                  <strong>Lo que verá el administrador</strong>
                </div>
                <div className="ov-preview-grid">
                  <div>
                    <span className="dim">Cliente</span>
                    <strong>{cliente?.nombre ?? '—'}</strong>
                  </div>
                  <div>
                    <span className="dim">Contacto (esta OV)</span>
                    <strong>
                      {ovContactoNombre.trim() || '—'}
                      {ovContactoTelefono
                        ? ` · ${ovContactoTelefono}`
                        : ''}
                    </strong>
                  </div>
                  <div>
                    <span className="dim">Condiciones de pago</span>
                    <strong>
                      {ovCondiciones.trim() || '—'}
                      {ovDiasCredito != null
                        ? ` · ${ovDiasCredito} día${ovDiasCredito === 1 ? '' : 's'}`
                        : ''}
                    </strong>
                  </div>
                  <div>
                    <span className="dim">Total a cobrar</span>
                    <strong>{formatMoneyMx(formato.totalImporte)}</strong>
                  </div>
                  <div>
                    <span className="dim">Beneficiario</span>
                    <strong>{pagoNombre.trim() || '—'}</strong>
                  </div>
                  <div>
                    <span className="dim">CLABE</span>
                    <strong className="mono">
                      {pagoClabe ? formatClabeInput(pagoClabe) : '—'}
                    </strong>
                  </div>
                  <div>
                    <span className="dim">Referencia</span>
                    <strong className="mono">
                      {pagoReferencia.trim() || '—'}
                    </strong>
                  </div>
                  <div>
                    <span className="dim">Comprobante</span>
                    <strong>{soporte ? soporte.nombre : 'Sin adjunto'}</strong>
                  </div>
                </div>
              </div>
            </section>

            {distMsg ? <div className="alert info">{distMsg}</div> : null}
            {error ? <div className="alert danger">{error}</div> : null}

            <div className="form-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setPaso(1)}
              >
                ← Editar productos
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={
                  nuevoDist ||
                  !idDistribuidor ||
                  fileBusy ||
                  formato.lineas.length === 0 ||
                  !pagoNombre.trim() ||
                  pagoClabe.length !== 18 ||
                  !pagoReferencia.trim() ||
                  !ovContactoNombre.trim() ||
                  ovContactoTelefono.length < 10
                }
              >
                Enviar a cobro · {formatMoneyMx(formato.totalImporte)}
              </button>
              <Link to="/vendedor" className="btn btn-nav">
                Cancelar
              </Link>
            </div>
          </>
        )}
      </form>
    </div>
  )
}
