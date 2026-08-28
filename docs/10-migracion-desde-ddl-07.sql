-- Migración incremental si ya creaste las tablas del documento 07.
-- Si partes de cero, usa mejor: 10-schema-actualizado.sql

ALTER TABLE Usuario
    ADD COLUMN IF NOT EXISTS username VARCHAR(50),
    ADD COLUMN IF NOT EXISTS password VARCHAR(255),
    ADD COLUMN IF NOT EXISTS foto TEXT,
    ADD COLUMN IF NOT EXISTS frase VARCHAR(120) NOT NULL DEFAULT '';

ALTER TABLE Proveedor
    ADD COLUMN IF NOT EXISTS id_usuario_registro INT REFERENCES Usuario(id_usuario);

ALTER TABLE Bodega
    ADD COLUMN IF NOT EXISTS color VARCHAR(7) NOT NULL DEFAULT '#2196F3',
    ADD COLUMN IF NOT EXISTS temp_min DECIMAL(5,2),
    ADD COLUMN IF NOT EXISTS temp_max DECIMAL(5,2),
    ADD COLUMN IF NOT EXISTS capacidad_tarimas INT NOT NULL DEFAULT 1;

ALTER TABLE Bodega
    DROP CONSTRAINT IF EXISTS bodega_temp_check;
ALTER TABLE Bodega
    ADD CONSTRAINT bodega_temp_check
    CHECK (temp_min IS NULL OR temp_max IS NULL OR temp_min <= temp_max);

ALTER TABLE Ingrediente
    ADD COLUMN IF NOT EXISTS tipo VARCHAR(20) NOT NULL DEFAULT 'materia_prima';

ALTER TABLE Ingrediente
    DROP CONSTRAINT IF EXISTS ingrediente_tipo_check;

ALTER TABLE Ingrediente
    ADD CONSTRAINT ingrediente_tipo_check
    CHECK (tipo IN ('materia_prima', 'empaque', 'equipo'));

ALTER TABLE Producto
    ADD COLUMN IF NOT EXISTS precio_unitario DECIMAL(10,2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS activo BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS tipo_producto VARCHAR(20) NOT NULL DEFAULT 'guiso',
    ADD COLUMN IF NOT EXISTS id_ingrediente_origen INT REFERENCES Ingrediente(id_ingrediente);

ALTER TABLE Producto DROP CONSTRAINT IF EXISTS producto_tipo_check;
ALTER TABLE Producto
    ADD CONSTRAINT producto_tipo_check
    CHECK (tipo_producto IN ('guiso', 'accesorio'));

-- Ampliar estados de OrdenCarga (recrear CHECK)
ALTER TABLE OrdenCarga DROP CONSTRAINT IF EXISTS ordencarga_estado_check;
ALTER TABLE OrdenCarga
    ALTER COLUMN estado TYPE VARCHAR(30);
ALTER TABLE OrdenCarga
    ADD CONSTRAINT ordencarga_estado_check CHECK (estado IN (
        'Borrador',
        'Pendiente de surtido',
        'En surtido',
        'En traslado',
        'Cargada',
        'En ruta',
        'Cerrada',
        'Conciliada'
    ));

ALTER TABLE MovimientoCarga
    ALTER COLUMN hora_inicio DROP NOT NULL;

CREATE TABLE IF NOT EXISTS SolicitudCarga (
    id_solicitud SERIAL PRIMARY KEY,
    id_orden_carga INT NOT NULL REFERENCES OrdenCarga(id_orden_carga),
    id_producto INT NOT NULL REFERENCES Producto(id_producto),
    cantidad DECIMAL(10,2) NOT NULL CHECK (cantidad > 0)
);

CREATE TABLE IF NOT EXISTS MovimientoInventario (
    id_movimiento_inv SERIAL PRIMARY KEY,
    tipo VARCHAR(30) NOT NULL CHECK (tipo IN (
        'entrada_insumo', 'salida_producto', 'produccion', 'merma', 'ajuste'
    )),
    id_lote_insumo INT REFERENCES LoteInsumo(id_lote_insumo),
    id_lote_producto INT REFERENCES LoteProducto(id_lote_producto),
    cantidad DECIMAL(10,2) NOT NULL CHECK (cantidad > 0),
    id_orden_carga INT REFERENCES OrdenCarga(id_orden_carga),
    id_usuario INT NOT NULL REFERENCES Usuario(id_usuario),
    fecha DATE NOT NULL DEFAULT CURRENT_DATE,
    nota VARCHAR(200) NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS Notificacion (
    id_notificacion SERIAL PRIMARY KEY,
    id_orden_carga INT REFERENCES OrdenCarga(id_orden_carga),
    rol_destino VARCHAR(50) NOT NULL,
    id_usuario_destino INT REFERENCES Usuario(id_usuario),
    mensaje TEXT NOT NULL,
    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    leida BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS FacturaDistribuidor (
    id_factura SERIAL PRIMARY KEY,
    folio VARCHAR(20) NOT NULL UNIQUE,
    id_distribuidor INT NOT NULL REFERENCES Distribuidor(id_distribuidor),
    id_orden_carga INT NOT NULL REFERENCES OrdenCarga(id_orden_carga),
    fecha DATE NOT NULL DEFAULT CURRENT_DATE,
    total_unidades DECIMAL(10,2) NOT NULL CHECK (total_unidades >= 0),
    total_importe DECIMAL(12,2) NOT NULL CHECK (total_importe >= 0),
    resumen VARCHAR(255) NOT NULL DEFAULT '',
    estado VARCHAR(20) NOT NULL DEFAULT 'pendiente'
        CHECK (estado IN ('pendiente', 'registrada', 'pagada')),
    UNIQUE (id_orden_carga)
);

-- Flujo compra → recepción: pedido no crea lote hasta verificación de almacén
ALTER TABLE Compra
    ADD COLUMN IF NOT EXISTS estado VARCHAR(20) NOT NULL DEFAULT 'recibida',
    ADD COLUMN IF NOT EXISTS fecha_estimada_llegada DATE;

ALTER TABLE Compra DROP CONSTRAINT IF EXISTS compra_estado_check;
ALTER TABLE Compra
    ADD CONSTRAINT compra_estado_check
    CHECK (estado IN ('pedida', 'en_transito', 'recibida', 'cancelada'));

ALTER TABLE DetalleCompra
    ADD COLUMN IF NOT EXISTS id_tarima_sugerida INT REFERENCES Tarima(id_tarima);

-- Caducidad ya no va en el pedido; solo en LoteInsumo al recibir
ALTER TABLE DetalleCompra
    DROP COLUMN IF EXISTS fecha_caducidad_esperada;

ALTER TABLE Compra
    ADD COLUMN IF NOT EXISTS presupuesto_nombre VARCHAR(120),
    ADD COLUMN IF NOT EXISTS presupuesto_mime VARCHAR(80),
    ADD COLUMN IF NOT EXISTS presupuesto_data TEXT,
    ADD COLUMN IF NOT EXISTS presupuesto_notas VARCHAR(255);

ALTER TABLE Compra
    ADD COLUMN IF NOT EXISTS estado_pago VARCHAR(20) NOT NULL DEFAULT 'pagada',
    ADD COLUMN IF NOT EXISTS id_usuario_pago INT REFERENCES Usuario(id_usuario),
    ADD COLUMN IF NOT EXISTS fecha_pago DATE;

ALTER TABLE Compra DROP CONSTRAINT IF EXISTS compra_estado_pago_check;
ALTER TABLE Compra
    ADD CONSTRAINT compra_estado_pago_check
    CHECK (estado_pago IN ('por_pagar', 'pagada'));

-- Producción → bahía prevista → almacén confirma (stock vendible solo si ubicado)
ALTER TABLE LoteProducto
    ADD COLUMN IF NOT EXISTS estado_ubicacion VARCHAR(20) NOT NULL DEFAULT 'ubicado';

ALTER TABLE LoteProducto DROP CONSTRAINT IF EXISTS loteproducto_estado_ubicacion_check;
ALTER TABLE LoteProducto
    ADD CONSTRAINT loteproducto_estado_ubicacion_check
    CHECK (estado_ubicacion IN ('por_ubicar', 'ubicado'));

ALTER TABLE LoteProducto
    ADD COLUMN IF NOT EXISTS id_usuario_ubicacion INT REFERENCES Usuario(id_usuario),
    ADD COLUMN IF NOT EXISTS fecha_ubicacion DATE;

ALTER TABLE LoteInsumo
    ADD COLUMN IF NOT EXISTS id_usuario_recepcion INT REFERENCES Usuario(id_usuario),
    ADD COLUMN IF NOT EXISTS fecha_recepcion DATE;

-- Anaquel físico = código + nombre + pasillo
ALTER TABLE Tarima
    ADD COLUMN IF NOT EXISTS nombre VARCHAR(100) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS pasillo VARCHAR(60) NOT NULL DEFAULT '';

UPDATE Tarima SET nombre = codigo WHERE nombre = '' OR nombre IS NULL;

ALTER TABLE Distribuidor
    ADD COLUMN IF NOT EXISTS muelle VARCHAR(120) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS id_usuario_registro INT REFERENCES Usuario(id_usuario);

ALTER TABLE Montacargas
    ADD COLUMN IF NOT EXISTS id_usuario INT REFERENCES Usuario(id_usuario);

ALTER TABLE OrdenCarga
    ADD COLUMN IF NOT EXISTS estado_pago VARCHAR(20) NOT NULL DEFAULT 'pagada',
    ADD COLUMN IF NOT EXISTS id_usuario_pago INT REFERENCES Usuario(id_usuario),
    ADD COLUMN IF NOT EXISTS fecha_pago DATE,
    ADD COLUMN IF NOT EXISTS soporte_nombre VARCHAR(120),
    ADD COLUMN IF NOT EXISTS soporte_mime VARCHAR(80),
    ADD COLUMN IF NOT EXISTS soporte_data TEXT,
    ADD COLUMN IF NOT EXISTS soporte_notas VARCHAR(255);

ALTER TABLE OrdenCarga DROP CONSTRAINT IF EXISTS ordencarga_estado_pago_check;
ALTER TABLE OrdenCarga
    ADD CONSTRAINT ordencarga_estado_pago_check
    CHECK (estado_pago IN ('por_pagar', 'pagada'));

-- Producto accesorio + DetalleCarga dual origen
ALTER TABLE DetalleCarga
    ALTER COLUMN id_lote_producto DROP NOT NULL,
    ADD COLUMN IF NOT EXISTS id_lote_insumo INT REFERENCES LoteInsumo(id_lote_insumo);

ALTER TABLE DetalleCarga DROP CONSTRAINT IF EXISTS detallecarga_origen_check;
ALTER TABLE DetalleCarga
    ADD CONSTRAINT detallecarga_origen_check CHECK (
        (id_lote_producto IS NOT NULL AND id_lote_insumo IS NULL)
        OR (id_lote_producto IS NULL AND id_lote_insumo IS NOT NULL)
    );

ALTER TABLE Compra
    ADD COLUMN IF NOT EXISTS pago_nombre VARCHAR(120),
    ADD COLUMN IF NOT EXISTS pago_clabe VARCHAR(18),
    ADD COLUMN IF NOT EXISTS pago_referencia VARCHAR(80);

ALTER TABLE OrdenCarga
    ADD COLUMN IF NOT EXISTS pago_nombre VARCHAR(120),
    ADD COLUMN IF NOT EXISTS pago_clabe VARCHAR(18),
    ADD COLUMN IF NOT EXISTS pago_referencia VARCHAR(80);
