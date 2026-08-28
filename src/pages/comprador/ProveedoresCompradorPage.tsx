import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { ListFilter } from '../../components/ListFilter'
import { useDataStore } from '../../data/DataStore'
import { PhoneField } from '../../components/PhoneField'
import { displayPhone } from '../../utils/format'
import { matchesSearch } from '../../utils/search'
import './ComprasPage.css'

export function ProveedoresCompradorPage() {
  const { user } = useAuth()
  const { data, addProveedor } = useDataStore()
  const [nombre, setNombre] = useState('')
  const [contactoNombre, setContactoNombre] = useState('')
  const [telefono, setTelefono] = useState('')
  const [msg, setMsg] = useState('')
  const [q, setQ] = useState('')

  const filas = useMemo(() => {
    return data.proveedores.map((p) => {
      const compras = data.compras
        .filter((c) => c.id_proveedor === p.id_proveedor)
        .sort((a, b) => b.id_compra - a.id_compra)
      const ultima = compras[0]
      const ultimoDetalle = ultima
        ? data.detallesCompra.find((d) => d.id_compra === ultima.id_compra)
        : null
      const ultimoInsumo = ultimoDetalle
        ? data.ingredientes.find(
            (i) => i.id_ingrediente === ultimoDetalle.id_ingrediente,
          )
        : null
      return {
        proveedor: p,
        count: compras.length,
        ultimoInsumo,
      }
    })
  }, [data])

  const filasFiltradas = useMemo(
    () =>
      filas.filter(({ proveedor: p, ultimoInsumo }) =>
        matchesSearch(
          q,
          p.nombre,
          p.contacto_nombre,
          p.telefono,
          ultimoInsumo?.nombre,
        ),
      ),
    [filas, q],
  )

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!nombre.trim() || telefono.length < 10 || !user) return
    addProveedor({
      nombre: nombre.trim(),
      contacto_nombre: contactoNombre.trim(),
      telefono,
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
    setNombre('')
    setContactoNombre('')
    setTelefono('')
    setMsg('Proveedor registrado. Ya puedes usarlo en una nueva compra.')
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Catálogo de proveedores</h1>
          <p>Consulta o alta; también desde un nuevo pedido de compra.</p>
        </div>
        <div className="reponer-actions">
          <Link to="/comprador/insumos" className="btn btn-nav">
            Ver insumos / stock
          </Link>
          <Link to="/comprador/nueva" className="btn btn-primary">
            Nueva compra
          </Link>
        </div>
      </div>

      <form className="card stack" onSubmit={onSubmit}>
        <h2>Nuevo proveedor</h2>
        <div className="form-grid">
          <div className="field">
            <label>Nombre</label>
            <input value={nombre} onChange={(e) => setNombre(e.target.value)} />
          </div>
          <div className="field">
            <label>Contacto</label>
            <input
              value={contactoNombre}
              onChange={(e) => setContactoNombre(e.target.value)}
              placeholder="Nombre de la persona"
            />
          </div>
          <PhoneField
            label="Teléfono"
            value={telefono}
            onChange={setTelefono}
          />
        </div>
        {msg ? <div className="alert success">{msg}</div> : null}
        <button
          type="submit"
          className="btn btn-primary"
          disabled={!nombre.trim() || telefono.length < 10}
        >
          Agregar proveedor
        </button>
      </form>

      <ListFilter
        value={q}
        onChange={setQ}
        placeholder="Buscar proveedor, contacto o insumo…"
        resultCount={filasFiltradas.length}
        totalCount={filas.length}
      />

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Proveedor</th>
              <th>Contacto</th>
              <th>Teléfono</th>
              <th>Compras</th>
              <th>Último insumo</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filasFiltradas.length === 0 ? (
              <tr>
                <td colSpan={6} className="muted">
                  Sin resultados.
                </td>
              </tr>
            ) : (
              filasFiltradas.map(({ proveedor: p, count, ultimoInsumo }) => (
                <tr key={p.id_proveedor}>
                  <td>{p.nombre}</td>
                  <td>{p.contacto_nombre || '—'}</td>
                  <td className="mono">{displayPhone(p.telefono)}</td>
                  <td>{count}</td>
                  <td>
                    {ultimoInsumo ? (
                      <Link
                        className="linkish"
                        to={`/comprador/insumos?insumo=${ultimoInsumo.id_ingrediente}`}
                      >
                        {ultimoInsumo.nombre}
                      </Link>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>
                    <div className="reponer-actions">
                      <Link
                        className="btn btn-nav btn-sm"
                        to={
                          ultimoInsumo
                            ? `/comprador/insumos?insumo=${ultimoInsumo.id_ingrediente}`
                            : '/comprador/insumos'
                        }
                      >
                        Ver stock
                      </Link>
                      <Link
                        className="btn btn-primary btn-sm"
                        to={`/comprador/nueva?proveedor=${p.id_proveedor}${
                          ultimoInsumo
                            ? `&insumo=${ultimoInsumo.id_ingrediente}`
                            : ''
                        }`}
                      >
                        Nueva compra
                      </Link>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
