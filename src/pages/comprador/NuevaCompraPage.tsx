import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { useDataStore } from '../../data/DataStore'
import { fileToDataUrl } from '../../data/fileAttach'
import { sugerirTarimaDestino } from '../../data/reposicion'
import { DecimalField } from '../../components/DecimalField'
import { PhoneField } from '../../components/PhoneField'
import { PaymentDataFields } from '../../components/PaymentDataFields'
import { StockHintCard } from '../../components/StockHintCard'

export function NuevaCompraPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { data, createCompra, addProveedor } = useDataStore()

  const insumoParam = Number(params.get('insumo') || 0)
  const cantidadParam = Number(params.get('cantidad') || 0)
  const proveedorParam = Number(params.get('proveedor') || 0)

  const initialInsumo =
    data.ingredientes.find((i) => i.id_ingrediente === insumoParam)
      ?.id_ingrediente ??
    data.ingredientes[0]?.id_ingrediente ??
    0

  const initialProveedor =
    data.proveedores.find((p) => p.id_proveedor === proveedorParam)
      ?.id_proveedor ??
    data.proveedores[0]?.id_proveedor ??
    0

  const [idProveedor, setIdProveedor] = useState(initialProveedor)
  const [idIngrediente, setIdIngrediente] = useState(initialInsumo)
  const [cantidad, setCantidad] = useState(
    cantidadParam > 0 ? cantidadParam : 50,
  )
  const [costo, setCosto] = useState(20)
  const [eta, setEta] = useState(new Date().toISOString().slice(0, 10))
  const [presupuestoNotas, setPresupuestoNotas] = useState('')
  const [presupuesto, setPresupuesto] = useState<{
    nombre: string
    mime: string
    data: string
  } | null>(null)
  const [fileError, setFileError] = useState('')
  const [fileBusy, setFileBusy] = useState(false)

  const [nuevoProveedor, setNuevoProveedor] = useState(false)
  const [provNombre, setProvNombre] = useState('')
  const [provContactoNombre, setProvContactoNombre] = useState('')
  const [provTelefono, setProvTelefono] = useState('')
  const [provMsg, setProvMsg] = useState('')
  const [pagoNombre, setPagoNombre] = useState(
    () =>
      data.proveedores.find((p) => p.id_proveedor === initialProveedor)
        ?.razon_social ||
      data.proveedores.find((p) => p.id_proveedor === initialProveedor)
        ?.nombre ||
      '',
  )
  const [pagoClabe, setPagoClabe] = useState(
    () =>
      data.proveedores.find((p) => p.id_proveedor === initialProveedor)
        ?.clabe || '012180001234567890',
  )
  const [pagoReferencia, setPagoReferencia] = useState('COMP-NUEVA')
  const [error, setError] = useState('')

  useEffect(() => {
    if (insumoParam && data.ingredientes.some((i) => i.id_ingrediente === insumoParam)) {
      setIdIngrediente(insumoParam)
    }
    if (cantidadParam > 0) setCantidad(cantidadParam)
    if (
      proveedorParam &&
      data.proveedores.some((p) => p.id_proveedor === proveedorParam)
    ) {
      setIdProveedor(proveedorParam)
    }
  }, [insumoParam, cantidadParam, proveedorParam, data.ingredientes, data.proveedores])

  useEffect(() => {
    const prov = data.proveedores.find((p) => p.id_proveedor === idProveedor)
    if (prov && !nuevoProveedor) {
      setPagoNombre(prov.razon_social || prov.nombre)
      if (prov.clabe) setPagoClabe(prov.clabe)
    }
  }, [idProveedor, nuevoProveedor, data.proveedores])

  const desdeReposicion = useMemo(
    () => Boolean(insumoParam),
    [insumoParam],
  )

  const stockActual = useMemo(() => {
    return data.lotesInsumo
      .filter((l) => l.id_ingrediente === idIngrediente)
      .reduce((s, l) => s + l.cantidad_disponible, 0)
  }, [data.lotesInsumo, idIngrediente])

  const sugerencia = useMemo(
    () => sugerirTarimaDestino(data, idIngrediente),
    [data, idIngrediente],
  )

  const ingrediente = data.ingredientes.find(
    (i) => i.id_ingrediente === idIngrediente,
  )

  async function onFile(file: File | null) {
    setFileError('')
    if (!file) {
      setPresupuesto(null)
      return
    }
    setFileBusy(true)
    try {
      const attached = await fileToDataUrl(file)
      setPresupuesto(attached)
    } catch (err) {
      setPresupuesto(null)
      setFileError(err instanceof Error ? err.message : 'No se pudo adjuntar')
    } finally {
      setFileBusy(false)
    }
  }

  function guardarProveedorRapido() {
    if (!user || !provNombre.trim() || provTelefono.length < 10) return
    const creado = addProveedor({
      nombre: provNombre.trim(),
      contacto_nombre: provContactoNombre.trim(),
      telefono: provTelefono,
      rfc: '',
      razon_social: '',
      regimen_fiscal: '',
      correo_facturacion: '',
      clabe: '',
      banco: '',
      direccion_fiscal: '',
      notas: '',
      id_usuario_registro: user.id_usuario,
    })
    setIdProveedor(creado.id_proveedor)
    setNuevoProveedor(false)
    setProvNombre('')
    setProvContactoNombre('')
    setProvTelefono('')
    setProvMsg(`${creado.nombre} quedó en el catálogo y seleccionado.`)
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!user) return
    setError('')
    if (nuevoProveedor) {
      setProvMsg('Guarda el proveedor nuevo o cancela antes de enviar el pedido.')
      return
    }
    if (!idProveedor) return
    if (
      !pagoNombre.trim() ||
      pagoClabe.length !== 18 ||
      !pagoReferencia.trim()
    ) {
      setError('Completa datos de pago: nombre, CLABE (18 dígitos) y referencia')
      return
    }
    try {
      const compra = await createCompra({
      id_proveedor: idProveedor,
      id_usuario: user.id_usuario,
      fecha: new Date().toISOString().slice(0, 10),
      fecha_estimada_llegada: eta,
      pago: {
        nombre: pagoNombre,
        clabe: pagoClabe,
        referencia: pagoReferencia,
      },
      presupuesto: presupuesto
        ? {
            ...presupuesto,
            notas: presupuestoNotas.trim() || null,
          }
        : presupuestoNotas.trim()
          ? {
              nombre: 'notas-presupuesto.txt',
              mime: 'text/plain',
              data: `data:text/plain;charset=utf-8,${encodeURIComponent(presupuestoNotas.trim())}`,
              notas: presupuestoNotas.trim(),
            }
          : null,
      lineas: [
        {
          id_ingrediente: idIngrediente,
          cantidad,
          costo_unitario: costo,
        },
      ],
    })
      navigate(`/comprador/compras/${compra.id_compra}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear la compra')
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Nuevo pedido de compra</h1>
          <p>
            {desdeReposicion
              ? 'Adjunta cotización; la caducidad se captura al recibir en almacén.'
              : 'Pedido y presupuesto; la caducidad se captura al recibir en almacén.'}
          </p>
        </div>
      </div>

      <div
        className="linea-pedido-main"
        style={{ marginBottom: '1rem', alignItems: 'stretch' }}
      >
        <div className="card stack" style={{ margin: 0 }}>
          <strong>Pedido de compra</strong>
          <p style={{ margin: 0, opacity: 0.85 }}>
            Al guardar avisa al administrador para el pago. La tarjeta de stock
            es solo visual.
          </p>
          {idIngrediente ? (
            <Link
              className="linkish"
              to={`/comprador/insumos?insumo=${idIngrediente}`}
            >
              Ver lotes y confirmar que es el faltante
            </Link>
          ) : null}
        </div>
        <StockHintCard
          nombre={ingrediente?.nombre ?? 'Insumo'}
          stock={stockActual}
          unidad={ingrediente?.unidad_medida ?? 'u.'}
          pedida={cantidad}
        />
      </div>

      <form className="card stack" onSubmit={onSubmit}>
        <div className="form-grid">
          <div className="field">
            <label>Proveedor</label>
            <select
              value={nuevoProveedor ? '__nuevo__' : idProveedor}
              onChange={(e) => {
                const v = e.target.value
                if (v === '__nuevo__') {
                  setNuevoProveedor(true)
                  setProvMsg('')
                  return
                }
                setNuevoProveedor(false)
                setIdProveedor(Number(v))
              }}
            >
              {data.proveedores.map((p) => (
                <option key={p.id_proveedor} value={p.id_proveedor}>
                  {p.nombre}
                </option>
              ))}
              <option value="__nuevo__">＋ Añadir nuevo proveedor…</option>
            </select>
          </div>
          <div className="field">
            <label>Insumo</label>
            <select
              value={idIngrediente}
              onChange={(e) => setIdIngrediente(Number(e.target.value))}
            >
              {data.ingredientes.map((i) => (
                <option key={i.id_ingrediente} value={i.id_ingrediente}>
                  {i.nombre} · {i.tipo.replace('_', ' ')} ({i.unidad_medida})
                </option>
              ))}
            </select>
          </div>
          <DecimalField
            label="Cantidad"
            value={cantidad}
            min={0.01}
            onChange={setCantidad}
          />
          <DecimalField
            label="Costo unitario"
            value={costo}
            min={0}
            onChange={setCosto}
          />
          <div className="field">
            <label>Llegada estimada (propuesta)</label>
            <input
              type="date"
              value={eta}
              onChange={(e) => setEta(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Presupuesto / cotización (opcional)</label>
            <input
              type="file"
              accept=".pdf,image/*,.txt,.doc,.docx"
              disabled={fileBusy}
              onChange={(e) => onFile(e.target.files?.[0] ?? null)}
            />
            {presupuesto ? (
              <span style={{ fontSize: '0.85em', opacity: 0.85 }}>
                Adjunto: {presupuesto.nombre}
              </span>
            ) : null}
            {fileError ? (
              <span style={{ color: 'var(--danger)', fontSize: '0.85em' }}>
                {fileError}
              </span>
            ) : null}
          </div>
          <div className="field" style={{ gridColumn: '1 / -1' }}>
            <label>Notas del presupuesto (opcional)</label>
            <input
              value={presupuestoNotas}
              onChange={(e) => setPresupuestoNotas(e.target.value)}
              placeholder="Ej. Cotización WhatsApp, vigencia 3 días…"
            />
          </div>
        </div>

        {nuevoProveedor ? (
          <div className="alert info stack" style={{ margin: 0 }}>
            <strong>Nuevo proveedor (queda en catálogo al guardar)</strong>
            <div className="form-grid">
              <div className="field">
                <label>Nombre</label>
                <input
                  value={provNombre}
                  onChange={(e) => setProvNombre(e.target.value)}
                  placeholder="Nombre del proveedor"
                  autoFocus
                />
              </div>
              <div className="field">
                <label>Contacto</label>
                <input
                  value={provContactoNombre}
                  onChange={(e) => setProvContactoNombre(e.target.value)}
                  placeholder="Nombre de la persona"
                />
              </div>
              <PhoneField
                label="Teléfono"
                value={provTelefono}
                onChange={setProvTelefono}
              />
            </div>
            <div className="form-actions">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={!provNombre.trim() || provTelefono.length < 10}
                onClick={guardarProveedorRapido}
              >
                Guardar proveedor
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setNuevoProveedor(false)
                  setProvMsg('')
                }}
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : null}

        {provMsg ? <div className="alert success">{provMsg}</div> : null}

        <PaymentDataFields
          title="Datos de pago a proveedor"
          hint="Cuenta del proveedor (egreso). El admin registra el pago en Egresos · proveedores (no confundir con cobros de venta)."
          nombre={pagoNombre}
          clabe={pagoClabe}
          referencia={pagoReferencia}
          onNombre={setPagoNombre}
          onClabe={setPagoClabe}
          onReferencia={setPagoReferencia}
        />

        {error ? <div className="alert danger">{error}</div> : null}

        <div className="alert info" style={{ margin: 0 }}>
          <strong>Anaquel previsto (informativa)</strong>
          <p style={{ margin: '0.35rem 0 0' }}>
            {sugerencia
              ? sugerencia.razon
              : 'Sin sugerencia disponible; almacén asignará al recibir.'}
          </p>
          <p style={{ margin: '0.35rem 0 0', opacity: 0.8, fontSize: '0.9em' }}>
            La caducidad se registra solo cuando almacén crea el lote en anaquel.
          </p>
        </div>

        <div className="form-actions">
          <button
            type="submit"
            className="btn btn-primary"
            disabled={
              fileBusy ||
              nuevoProveedor ||
              !pagoNombre.trim() ||
              pagoClabe.length !== 18 ||
              !pagoReferencia.trim()
            }
          >
            Enviar a pago
          </button>
          <Link to="/comprador" className="btn btn-nav">
            Cancelar
          </Link>
        </div>
      </form>
    </div>
  )
}
