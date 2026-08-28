import { useDataStore } from '../data/DataStore'
import { OrdenBadge } from './StatusBadge'
import {
  esCreditoOv,
  formatoPagoOrden,
  formatMoneyMx,
  labelEstadoPagoOrden,
} from '../data/ordenPago'
import { TIPO_PRECIO_LABEL } from '../data/precios'
import { PaymentDataReadonly } from './PaymentDataFields'
import { displayCondicionesPago, displayPhone } from '../utils/format'
import type { OrdenCarga } from '../data/types'

/** Cuerpo reutilizable del detalle de OV (ingresos / dashboard). */
export function OrdenDetalleBody({ orden }: { orden: OrdenCarga }) {
  const { data } = useDataStore()
  const dist = data.distribuidores.find(
    (d) => d.id_distribuidor === orden.id_distribuidor,
  )
  const vend = data.usuarios.find((u) => u.id_usuario === orden.id_usuario)
  const formato = formatoPagoOrden(data, orden.id_orden_carga)

  return (
    <div className="stack" style={{ gap: '0.85rem' }}>
      <div className="form-grid" style={{ gap: '0.65rem' }}>
        <div>
          <div className="dim">Cliente / ruta</div>
          <strong>{dist?.nombre ?? '—'}</strong>
          <div className="muted" style={{ fontSize: '0.85em' }}>
            Contacto OV:{' '}
            {orden.contacto_nombre || dist?.contacto_nombre || '—'} ·{' '}
            {displayPhone(orden.contacto_telefono || dist?.telefono || '')}
            {dist?.zona ? ` · ${dist.zona}` : ''}
          </div>
          {dist &&
          (orden.contacto_nombre !== dist.contacto_nombre ||
            orden.contacto_telefono !== dist.telefono) ? (
            <div className="muted" style={{ fontSize: '0.8em' }}>
              Catálogo: {dist.contacto_nombre || '—'} ·{' '}
              {displayPhone(dist.telefono)}
            </div>
          ) : null}
        </div>
        <div>
          <div className="dim">Vendedora</div>
          <strong>{vend?.nombre ?? '—'}</strong>
          <div className="muted" style={{ fontSize: '0.85em' }}>
            {orden.fecha}
          </div>
        </div>
        <div>
          <div className="dim">Estado</div>
          <OrdenBadge estado={orden.estado} />
          <div
            className="muted"
            style={{ fontSize: '0.85em', marginTop: '0.25rem' }}
          >
            Pago: {labelEstadoPagoOrden(orden.estado_pago)}
          </div>
        </div>
        <div>
          <div className="dim">Condiciones (pactadas · OV)</div>
          <strong>
            {displayCondicionesPago(
              orden.condiciones_credito,
              orden.dias_credito,
            )}
          </strong>
          <div
            className="muted"
            style={{ fontSize: '0.8em', marginTop: '0.25rem' }}
          >
            {esCreditoOv(orden)
              ? 'Crédito: puedes autorizar despacho sin cobro, o confirmar cobro si ya depositó'
              : 'Contado: confirma cobro (depósito) para liberar el plan'}
          </div>
        </div>
      </div>

      <div>
        <strong>Productos del pedido</strong>
        <div
          className="table-wrap"
          style={{ marginTop: '0.45rem', boxShadow: 'none' }}
        >
          <table className="data">
            <thead>
              <tr>
                <th>Producto</th>
                <th>Lista</th>
                <th>Cant.</th>
                <th>Precio</th>
                <th>Importe</th>
              </tr>
            </thead>
            <tbody>
              {formato.lineas.length === 0 ? (
                <tr>
                  <td colSpan={5} className="muted">
                    Sin líneas
                  </td>
                </tr>
              ) : (
                formato.lineas.map((l) => (
                  <tr key={`${l.id_producto}-${l.tipo_precio}`}>
                    <td>{l.producto}</td>
                    <td>{TIPO_PRECIO_LABEL[l.tipo_precio]}</td>
                    <td>{l.cantidad}</td>
                    <td>{formatMoneyMx(l.precio_unitario)}</td>
                    <td>{formatMoneyMx(l.importe)}</td>
                  </tr>
                ))
              )}
              <tr>
                <td colSpan={4}>
                  <strong>Total</strong>
                </td>
                <td>
                  <strong>{formatMoneyMx(formato.totalImporte)}</strong>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div>
        <strong>Pedido / soporte</strong>
        <div style={{ marginTop: '0.35rem' }}>
          {orden.soporte_data && orden.soporte_nombre ? (
            <a
              className="linkish"
              href={orden.soporte_data}
              download={orden.soporte_nombre}
            >
              {orden.soporte_nombre}
            </a>
          ) : (
            <span className="muted">Sin adjunto</span>
          )}
          {orden.soporte_notas ? (
            <div className="muted" style={{ marginTop: '0.25rem' }}>
              {orden.soporte_notas}
            </div>
          ) : null}
        </div>
      </div>

      <PaymentDataReadonly
        variant="cobro"
        title="Cuenta de la empresa"
        hint="El distribuidor deposita aquí. Verifica referencia antes de confirmar el cobro."
        nombre={orden.pago_nombre}
        clabe={orden.pago_clabe}
        referencia={orden.pago_referencia}
      />
    </div>
  )
}
