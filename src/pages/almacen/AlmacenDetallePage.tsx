import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { useDataStore } from '../../data/DataStore'
import { OrdenBadge } from '../../components/StatusBadge'
import {
  diffSurtidoOrden,
  resumenDiffSurtido,
} from '../../data/surtido'
import {
  buildPlanFefo,
  labelMuelle,
  muellesLibres,
  resumenPlanCarga,
} from '../../data/planCarga'
import {
  puedeReportarImprevisto,
  TIPOS_IMPREVISTO,
} from '../../data/imprevisto'
import { instruccionesViaje } from '../../data/viajes'
import { pagoAutorizaDespacho } from '../../data/ordenPago'
import type { Rol } from '../../data/types'

const ROLES_AVISO: Rol[] = [
  'Vendedor',
  'Administrador',
  'Picker',
  'Operador de Montacargas',
  'Encargado de Producción',
  'Comprador',
]

export function AlmacenDetallePage() {
  const { id } = useParams()
  const { user } = useAuth()
  const {
    data,
    enviarASurtido,
    asignarMovimiento,
    finalizarOrdenConAviso,
    cerrarDespacho,
    reportarImprevistoCarga,
  } = useDataStore()
  const ordenId = Number(id)
  const orden = data.ordenesCarga.find((o) => o.id_orden_carga === ordenId)
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')
  const [rolAviso, setRolAviso] = useState<Rol>('Vendedor')
  const [usuarioAviso, setUsuarioAviso] = useState<number | ''>('')
  const [showFinalizar, setShowFinalizar] = useState(false)
  const [idMontacargas, setIdMontacargas] = useState(0)
  const [idOperador, setIdOperador] = useState(0)
  const [idMuelleSel, setIdMuelleSel] = useState<number | ''>('')
  const [impOpen, setImpOpen] = useState(false)
  const [impTipo, setImpTipo] = useState<string>(TIPOS_IMPREVISTO[0])
  const [impNota, setImpNota] = useState('')

  const usuariosRol = useMemo(
    () => data.usuarios.filter((u) => u.activo && u.rol === rolAviso),
    [data.usuarios, rolAviso],
  )
  const montasDisponibles = useMemo(
    () => data.montacargas.filter((m) => m.estado === 'disponible'),
    [data.montacargas],
  )
  const operadoresMonta = useMemo(
    () =>
      data.usuarios.filter(
        (u) => u.activo && u.rol === 'Operador de Montacargas',
      ),
    [data.usuarios],
  )

  useEffect(() => {
    if (montasDisponibles.length === 0) {
      setIdMontacargas(0)
      return
    }
    if (!montasDisponibles.some((m) => m.id_montacargas === idMontacargas)) {
      setIdMontacargas(montasDisponibles[0].id_montacargas)
    }
  }, [montasDisponibles, idMontacargas])

  useEffect(() => {
    const mc = data.montacargas.find((m) => m.id_montacargas === idMontacargas)
    if (mc?.id_usuario && operadoresMonta.some((o) => o.id_usuario === mc.id_usuario)) {
      setIdOperador(mc.id_usuario)
      return
    }
    if (
      operadoresMonta.length > 0 &&
      !operadoresMonta.some((o) => o.id_usuario === idOperador)
    ) {
      setIdOperador(operadoresMonta[0].id_usuario)
    }
  }, [idMontacargas, data.montacargas, operadoresMonta, idOperador])

  if (!orden) {
    return (
      <div className="page">
        <div className="page-header">
          <div>
            <h1>Detalle de orden</h1>
            <p>No se encontró la OV solicitada.</p>
          </div>
          <Link to="/almacen" className="btn btn-nav">
            Torre
          </Link>
        </div>
        <div className="empty">Orden no encontrada</div>
      </div>
    )
  }

  const dist = data.distribuidores.find(
    (d) => d.id_distribuidor === orden.id_distribuidor,
  )
  const libres = muellesLibres(data)
  const sinPago = !pagoAutorizaDespacho(orden.estado_pago)
  const solicitudes = data.solicitudesCarga.filter(
    (s) => s.id_orden_carga === orden.id_orden_carga,
  )
  const diffsSurtido = diffSurtidoOrden(data, orden.id_orden_carga)
  const resumenSurtido = resumenDiffSurtido(diffsSurtido)
  const detalles = data.detallesCarga.filter(
    (d) => d.id_orden_carga === orden.id_orden_carga,
  )
  const salidas = data.movimientosInventario.filter(
    (m) =>
      m.id_orden_carga === orden.id_orden_carga && m.tipo === 'salida_producto',
  )
  const movimientos = data.movimientosCarga.filter(
    (m) => m.id_orden_carga === orden.id_orden_carga,
  )
  const instViaje = instruccionesViaje(data, orden.id_orden_carga)
  const planResumen = resumenPlanCarga(data, orden.id_orden_carga)
  const planPreview =
    orden.estado === 'Borrador' && !sinPago
      ? buildPlanFefo(data, orden.id_orden_carga)
      : null
  const viajeActivo = movimientos.some((m) => !m.hora_fin)
  const muelleOrden = orden.id_muelle
    ? data.muelles.find((m) => m.id_muelle === orden.id_muelle)
    : null

  async function onReportarImprevisto() {
    if (!user || !orden) return
    setError('')
    setMsg('')
    const r = await reportarImprevistoCarga({
      id_orden_carga: orden.id_orden_carga,
      id_usuario: user.id_usuario,
      tipo: impTipo,
      nota: impNota,
    })
    if (!r.ok) {
      setError(r.error)
      return
    }
    setMsg(`Imprevisto registrado · Montacargas y Admin avisados.`)
    setImpOpen(false)
    setImpNota('')
    setImpTipo(TIPOS_IMPREVISTO[0])
  }

  async function onEnviarSurtido() {
    setError('')
    const result = await enviarASurtido(
      orden!.id_orden_carga,
      idMuelleSel === '' ? null : Number(idMuelleSel),
    )
    if (!result.ok) {
      setError(result.error)
      return
    }
    setMsg(
      'Plan publicado: picker recoge en anaqueles, montacargas deja en muelle. Los tres roles fueron avisados.',
    )
  }

  function onAsignarMontacargas() {
    setError('')
    setMsg('')
    const result = asignarMovimiento({
      id_orden_carga: orden!.id_orden_carga,
      id_montacargas: idMontacargas,
      id_usuario: idOperador,
    })
    if (!result.ok) {
      setError(result.error)
      return
    }
    const mc = data.montacargas.find((m) => m.id_montacargas === idMontacargas)
    const op = data.usuarios.find((u) => u.id_usuario === idOperador)
    setMsg(
      `Asignado ${mc?.codigo ?? 'MC'} a ${op?.nombre ?? 'operador'}. Notificación enviada con la ruta.`,
    )
  }

  function onFinalizar() {
    finalizarOrdenConAviso({
      id_orden_carga: orden!.id_orden_carga,
      rol_destino: rolAviso,
      id_usuario_destino: usuarioAviso === '' ? null : Number(usuarioAviso),
      mensaje: `Orden de carga OC-${orden!.id_orden_carga} finalizada. Avisar seguimiento.`,
    })
    setShowFinalizar(false)
    setMsg(`Orden finalizada. Aviso enviado a rol ${rolAviso}.`)
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Detalle OC-{orden.id_orden_carga}</h1>
          <p>
            {dist?.nombre} · {orden.fecha}
            {muelleOrden
              ? ` · ${labelMuelle(muelleOrden)}`
              : ' · muelle al publicar plan'}
          </p>
        </div>
        <div className="row" style={{ gap: '0.5rem', alignItems: 'center' }}>
          <OrdenBadge estado={orden.estado} />
          <Link to="/almacen" className="btn btn-nav">
            Torre
          </Link>
        </div>
      </div>

      {error ? <div className="alert error">{error}</div> : null}
      {msg ? <div className="alert success">{msg}</div> : null}
      {orden.imprevisto_tipo ? (
        <div className="alert danger">
          <strong>Imprevisto: {orden.imprevisto_tipo}</strong>
          {orden.imprevisto_nota ? ` — ${orden.imprevisto_nota}` : ''}
        </div>
      ) : puedeReportarImprevisto(orden.estado) ? (
        <div className="card stack" style={{ marginBottom: '1rem' }}>
          <strong>Imprevisto en piso</strong>
          <p className="muted" style={{ margin: 0, fontSize: '0.88rem' }}>
            Si te enteras por radio o en rampa, puedes reportarlo aquí (también
            lo hace Montacargas en su viaje).
          </p>
          {impOpen ? (
            <div className="stack" style={{ gap: 6, maxWidth: 360 }}>
              <select
                value={impTipo}
                onChange={(e) => setImpTipo(e.target.value)}
              >
                {TIPOS_IMPREVISTO.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <input
                placeholder="Nota breve (opcional)"
                value={impNota}
                onChange={(e) => setImpNota(e.target.value)}
              />
              <div className="row" style={{ gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={onReportarImprevisto}
                >
                  Guardar imprevisto
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setImpOpen(false)}
                >
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setImpOpen(true)}
            >
              Reportar imprevisto
            </button>
          )}
        </div>
      ) : null}

      {sinPago && orden.estado === 'Borrador' ? (
        <div className="alert warning" style={{ marginBottom: '1rem' }}>
          Orden <strong>por autorizar</strong>. Admin debe confirmar cobro o
          autorizar crédito antes de publicar el plan.
          {orden.soporte_nombre && orden.soporte_data ? (
            <>
              {' '}
              Soporte:{' '}
              <a
                className="linkish"
                href={orden.soporte_data}
                download={orden.soporte_nombre}
              >
                {orden.soporte_nombre}
              </a>
            </>
          ) : null}
        </div>
      ) : null}

      {!sinPago && orden.estado === 'Borrador' ? (
        <section className="card stack" style={{ marginBottom: '1rem' }}>
          <h2 style={{ margin: 0 }}>Plan de carga (almacén)</h2>
          <p className="muted" style={{ margin: 0 }}>
            El sistema detecta dónde está lo pedido (FEFO + anaquel/bodega). Tú
            eliges el muelle libre de esta OV; al publicar, picker y montacargas
            reciben el mismo plan.
          </p>
          {planPreview && !planPreview.ok ? (
            <div className="alert danger">{planPreview.error}</div>
          ) : planPreview?.ok ? (
            <ul className="plan-list">
              {planPreview.lineas.map((l, i) => {
                const tarima = data.tarimas.find((t) => t.id_tarima === l.id_tarima)
                const bodega = tarima
                  ? data.bodegas.find((b) => b.id_bodega === tarima.id_bodega)
                  : null
                const prod = data.productos.find(
                  (p) => p.id_producto === l.id_producto,
                )
                return (
                  <li key={i}>
                    <strong>
                      {l.cantidad} {prod?.nombre}
                    </strong>
                    <span className="dim">
                      {' '}
                      · {tarima?.codigo} ({bodega?.nombre ?? '—'}) ·{' '}
                      {l.id_lote_producto != null
                        ? `LP-${l.id_lote_producto}`
                        : `LI-${l.id_lote_insumo}`}
                    </span>
                  </li>
                )
              })}
            </ul>
          ) : null}
          <div className="form-grid">
            <div className="field">
              <label>Muelle destino (libres: {libres.length})</label>
              <select
                value={idMuelleSel === '' ? '' : String(idMuelleSel)}
                onChange={(e) =>
                  setIdMuelleSel(
                    e.target.value === '' ? '' : Number(e.target.value),
                  )
                }
              >
                <option value="">Auto (primer muelle libre)</option>
                {libres.map((m) => (
                  <option key={m.id_muelle} value={m.id_muelle}>
                    {labelMuelle(m)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="form-actions">
            <Link to="/almacen/distribuidores" className="btn btn-nav">
              Ver tablero de muelles
            </Link>
          </div>
        </section>
      ) : null}

      {planResumen.lineas.length > 0 && orden.estado !== 'Borrador' ? (
        <section className="card stack" style={{ marginBottom: '1rem' }}>
          <h2 style={{ margin: 0 }}>Plan publicado</h2>
          <p style={{ margin: 0 }}>
            <strong>{planResumen.texto}</strong>
          </p>
          <ul className="plan-list">
            {planResumen.lineas.map((l, i) => (
              <li
                key={i}
                style={{ borderLeft: `4px solid ${l.bodegaColor}`, paddingLeft: 8 }}
              >
                <strong>
                  {l.cantidad} {l.producto}
                </strong>
                <span className="dim">
                  {' '}
                  · {l.bahia} · {l.loteTag}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="card stack">
        <h2>Pedido vs surtido</h2>
        {detalles.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            Aún no hay salida del picker. Pedido:{' '}
            {solicitudes.reduce((s, x) => s + x.cantidad, 0)} u.
          </p>
        ) : resumenSurtido.ok ? (
          <div className="alert success" style={{ margin: 0 }}>
            Coincide con lo pedido ({resumenSurtido.totalPedido} u.).
          </div>
        ) : (
          <div className="alert warning" style={{ margin: 0 }}>
            Desajuste: pedido {resumenSurtido.totalPedido} u. · surtido{' '}
            {resumenSurtido.totalSurtido} u. Revisa antes de montacargas /
            finalizar.
          </div>
        )}
        {diffsSurtido.length > 0 ? (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>Pedido</th>
                  <th>Surtido</th>
                  <th>Diferencia</th>
                </tr>
              </thead>
              <tbody>
                {diffsSurtido.map((d) => (
                  <tr key={d.id_producto}>
                    <td>{d.nombre}</td>
                    <td>{d.pedido}</td>
                    <td>{d.surtido}</td>
                    <td>
                      <span
                        className={`badge ${
                          d.estado === 'ok'
                            ? 'success'
                            : d.estado === 'faltante'
                              ? 'warning'
                              : 'danger'
                        }`}
                      >
                        {d.estado === 'ok'
                          ? 'OK'
                          : d.estado === 'faltante'
                            ? `Faltan ${Math.abs(d.diferencia)}`
                            : `De más ${d.diferencia}`}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">Sin solicitud de productos.</div>
        )}
      </div>

      <div className="card stack">
        <h2>Salida a distribuidor (kardex)</h2>
        <p className="muted">
          Detalle por lote cuando el Picker confirma el surtido (FEFO).
        </p>
        {detalles.length === 0 ? (
          <div className="empty">
            Aún no hay salida. Envía la orden a surtido y espera al Picker.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>Lote</th>
                  <th>Anaquel</th>
                  <th>Cantidad salida</th>
                </tr>
              </thead>
              <tbody>
                {detalles.map((d) => {
                  let nombre = '—'
                  let etiqueta = '—'
                  let tarimaLabel = '—'
                  if (d.id_lote_producto != null) {
                    const lote = data.lotesProducto.find(
                      (l) => l.id_lote_producto === d.id_lote_producto,
                    )
                    const prod = data.productos.find(
                      (p) => p.id_producto === lote?.id_producto,
                    )
                    const tarima = data.tarimas.find(
                      (t) => t.id_tarima === lote?.id_tarima,
                    )
                    nombre = prod?.nombre ?? '—'
                    etiqueta = `LP-${lote?.id_lote_producto ?? '?'}`
                    tarimaLabel = tarima
                      ? `${tarima.codigo} · ${tarima.nombre}`
                      : '—'
                  } else if (d.id_lote_insumo != null) {
                    const lote = data.lotesInsumo.find(
                      (l) => l.id_lote_insumo === d.id_lote_insumo,
                    )
                    const prod = data.productos.find(
                      (p) =>
                        p.tipo_producto === 'accesorio' &&
                        p.id_ingrediente_origen === lote?.id_ingrediente,
                    )
                    const tarima = data.tarimas.find(
                      (t) => t.id_tarima === lote?.id_tarima,
                    )
                    nombre = prod?.nombre ?? 'Accesorio'
                    etiqueta = `LI-${lote?.id_lote_insumo ?? '?'}`
                    tarimaLabel = tarima
                      ? `${tarima.codigo} · ${tarima.nombre}`
                      : '—'
                  }
                  return (
                    <tr key={d.id_detalle_carga}>
                      <td>{nombre}</td>
                      <td className="mono">{etiqueta}</td>
                      <td>{tarimaLabel}</td>
                      <td>{d.cantidad}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {salidas.length > 0 ? (
          <p className="dim">
            {salidas.length} movimiento(s) de inventario tipo salida registrados.
          </p>
        ) : null}
      </div>

      <div className="card stack">
        <h2>Ruta montacargas</h2>
        {instViaje ? (
          <>
            <p style={{ margin: 0 }}>
              <strong>Destino:</strong> {instViaje.muelle} ·{' '}
              {instViaje.distribuidorNombre}
            </p>
            <p className="muted" style={{ margin: 0 }}>
              Recoger:{' '}
              {instViaje.recogidas.length > 0
                ? instViaje.recogidas.map((r) => r.etiqueta).join(' · ')
                : 'sin anaqueles (aún no hay surtido)'}
              {' · '}
              {instViaje.totalUnidades} u.
            </p>
          </>
        ) : (
          <p className="muted" style={{ margin: 0 }}>
            Sin instrucciones aún.
          </p>
        )}
        {movimientos.length === 0 ? (
          <div className="empty">Sin viajes asignados.</div>
        ) : (
          <ul className="stack" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {movimientos.map((m) => {
              const mc = data.montacargas.find(
                (x) => x.id_montacargas === m.id_montacargas,
              )
              const op = data.usuarios.find((u) => u.id_usuario === m.id_usuario)
              return (
                <li key={m.id_movimiento} className="row">
                  <span className="mono">{mc?.codigo}</span>
                  <span>{op?.nombre}</span>
                  <span className="muted">
                    {m.hora_inicio ?? '—'} → {m.hora_fin ?? 'en curso'}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <div className="card">
        <h2>Acciones de almacén</h2>
        <p className="muted" style={{ margin: '0.5rem 0 1rem' }}>
          Flujo normal: cobro admin (plan auto) → picker confirma → MC auto →
          tú supervisas y cierras despacho. El botón de publicar plan solo si el
          auto-plan falló.
        </p>
        <div className="form-actions">
          {orden.estado === 'Borrador' ? (
            sinPago ? (
              <span className="badge warning">
                Esperando pago del administrador
              </span>
            ) : libres.length === 0 ? (
              <span className="badge warning">
                No hay muelles libres — libera uno al finalizar un despacho
              </span>
            ) : planPreview && !planPreview.ok ? (
              <span className="badge danger">{planPreview.error}</span>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                onClick={onEnviarSurtido}
              >
                Publicar plan y enviar a surtido
              </button>
            )
          ) : null}

          {orden.estado === 'Pendiente de surtido' ? (
            <span className="badge warning">
              Esperando confirmación del picker (plan ya publicado)
            </span>
          ) : null}

          {orden.estado === 'En traslado' ||
          (orden.estado === 'En surtido' && viajeActivo) ? (
            <div className="stack" style={{ width: '100%' }}>
              <div className="alert info" style={{ margin: 0 }}>
                <strong>Misión de montacargas (sistema)</strong>
                <p style={{ margin: '0.35rem 0 0' }}>
                  {instViaje?.resumen ?? 'Ruta del plan'}
                </p>
                {movimientos[0] ? (
                  <p className="muted" style={{ margin: '0.35rem 0 0' }}>
                    {data.montacargas.find(
                      (m) => m.id_montacargas === movimientos[0].id_montacargas,
                    )?.codigo ?? 'MC'}{' '}
                    ·{' '}
                    {data.usuarios.find(
                      (u) => u.id_usuario === movimientos[0].id_usuario,
                    )?.nombre ?? 'operador'}
                    {' · '}
                    {movimientos[0].hora_inicio
                      ? `en curso desde ${movimientos[0].hora_inicio}`
                      : 'pendiente de iniciar viaje'}
                  </p>
                ) : null}
              </div>
              <span className="badge success">Solo supervisión — no asignas ruta</span>
            </div>
          ) : null}

          {orden.estado === 'En surtido' && !viajeActivo ? (
            <div className="stack" style={{ width: '100%' }}>
              <div className="alert warning" style={{ margin: 0 }}>
                Surtido listo, pero no había montacargas libre. Asigna equipo
                cuando haya disponible (excepción).
              </div>
              {montasDisponibles.length === 0 || operadoresMonta.length === 0 ? (
                <span className="badge warning">
                  {montasDisponibles.length === 0
                    ? 'Aún no hay montacargas disponibles'
                    : 'No hay operadores activos'}
                </span>
              ) : (
                <>
                  <div className="form-grid">
                    <div className="field">
                      <label>Montacargas</label>
                      <select
                        value={idMontacargas}
                        onChange={(e) =>
                          setIdMontacargas(Number(e.target.value))
                        }
                      >
                        {montasDisponibles.map((m) => {
                          const hab = m.id_usuario
                            ? data.usuarios.find(
                                (u) => u.id_usuario === m.id_usuario,
                              )
                            : null
                          return (
                            <option
                              key={m.id_montacargas}
                              value={m.id_montacargas}
                            >
                              {m.codigo}
                              {hab ? ` (${hab.nombre})` : ''}
                            </option>
                          )
                        })}
                      </select>
                    </div>
                    <div className="field">
                      <label>Operador</label>
                      <select
                        value={idOperador}
                        onChange={(e) => setIdOperador(Number(e.target.value))}
                      >
                        {operadoresMonta.map((u) => (
                          <option key={u.id_usuario} value={u.id_usuario}>
                            {u.nombre}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={onAsignarMontacargas}
                  >
                    Asignar equipo (manual)
                  </button>
                </>
              )}
            </div>
          ) : null}

          {(orden.estado === 'Cargada' || orden.estado === 'En traslado') && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                void (async () => {
                  const r = await cerrarDespacho(orden.id_orden_carga)
                  if (!r.ok) {
                    setError(r.error)
                    return
                  }
                  setMsg(
                    'Despacho cerrado: muelle liberado, MC libre, vendedora avisada.',
                  )
                })()
              }}
            >
              Cerrar despacho en muelle
            </button>
          )}

          {(orden.estado === 'Cargada' ||
            orden.estado === 'En traslado' ||
            showFinalizar) &&
          orden.estado !== 'En ruta' ? (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setShowFinalizar(true)}
            >
              Cerrar avisando a otro rol…
            </button>
          ) : null}
        </div>

        {showFinalizar && orden.estado !== 'En ruta' ? (
          <div className="stack" style={{ marginTop: '1.25rem' }}>
            <div className="alert warning">
              Orden de carga finalizada — selecciona a quién avisar.
            </div>
            <div className="form-grid">
              <div className="field">
                <label>Rol a avisar</label>
                <select
                  value={rolAviso}
                  onChange={(e) => {
                    setRolAviso(e.target.value as Rol)
                    setUsuarioAviso('')
                  }}
                >
                  {ROLES_AVISO.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Usuario (opcional)</label>
                <select
                  value={usuarioAviso}
                  onChange={(e) =>
                    setUsuarioAviso(
                      e.target.value === '' ? '' : Number(e.target.value),
                    )
                  }
                >
                  <option value="">Todo el rol</option>
                  {usuariosRol.map((u) => (
                    <option key={u.id_usuario} value={u.id_usuario}>
                      {u.nombre}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <button type="button" className="btn btn-primary" onClick={onFinalizar}>
              Confirmar finalización y enviar aviso
            </button>
          </div>
        ) : null}
      </div>
    </div>
  )
}
