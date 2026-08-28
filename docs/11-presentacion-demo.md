# Presentación demo — Control de Inventario (Tacos de canasta)

Guion para el mentor. Datos en memoria: **F5 reinicia**; al cambiar de rol **no** recargar (misma pestaña).

## Arranque

```bash
cd control_inventario
npm install   # si hace falta
npm run dev
```

Contraseña de todos: `demo`

Login: botones **1 · Venta … 5 · Almacén** (flujo OV). Prueba sin UI: `npm run test:flujo`.

---

## Glosario (decir al inicio · 30 s)

| Término en la app | Qué es | Qué no es |
|-------------------|--------|-----------|
| **Anaquel** | Ubicación de stock en bodega (código F-001, N-004…) | No es la “tarima” del montacargas |
| **Muelle** | Rampa donde se carga al cliente (por cada OV) | No es el anaquel de stock |
| **Montacargas** | Equipo + operador que lleva anaquel → muelle | — |

> El producto vive en el **anaquel**. El camión carga en el **muelle**. El montacargas **mueve** de uno al otro.

---

## Bloque A — Flujo OV (historia principal · ~5 min)

| Paso | Login | Pantalla | Qué mostrar / decir |
|------|-------|----------|---------------------|
| 1 (opc.) | `diana.vende` | Generar orden de venta | Pedido + datos de cobro → Enviar a pago |
| 2 | `ana.admin` | **Ingresos · clientes** | OV-1 tiene crédito en seed: **Confirmar cobro** (demo) o **Autorizar despacho a crédito**. Ambos publican plan FEFO + muelle. Si usas crédito, el cobro queda en **Cartera** |
| 3 | `pedro.picker` | Órdenes por surtir | Surtir → Confirmar. MC se asigna solo |
| 4 | `miguel.monta` | Movimientos | Iniciar viaje (**Anaquel → muelle**) → Finalizar en muelle. Opcional: **Reportar imprevisto** |
| 5 | `luis.almacen` | Torre de almacén | Supervisa → **Cerrar despacho** (libera muelle + factura) |

Seed: solo **OV-1** por autorizar; resto ya “En ruta”. Muelles y MC libres.

### Mensaje clave

> Admin libera el piso (cobro **o** crédito autorizado): plan + muelle; picker confirma; montacargas ejecuta; almacén cierra. El dinero pendiente de crédito se ve en **Cartera**.

Opcional en Almacén: **Muelles / rutas** → tablero libre/ocupado + **OV en carga hoy** (sin catálogo de rutas).

---

## Bloque B — Producción (cierre del día · ~4 min)

Narrativa: producir no es lo mismo que etiquetar y liberar a Almacén.

| Paso | Login | Pantalla | Qué mostrar |
|------|-------|----------|-------------|
| 1 | `patricia.prod` | **Nueva producción** | Solo insumos OK/faltante. Cantidad **sugerida** (pedidos abiertos + mínimo − stock − pipeline). **Sin** caducidad ni etiqueta aquí |
| 2 | misma | **Producciones del día** | Seed: **LP-5** en cierre. Orden de lista: pendientes de etiquetar primero |
| 3 | misma | Cerrar jornada | **1 Merma** (0 permitido) → **2 Caducidad** → **3 Generar etiqueta** → **4 Listo para Almacén** |
| 4 | `luis.almacen` | **Por ubicar** | Aviso de producción. Asigna **anaquel** → stock vendible |

### Mensaje clave

> Nueva producción valida insumos. Al cierre: merma, caducidad, etiqueta y recién entonces Almacén recoge y ubica en anaquel.

Precio de venta del guiso: lo define **Admin → Catálogo**, no Producción.

---

## Bloque C — Si sobra tiempo (~2–3 min c/u)

### Caducidad / retiro (Almacén)

1. `luis.almacen` → **Retiros / caducidad** (o alerta)
2. Seed: **LP-2** Taco chicharrón caducado
3. Retirar → baja stock; picker ya no lo surte

### Conteo

`luis.almacen` → Conteo por **anaquel** (contenido + supervisor + historial).

### Dinero (Admin)

- **Ingresos · clientes** = cobro OV  
- **Egresos · proveedores** = pago a proveedor  
- ETA lejana de compra **no** congela anaquel  
- Dashboard → Cargas: solo **ver** imprevistos (los reporta Montacargas / Almacén)  

---

## Orden sugerido del día (~12–15 min)

1. Glosario anaquel / muelle / MC (30 s)  
2. **Bloque A** flujo OV (5 min)  
3. **Bloque B** producción + ubicar (4 min)  
4. Un secundario si preguntan (caducidad o ingresos/egresos)  
5. Limitaciones: mock en memoria, F5 reinicia  

---

## Credenciales

| Usuario | Rol | Atajo login |
|---------|-----|-------------|
| `diana.vende` | Vendedor | 1 · Venta |
| `ana.admin` | Administrador | 2 · Cobro |
| `pedro.picker` | Picker | 3 · Picker |
| `miguel.monta` | Montacargas | 4 · Monta |
| `luis.almacen` | Almacén | 5 · Almacén |
| `patricia.prod` | Producción | (menú / login manual) |
| `carlos.compra` | Comprador | — |
| `rosa.monta` | Montacargas MC-03 | — |

Password: `demo`

---

## Limitaciones (decir con claridad)

- Sin BD real aún (mock + algo en `localStorage`)
- Borrador para validar flujos y pantallas
- F5 pierde el progreso de la sesión

## Docs de apoyo

| Doc | Uso |
|-----|-----|
| `README.md` | Arranque corto |
| `docs/08-implementacion-borrador.md` | Bitácora |
| `docs/10-cambios-ddl.md` + schema SQL | Impacto BD |
| Este archivo | Guion mentor |
