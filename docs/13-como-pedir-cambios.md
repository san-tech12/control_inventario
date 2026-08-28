# Cómo pedir cambios (guía rápida)

Frases que funcionan bien con el agente en este proyecto. Copia, adapta y pega en **Agent mode**.

---

## Antes de pedir

1. Di **pantalla o rol** (`admin/bodegas`, `mapa`, `torre almacén`, `picker`…).
2. Di si es **demo** (seed / copy) o **flujo real** (regla de negocio).
3. Si algo ya quedó bien en una pantalla: *“igual que en X”* o *“unificar con el patrón de Productos”*.

---

## Botones (jerarquía)

```
Unifica botones con btn-primary · btn-nav · btn-secondary · btn-ghost.
Links que solo navegan → btn-nav. Crear / acción principal → btn-primary.
Confirmar positivo → btn-secondary. Cancelar → btn-ghost.
```

```
En [pantalla], quita “Volver a lista” del footer y deja Torre / Bodegas en el header con btn-nav.
```

---

## Arquitectura de información (listados)

```
Aplica el patrón: page-header → ListFilter + chips de estado → tabla limpia → modal de detalle.
Sin filtros en columnas. Chips: Todos | En curso | …
```

```
Unifica la IA de botones y listados en las demás pantallas de [rol] como en Catálogo / Bodegas.
```

```
Hub de acciones: botón + que abre modal de intención (Ajustar precio | Añadir accesorio | …).
```

---

## Glosario / copy (demo)

```
En toda la UI: di “anaquel”, no “placa” ni “tarima” (tarima solo en código/modelo).
```

```
Etiquetas del mapa: Pasillo A1 / B1 · B2 / C1 visibles; tipografía más grande y contraste alto.
```

```
Códigos: MU-xx = muelle, MC-xx = montacargas, F-001 / N-004 = anaquel.
```

---

## Seed / demo

```
Añade en seed el anaquel N-004 en Bodega Norte, pasillo B2, estado disponible (vacío para explicar ocupación).
```

```
Solo UI + seed; no cambies el contrato de la API salvo que lo pida.
```

---

## Mapa en planta

```
En el mapa: misma nomenclatura que Bodegas (anaquel, pasillo, muelle).
Rótulos de pasillo con código en las tres bodegas; tipografía legible (fondo si hace falta).
```

```
Header del mapa: btn-nav a Bodegas (admin) o Torre (almacén). Sin links duplicados en el panel.
```

---

## Alcance y modo

```
Agent mode. Solo front/demo. No commits hasta que diga “commit”.
```

```
Commit con mensaje claro; no hagas push.
```

```
Continúa la unificación pendiente de [lista de pantallas].
```

---

## Plantilla corta

```
Pantalla: …
Qué: …
Igual que: …
No tocar: …
```

Ejemplo:

```
Pantalla: Torre de almacén + Compras
Qué: ListFilter + chips por estado; headers con btn-nav Torre/Compras
Igual que: ProductosPage / BodegasPage
No tocar: backend ni reglas de pago
```

---

## Pendiente típico (retomar)

- Unificar headers `btn-nav` y chips en Torre, Compras y roles restantes.
- Revisar “Volver” → nombre del destino (Torre, Compras, …).
- CTAs sueltos (p. ej. “Añadir producto” → `btn-primary` donde corresponda).
