import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { BarChart, DonutChart } from '../../components/SimpleCharts'
import { useDataStore } from '../../data/DataStore'
import {
  loteProductoEnStock,
  stockProductoDisponible,
} from '../../data/reposicion'
import './ReportesPage.css'

function money(n: number) {
  return `$${Math.round(n).toLocaleString('es-MX')}`
}

function pct(part: number, whole: number) {
  if (whole <= 0) return '—'
  return `${((part / whole) * 100).toFixed(1)}%`
}

/** Costo unitario estimado de merma ≈ 35% del precio promedio de catálogo. */
function costoUnitarioMerma(precios: number[]) {
  if (precios.length === 0) return 0
  const avg = precios.reduce((s, p) => s + p, 0) / precios.length
  return avg * 0.35
}

export function ReportesPage() {
  const { data } = useDataStore()

  const reporte = useMemo(() => {
    const precios = data.productos.map((p) => p.precio_menudeo)
    const costoUMerma = costoUnitarioMerma(precios)

    const porProducto = data.productos.map((p) => {
      const stock = stockProductoDisponible(data, p.id_producto)
      const vendido = data.detallesCarga.reduce((s, d) => {
        if (d.id_lote_producto != null) {
          const lote = data.lotesProducto.find(
            (l) => l.id_lote_producto === d.id_lote_producto,
          )
          return lote?.id_producto === p.id_producto ? s + d.cantidad : s
        }
        if (d.id_lote_insumo != null && p.tipo_producto === 'accesorio') {
          const lote = data.lotesInsumo.find(
            (l) => l.id_lote_insumo === d.id_lote_insumo,
          )
          return lote?.id_ingrediente === p.id_ingrediente_origen
            ? s + d.cantidad
            : s
        }
        return s
      }, 0)
      return {
        id: p.id_producto,
        nombre: p.nombre,
        stock,
        vendido,
        ingreso: vendido * p.precio_menudeo,
        precio: p.precio_menudeo,
      }
    })

    const porInsumo = data.ingredientes.map((ing) => {
      const stock = data.lotesInsumo
        .filter((l) => l.id_ingrediente === ing.id_ingrediente)
        .reduce((s, l) => s + l.cantidad_disponible, 0)
      return {
        nombre: ing.nombre,
        stock,
        unidad: ing.unidad_medida,
      }
    })

    const mermasProd = data.mermas.filter((m) => m.origen === 'produccion')
    const mermasCarga = data.mermas.filter((m) => m.origen === 'carga')
    const mermasAlmacen = data.mermas.filter((m) => m.origen === 'almacen')
    const uMermaProd = mermasProd.reduce((s, m) => s + m.cantidad, 0)
    const uMermaCarga = mermasCarga.reduce((s, m) => s + m.cantidad, 0)
    const uMermaAlmacen = mermasAlmacen.reduce((s, m) => s + m.cantidad, 0)

    const costoMermaProd = uMermaProd * costoUMerma
    const costoMermaCarga = uMermaCarga * costoUMerma
    const costoMermaAlmacen = uMermaAlmacen * costoUMerma
    const costoMerma = costoMermaProd + costoMermaCarga + costoMermaAlmacen

    const costoComprasInsumos = data.detallesCompra.reduce(
      (s, d) => s + d.cantidad * d.costo_unitario,
      0,
    )
    const ganancias = porProducto.reduce((s, p) => s + p.ingreso, 0)
    const perdidas = costoComprasInsumos + costoMerma
    const margen = ganancias - perdidas

    const facturado = data.facturas.reduce((s, f) => s + f.total_importe, 0)
    const cobrado = data.facturas
      .filter((f) => f.estado === 'pagada')
      .reduce((s, f) => s + f.total_importe, 0)
    const porCobrar = facturado - cobrado

    const proximos = [...data.lotesProducto]
      .filter(
        (l): l is typeof l & { fecha_caducidad: string } =>
          loteProductoEnStock(l) && l.fecha_caducidad != null,
      )
      .sort((a, b) => a.fecha_caducidad.localeCompare(b.fecha_caducidad))
      .slice(0, 5)

    const mejoras: Array<{
      titulo: string
      detalle: string
      prioridad: 'alta' | 'media' | 'baja'
      href?: string
    }> = []

    for (const p of porProducto) {
      if (p.stock <= 0) {
        mejoras.push({
          titulo: `Producir ${p.nombre}`,
          detalle: 'Stock en cero: impacto directo en ingreso potencial.',
          prioridad: 'alta',
          href: '/admin/productos',
        })
      } else if (p.stock < 80) {
        mejoras.push({
          titulo: `Reponer ${p.nombre}`,
          detalle: `Inventario bajo · valor en piso ${money(p.stock * p.precio)}.`,
          prioridad: 'media',
          href: '/admin/productos',
        })
      }
    }

    for (const ing of porInsumo) {
      if (ing.stock <= 20) {
        mejoras.push({
          titulo: `Comprar ${ing.nombre}`,
          detalle:
            ing.stock <= 5
              ? 'Riesgo de paro de línea por falta de insumo.'
              : 'Nivel de cobertura bajo frente a demanda típica.',
          prioridad: ing.stock <= 5 ? 'alta' : 'media',
          href: '/admin/ingredientes',
        })
      }
    }

    if (costoMerma >= 1) {
      mejoras.push({
        titulo: 'Contener pérdida por merma',
        detalle: `${money(costoMerma)} estimados · ${pct(costoMerma, ganancias)} del ingreso.`,
        prioridad: costoMerma >= ganancias * 0.05 ? 'alta' : 'media',
        href: '/almacen/retiros',
      })
    }

    if (porCobrar > 0) {
      mejoras.push({
        titulo: 'Acelerar cobranza',
        detalle: `${money(porCobrar)} pendiente · ${pct(porCobrar, facturado)} de lo facturado.`,
        prioridad: 'media',
        href: '/admin/ordenes',
      })
    }

    const hoy = new Date().toISOString().slice(0, 10)
    const caducaPronto = proximos.filter((l) => {
      const diff =
        (new Date(l.fecha_caducidad).getTime() - new Date(hoy).getTime()) /
        (1000 * 60 * 60 * 24)
      return diff <= 5
    })
    if (caducaPronto.length > 0) {
      mejoras.push({
        titulo: 'Priorizar FEFO',
        detalle: `${caducaPronto.length} lote(s) con caducidad ≤5 días: riesgo de merma monetaria.`,
        prioridad: 'alta',
        href: '/admin/bodegas',
      })
    }

    if (mejoras.length === 0) {
      mejoras.push({
        titulo: 'Sin hallazgos críticos',
        detalle: 'Indicadores dentro de rangos operativos.',
        prioridad: 'baja',
      })
    }

    const prioridadOrden = { alta: 0, media: 1, baja: 2 } as const
    mejoras.sort(
      (a, b) => prioridadOrden[a.prioridad] - prioridadOrden[b.prioridad],
    )

    const origenMermaDominante =
      [
        { label: 'producción', value: costoMermaProd },
        { label: 'carga', value: costoMermaCarga },
        { label: 'almacén', value: costoMermaAlmacen },
      ].sort((a, b) => b.value - a.value)[0] ?? null

    let lectura =
      margen >= 0
        ? `Margen positivo de ${money(margen)} tras costos y merma.`
        : `Margen negativo de ${money(margen)}: costos superan el ingreso.`
    if (costoMerma > 0 && origenMermaDominante && origenMermaDominante.value > 0) {
      lectura += ` La mayor pérdida por merma concentra en ${origenMermaDominante.label} (${money(origenMermaDominante.value)}).`
    }
    if (porCobrar > 0) {
      lectura += ` Cartera por cobrar: ${money(porCobrar)}.`
    }

    return {
      ganancias,
      costoComprasInsumos,
      costoMerma,
      costoMermaProd,
      costoMermaCarga,
      costoMermaAlmacen,
      perdidas,
      margen,
      cobrado,
      porCobrar,
      facturado,
      mejoras,
      lectura,
      mermaSobreIngreso: pct(costoMerma, ganancias),
      margenSobreIngreso: pct(margen, ganancias),
    }
  }, [data])

  return (
    <div className="page reportes-page">
      <div className="page-header">
        <div>
          <h1>Reportes ejecutivos</h1>
          <p>
            Lectura financiera del patio: ingreso, costos, merma y margen para
            priorizar acciones.
          </p>
        </div>
      </div>

      <p className="report-insight">{reporte.lectura}</p>

      <div className="report-kpi-strip">
        <div className="report-kpi">
          <span>Ingreso por surtido</span>
          <strong className="pos">{money(reporte.ganancias)}</strong>
          <em>Base de comparación</em>
        </div>
        <div className="report-kpi">
          <span>Costo de insumos</span>
          <strong className="neg">{money(reporte.costoComprasInsumos)}</strong>
          <em>{pct(reporte.costoComprasInsumos, reporte.ganancias)} del ingreso</em>
        </div>
        <div className="report-kpi">
          <span>Pérdida por merma</span>
          <strong className="neg">{money(reporte.costoMerma)}</strong>
          <em>{reporte.mermaSobreIngreso} del ingreso</em>
        </div>
        <div className="report-kpi">
          <span>Margen operativo</span>
          <strong className={reporte.margen >= 0 ? 'pos' : 'neg'}>
            {money(reporte.margen)}
          </strong>
          <em>{reporte.margenSobreIngreso} del ingreso</em>
        </div>
      </div>

      <div className="report-exec-grid">
        <section className="card stack chart-card">
          <h2>Estructura de resultado</h2>
          <p className="chart-lead">
            Comparativo monetario: ingreso frente a costos y margen residual.
          </p>
          <BarChart
            items={[
              {
                label: 'Ingreso',
                value: reporte.ganancias,
                color: '#4CAF50',
              },
              {
                label: 'Insumos',
                value: reporte.costoComprasInsumos,
                color: '#FF9800',
              },
              {
                label: 'Merma',
                value: reporte.costoMerma,
                color: '#F44336',
              },
              {
                label: 'Margen',
                value: Math.max(0, reporte.margen),
                color: '#2196F3',
              },
            ]}
            formatValue={money}
          />
          <div className="report-mini-kpis">
            <div>
              <span>Costos + merma</span>
              <strong className="neg">{money(reporte.perdidas)}</strong>
            </div>
            <div>
              <span>Cobrado</span>
              <strong className="pos">{money(reporte.cobrado)}</strong>
            </div>
            <div>
              <span>Por cobrar</span>
              <strong>{money(reporte.porCobrar)}</strong>
            </div>
          </div>
        </section>

        <section className="card stack chart-card">
          <h2>Mermas con costo</h2>
          <p className="chart-lead">
            Pérdida estimada en pesos por origen operativo.
          </p>
          <DonutChart
            title="Distribución del costo"
            items={[
              {
                label: 'Producción',
                value: Math.max(reporte.costoMermaProd, 0),
                color: '#F44336',
              },
              {
                label: 'Carga',
                value: Math.max(reporte.costoMermaCarga, 0),
                color: '#FF9800',
              },
              {
                label: 'Almacén',
                value: Math.max(reporte.costoMermaAlmacen, 0),
                color: '#2196F3',
              },
              ...(reporte.costoMerma === 0
                ? [{ label: 'Sin merma', value: 1, color: '#4CAF50' }]
                : []),
            ]}
            centerValue={money(reporte.costoMerma)}
            centerLabel="total $"
          />
          <BarChart
            title="Costo por origen"
            items={[
              {
                label: 'Producción',
                value: reporte.costoMermaProd,
                color: '#F44336',
              },
              {
                label: 'Carga',
                value: reporte.costoMermaCarga,
                color: '#FF9800',
              },
              {
                label: 'Almacén',
                value: reporte.costoMermaAlmacen,
                color: '#2196F3',
              },
            ]}
            formatValue={money}
          />
          {reporte.costoMerma === 0 ? (
            <p className="chart-empty">Sin pérdida monetaria por merma.</p>
          ) : null}
        </section>

        <section className="card stack mejoras-card">
          <div className="mejoras-head">
            <h2>Hallazgos y acciones</h2>
            <span className="muted">{reporte.mejoras.length}</span>
          </div>
          <p className="chart-lead">
            Priorizadas por impacto. Alta primero.
          </p>
          <ul className="mejoras-list mejoras-scroll">
            {reporte.mejoras.map((m) => (
              <li key={m.titulo} className={`mejora prioridad-${m.prioridad}`}>
                <div>
                  <span className="mejora-prio">{m.prioridad}</span>
                  <strong>{m.titulo}</strong>
                  <p>{m.detalle}</p>
                </div>
                {m.href ? (
                  <Link className="btn btn-nav btn-sm" to={m.href}>
                    Ir
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}
