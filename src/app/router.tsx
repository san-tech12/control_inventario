import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from '../components/AppLayout'
import { RequireAuth } from '../components/RequireAuth'
import { LoginPage } from '../pages/LoginPage'
import { AdminDashboard } from '../pages/admin/AdminDashboard'
import { UsuariosPage } from '../pages/admin/UsuariosPage'
import { BodegasPage } from '../pages/admin/BodegasPage'
import { MapaPlantaPage } from '../pages/admin/MapaPlantaPage'
import { ProveedoresAdminPage } from '../pages/admin/ProveedoresAdminPage'
import { DistribuidoresPage } from '../pages/admin/DistribuidoresPage'
import { ProductosPage } from '../pages/admin/ProductosPage'
import { IngredientesPage } from '../pages/admin/IngredientesPage'
import { ReportesPage } from '../pages/admin/ReportesPage'
import { ComprasAdminPage } from '../pages/admin/ComprasAdminPage'
import { OrdenesAdminPage } from '../pages/admin/OrdenesAdminPage'
import { ComprasPage } from '../pages/comprador/ComprasPage'
import { NuevaCompraPage } from '../pages/comprador/NuevaCompraPage'
import { DetalleCompraPage } from '../pages/comprador/DetalleCompraPage'
import { ProveedoresCompradorPage } from '../pages/comprador/ProveedoresCompradorPage'
import { InsumosCompradorPage } from '../pages/comprador/InsumosCompradorPage'
import { ProduccionesPage } from '../pages/produccion/ProduccionesPage'
import { NuevaProduccionPage } from '../pages/produccion/NuevaProduccionPage'
import { ProductosProduccionPage } from '../pages/produccion/ProductosProduccionPage'
import { MermaPage } from '../pages/produccion/MermaPage'
import { EtiquetaLotePage } from '../pages/produccion/EtiquetaLotePage'
import { AlmacenOrdenesPage } from '../pages/almacen/AlmacenOrdenesPage'
import { AlmacenDetallePage } from '../pages/almacen/AlmacenDetallePage'
import { EntradaInsumoPage } from '../pages/almacen/EntradaInsumoPage'
import { UbicarProduccionPage } from '../pages/almacen/UbicarProduccionPage'
import { DistribuidoresAlmacenPage } from '../pages/almacen/DistribuidoresAlmacenPage'
import { ConteoPage } from '../pages/almacen/ConteoPage'
import { RetirosPage } from '../pages/almacen/RetirosPage'
import { PickerOrdenesPage } from '../pages/picker/PickerOrdenesPage'
import { PickerDetallePage } from '../pages/picker/PickerDetallePage'
import { MontacargasPage } from '../pages/montacargas/MontacargasPage'
import { CatalogoPage } from '../pages/vendedor/CatalogoPage'
import { NuevaOrdenPage } from '../pages/vendedor/NuevaOrdenPage'
import { HistorialPage } from '../pages/vendedor/HistorialPage'
import { ProfilePage } from '../pages/ProfilePage'

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />

        <Route
          element={
            <RequireAuth>
              <AppLayout />
            </RequireAuth>
          }
        >
          <Route path="/perfil" element={<ProfilePage />} />
          <Route
            path="/admin"
            element={
              <RequireAuth roles={['Administrador']}>
                <AdminDashboard />
              </RequireAuth>
            }
          />
          <Route
            path="/admin/usuarios"
            element={
              <RequireAuth roles={['Administrador']}>
                <UsuariosPage />
              </RequireAuth>
            }
          />
          <Route
            path="/admin/bodegas"
            element={
              <RequireAuth roles={['Administrador']}>
                <BodegasPage />
              </RequireAuth>
            }
          />
          <Route
            path="/admin/mapa"
            element={
              <RequireAuth roles={['Administrador', 'Encargado de Almacén']}>
                <MapaPlantaPage />
              </RequireAuth>
            }
          />
          <Route
            path="/admin/proveedores"
            element={
              <RequireAuth roles={['Administrador']}>
                <ProveedoresAdminPage />
              </RequireAuth>
            }
          />
          <Route
            path="/admin/distribuidores"
            element={
              <RequireAuth roles={['Administrador']}>
                <DistribuidoresPage />
              </RequireAuth>
            }
          />
          <Route
            path="/admin/productos"
            element={
              <RequireAuth roles={['Administrador']}>
                <ProductosPage />
              </RequireAuth>
            }
          />
          <Route
            path="/admin/ingredientes"
            element={
              <RequireAuth roles={['Administrador']}>
                <IngredientesPage />
              </RequireAuth>
            }
          />
          <Route
            path="/admin/reportes"
            element={
              <RequireAuth roles={['Administrador']}>
                <ReportesPage />
              </RequireAuth>
            }
          />
          <Route
            path="/admin/compras"
            element={
              <RequireAuth roles={['Administrador']}>
                <ComprasAdminPage />
              </RequireAuth>
            }
          />
          <Route
            path="/admin/ordenes"
            element={
              <RequireAuth roles={['Administrador']}>
                <OrdenesAdminPage />
              </RequireAuth>
            }
          />

          <Route
            path="/comprador"
            element={
              <RequireAuth roles={['Comprador']}>
                <ComprasPage />
              </RequireAuth>
            }
          />
          <Route
            path="/comprador/insumos"
            element={
              <RequireAuth roles={['Comprador']}>
                <InsumosCompradorPage />
              </RequireAuth>
            }
          />
          <Route
            path="/comprador/nueva"
            element={
              <RequireAuth roles={['Comprador']}>
                <NuevaCompraPage />
              </RequireAuth>
            }
          />
          <Route
            path="/comprador/compras/:id"
            element={
              <RequireAuth roles={['Comprador']}>
                <DetalleCompraPage />
              </RequireAuth>
            }
          />
          <Route
            path="/comprador/proveedores"
            element={
              <RequireAuth roles={['Comprador']}>
                <ProveedoresCompradorPage />
              </RequireAuth>
            }
          />

          <Route
            path="/produccion"
            element={
              <RequireAuth roles={['Encargado de Producción']}>
                <ProduccionesPage />
              </RequireAuth>
            }
          />
          <Route
            path="/produccion/productos"
            element={
              <RequireAuth roles={['Encargado de Producción']}>
                <ProductosProduccionPage />
              </RequireAuth>
            }
          />
          <Route
            path="/produccion/nueva"
            element={
              <RequireAuth roles={['Encargado de Producción']}>
                <NuevaProduccionPage />
              </RequireAuth>
            }
          />
          <Route
            path="/produccion/merma"
            element={
              <RequireAuth roles={['Encargado de Producción']}>
                <MermaPage />
              </RequireAuth>
            }
          />
          <Route
            path="/produccion/lote/:id"
            element={
              <RequireAuth roles={['Encargado de Producción']}>
                <EtiquetaLotePage />
              </RequireAuth>
            }
          />

          <Route
            path="/almacen"
            element={
              <RequireAuth roles={['Encargado de Almacén']}>
                <AlmacenOrdenesPage />
              </RequireAuth>
            }
          />
          <Route
            path="/almacen/mapa"
            element={
              <RequireAuth roles={['Encargado de Almacén', 'Administrador']}>
                <MapaPlantaPage />
              </RequireAuth>
            }
          />
          <Route
            path="/almacen/ordenes/:id"
            element={
              <RequireAuth roles={['Encargado de Almacén']}>
                <AlmacenDetallePage />
              </RequireAuth>
            }
          />
          <Route
            path="/almacen/entrada"
            element={
              <RequireAuth roles={['Encargado de Almacén']}>
                <EntradaInsumoPage />
              </RequireAuth>
            }
          />
          <Route
            path="/almacen/ubicar"
            element={
              <RequireAuth roles={['Encargado de Almacén']}>
                <UbicarProduccionPage />
              </RequireAuth>
            }
          />
          <Route
            path="/almacen/distribuidores"
            element={
              <RequireAuth roles={['Encargado de Almacén']}>
                <DistribuidoresAlmacenPage />
              </RequireAuth>
            }
          />
          <Route
            path="/almacen/conteo"
            element={
              <RequireAuth roles={['Encargado de Almacén']}>
                <ConteoPage />
              </RequireAuth>
            }
          />
          <Route
            path="/almacen/retiros"
            element={
              <RequireAuth roles={['Encargado de Almacén']}>
                <RetirosPage />
              </RequireAuth>
            }
          />

          <Route
            path="/picker"
            element={
              <RequireAuth roles={['Picker']}>
                <PickerOrdenesPage />
              </RequireAuth>
            }
          />
          <Route
            path="/picker/ordenes/:id"
            element={
              <RequireAuth roles={['Picker']}>
                <PickerDetallePage />
              </RequireAuth>
            }
          />

          <Route
            path="/montacargas"
            element={
              <RequireAuth roles={['Operador de Montacargas']}>
                <MontacargasPage />
              </RequireAuth>
            }
          />

          <Route
            path="/vendedor"
            element={
              <RequireAuth roles={['Vendedor']}>
                <CatalogoPage />
              </RequireAuth>
            }
          />
          <Route
            path="/vendedor/nueva-orden"
            element={
              <RequireAuth roles={['Vendedor']}>
                <NuevaOrdenPage />
              </RequireAuth>
            }
          />
          <Route
            path="/vendedor/historial"
            element={
              <RequireAuth roles={['Vendedor']}>
                <HistorialPage />
              </RequireAuth>
            }
          />
        </Route>

        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
