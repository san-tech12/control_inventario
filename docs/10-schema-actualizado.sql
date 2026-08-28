-- =============================================================================
-- Control de Inventario — Tacos de canasta
-- DDL actualizado (PostgreSQL) respecto a docs/07-modelo-logico-ddl
-- =============================================================================
-- Cambios vs DDL original (07):
--   * Usuario: username, password, foto, frase
--   * Proveedor: id_usuario_registro
--   * Ingrediente: tipo (materia_prima | empaque | equipo)
--   * Producto: precio_unitario, activo, tipo_producto, id_ingrediente_origen
--   * DetalleCarga: id_lote_producto nullable + id_lote_insumo (accesorios)
--   * OrdenCarga.estado: + Pendiente de surtido, En surtido, En traslado
--   * SolicitudCarga (pedido por producto antes de FEFO)
--   * MovimientoInventario
--   * Notificacion
--   * FacturaDistribuidor
--   * MovimientoCarga.hora_inicio nullable (se asigna y luego inicia viaje)
--   * Bodega: color, temp_min, temp_max, capacidad_tarimas
-- =============================================================================

-- ---------- Catálogos y usuarios ----------
CREATE TABLE Usuario (
    id_usuario SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    username VARCHAR(50) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    rol VARCHAR(50) NOT NULL,
    activo BOOLEAN DEFAULT TRUE,
    foto TEXT,                          -- data URL o ruta; NULL = sin foto
    frase VARCHAR(120) NOT NULL DEFAULT ''
);

CREATE TABLE Proveedor (
    id_proveedor SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    contacto VARCHAR(100),
    id_usuario_registro INT REFERENCES Usuario(id_usuario)
);

CREATE TABLE Ingrediente (
    id_ingrediente SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    unidad_medida VARCHAR(20) NOT NULL,  -- kg | L | pza
    tipo VARCHAR(20) NOT NULL DEFAULT 'materia_prima'
        CHECK (tipo IN ('materia_prima', 'empaque', 'equipo'))
);

CREATE TABLE Compra (
    id_compra SERIAL PRIMARY KEY,
    id_proveedor INT NOT NULL REFERENCES Proveedor(id_proveedor),
    id_usuario INT NOT NULL REFERENCES Usuario(id_usuario),
    fecha DATE NOT NULL DEFAULT CURRENT_DATE,
    -- pedida / en_transito: aún sin lote; recibida: almacén creó LoteInsumo
    estado VARCHAR(20) NOT NULL DEFAULT 'pedida'
        CHECK (estado IN ('pedida', 'en_transito', 'recibida', 'cancelada')),
    fecha_estimada_llegada DATE,
    -- Pago (admin): sin pago no hay tránsito/recepción
    estado_pago VARCHAR(20) NOT NULL DEFAULT 'por_pagar'
        CHECK (estado_pago IN ('por_pagar', 'pagada')),
    id_usuario_pago INT REFERENCES Usuario(id_usuario),
    fecha_pago DATE,
    -- Cotización del proveedor (en app demo: data URL)
    presupuesto_nombre VARCHAR(120),
    presupuesto_mime VARCHAR(80),
    presupuesto_data TEXT,
    presupuesto_notas VARCHAR(255),
    pago_nombre VARCHAR(120),
    pago_clabe VARCHAR(18),
    pago_referencia VARCHAR(80)
);

CREATE TABLE DetalleCompra (
    id_detalle_compra SERIAL PRIMARY KEY,
    id_compra INT NOT NULL REFERENCES Compra(id_compra),
    id_ingrediente INT NOT NULL REFERENCES Ingrediente(id_ingrediente),
    cantidad DECIMAL(10,2) NOT NULL CHECK (cantidad > 0),
    costo_unitario DECIMAL(10,2) NOT NULL CHECK (costo_unitario >= 0),
    -- Bahía prevista (informativa). FK a Tarima se agrega más abajo.
    -- Caducidad real vive en LoteInsumo al recibir.
    id_tarima_sugerida INT
);

CREATE TABLE Bodega (
    id_bodega SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    ubicacion VARCHAR(150),
    tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('frio', 'normal')),
    color VARCHAR(7) NOT NULL DEFAULT '#2196F3',  -- #RRGGBB
    temp_min DECIMAL(5,2),                        -- °C objetivo (nullable)
    temp_max DECIMAL(5,2),
    capacidad_tarimas INT NOT NULL DEFAULT 1 CHECK (capacidad_tarimas > 0),
    CHECK (temp_min IS NULL OR temp_max IS NULL OR temp_min <= temp_max)
);

CREATE TABLE Tarima (
    id_tarima SERIAL PRIMARY KEY,
    id_bodega INT NOT NULL REFERENCES Bodega(id_bodega),
    codigo VARCHAR(20) NOT NULL,          -- código corto de anaquel (F-001)
    nombre VARCHAR(100) NOT NULL,          -- leyenda física (Bahía frío entrada)
    pasillo VARCHAR(60) NOT NULL DEFAULT '',
    estado VARCHAR(20) NOT NULL DEFAULT 'disponible'
        CHECK (estado IN ('disponible', 'ocupada')),
    UNIQUE (id_bodega, codigo)
);

ALTER TABLE DetalleCompra
    ADD CONSTRAINT detallecompra_tarima_sugerida_fk
    FOREIGN KEY (id_tarima_sugerida) REFERENCES Tarima(id_tarima);

CREATE TABLE LoteInsumo (
    id_lote_insumo SERIAL PRIMARY KEY,
    id_ingrediente INT NOT NULL REFERENCES Ingrediente(id_ingrediente),
    id_tarima INT NOT NULL REFERENCES Tarima(id_tarima),
    id_detalle_compra INT NOT NULL REFERENCES DetalleCompra(id_detalle_compra),
    fecha_caducidad DATE NOT NULL,
    cantidad_disponible DECIMAL(10,2) NOT NULL CHECK (cantidad_disponible >= 0),
    id_usuario_recepcion INT REFERENCES Usuario(id_usuario),
    fecha_recepcion DATE
);

CREATE TABLE Producto (
    id_producto SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    descripcion TEXT,
    precio_unitario DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (precio_unitario >= 0),
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    -- guiso: producción + LoteProducto; accesorio: venta desde LoteInsumo
    tipo_producto VARCHAR(20) NOT NULL DEFAULT 'guiso'
        CHECK (tipo_producto IN ('guiso', 'accesorio')),
    id_ingrediente_origen INT REFERENCES Ingrediente(id_ingrediente)
);

CREATE TABLE Receta (
    id_receta SERIAL PRIMARY KEY,
    id_producto INT NOT NULL REFERENCES Producto(id_producto),
    id_ingrediente INT NOT NULL REFERENCES Ingrediente(id_ingrediente),
    cantidad_requerida DECIMAL(10,2) NOT NULL CHECK (cantidad_requerida > 0),
    UNIQUE (id_producto, id_ingrediente)
);

CREATE TABLE Produccion (
    id_produccion SERIAL PRIMARY KEY,
    id_producto INT NOT NULL REFERENCES Producto(id_producto),
    id_usuario INT NOT NULL REFERENCES Usuario(id_usuario),
    fecha DATE NOT NULL DEFAULT CURRENT_DATE,
    cantidad_producida DECIMAL(10,2) NOT NULL CHECK (cantidad_producida > 0)
);

CREATE TABLE ConsumoProduccion (
    id_consumo SERIAL PRIMARY KEY,
    id_produccion INT NOT NULL REFERENCES Produccion(id_produccion),
    id_lote_insumo INT NOT NULL REFERENCES LoteInsumo(id_lote_insumo),
    cantidad_consumida DECIMAL(10,2) NOT NULL CHECK (cantidad_consumida > 0)
);

CREATE TABLE LoteProducto (
    id_lote_producto SERIAL PRIMARY KEY,
    id_producto INT NOT NULL REFERENCES Producto(id_producto),
    id_produccion INT NOT NULL REFERENCES Produccion(id_produccion),
    id_tarima INT NOT NULL REFERENCES Tarima(id_tarima), -- bahía prevista o confirmada
    fecha_caducidad DATE NOT NULL,
    cantidad_disponible DECIMAL(10,2) NOT NULL CHECK (cantidad_disponible >= 0),
    estado_ubicacion VARCHAR(20) NOT NULL DEFAULT 'por_ubicar'
        CHECK (estado_ubicacion IN ('por_ubicar', 'ubicado')),
    id_usuario_ubicacion INT REFERENCES Usuario(id_usuario),
    fecha_ubicacion DATE
);

CREATE TABLE Distribuidor (
    id_distribuidor SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    contacto VARCHAR(100),
    muelle VARCHAR(120) NOT NULL DEFAULT '',  -- vacío = pendiente almacén
    id_usuario_registro INT REFERENCES Usuario(id_usuario)
);

CREATE TABLE OrdenCarga (
    id_orden_carga SERIAL PRIMARY KEY,
    id_distribuidor INT NOT NULL REFERENCES Distribuidor(id_distribuidor),
    id_usuario INT NOT NULL REFERENCES Usuario(id_usuario),
    fecha DATE NOT NULL DEFAULT CURRENT_DATE,
    estado VARCHAR(30) NOT NULL DEFAULT 'Borrador'
        CHECK (estado IN (
            'Borrador',
            'Pendiente de surtido',
            'En surtido',
            'En traslado',
            'Cargada',
            'En ruta',
            'Cerrada',
            'Conciliada'
        )),
    -- Vendedora adjunta soporte → admin paga → almacén opera
    estado_pago VARCHAR(20) NOT NULL DEFAULT 'por_pagar'
        CHECK (estado_pago IN ('por_pagar', 'pagada')),
    id_usuario_pago INT REFERENCES Usuario(id_usuario),
    fecha_pago DATE,
    soporte_nombre VARCHAR(120),
    soporte_mime VARCHAR(80),
    soporte_data TEXT,
    soporte_notas VARCHAR(255),
    pago_nombre VARCHAR(120),
    pago_clabe VARCHAR(18),
    pago_referencia VARCHAR(80)
);

-- Pedido por producto (antes de asignar lote FEFO en DetalleCarga)
CREATE TABLE SolicitudCarga (
    id_solicitud SERIAL PRIMARY KEY,
    id_orden_carga INT NOT NULL REFERENCES OrdenCarga(id_orden_carga),
    id_producto INT NOT NULL REFERENCES Producto(id_producto),
    cantidad DECIMAL(10,2) NOT NULL CHECK (cantidad > 0)
);

CREATE TABLE DetalleCarga (
    id_detalle_carga SERIAL PRIMARY KEY,
    id_orden_carga INT NOT NULL REFERENCES OrdenCarga(id_orden_carga),
    id_lote_producto INT REFERENCES LoteProducto(id_lote_producto),
    id_lote_insumo INT REFERENCES LoteInsumo(id_lote_insumo),
    cantidad DECIMAL(10,2) NOT NULL CHECK (cantidad > 0),
    CHECK (
        (id_lote_producto IS NOT NULL AND id_lote_insumo IS NULL)
        OR (id_lote_producto IS NULL AND id_lote_insumo IS NOT NULL)
    )
);

CREATE TABLE Merma (
    id_merma SERIAL PRIMARY KEY,
    id_produccion INT REFERENCES Produccion(id_produccion),
    id_orden_carga INT REFERENCES OrdenCarga(id_orden_carga),
    origen VARCHAR(20) NOT NULL CHECK (origen IN ('produccion', 'carga')),
    cantidad DECIMAL(10,2) NOT NULL CHECK (cantidad > 0),
    motivo VARCHAR(150),
    CONSTRAINT chk_origen_unico CHECK (
        (id_produccion IS NOT NULL AND id_orden_carga IS NULL) OR
        (id_produccion IS NULL AND id_orden_carga IS NOT NULL)
    )
);

CREATE TABLE Montacargas (
    id_montacargas SERIAL PRIMARY KEY,
    codigo VARCHAR(20) NOT NULL UNIQUE,
    estado VARCHAR(20) NOT NULL DEFAULT 'disponible'
        CHECK (estado IN ('disponible', 'en_uso', 'mantenimiento')),
    id_usuario INT REFERENCES Usuario(id_usuario)  -- operador habitual
);

CREATE TABLE MovimientoCarga (
    id_movimiento SERIAL PRIMARY KEY,
    id_orden_carga INT NOT NULL REFERENCES OrdenCarga(id_orden_carga),
    id_montacargas INT NOT NULL REFERENCES Montacargas(id_montacargas),
    id_usuario INT NOT NULL REFERENCES Usuario(id_usuario),
    hora_inicio TIME,                   -- NULL hasta que el operador inicia
    hora_fin TIME,
    CHECK (hora_fin IS NULL OR hora_inicio IS NULL OR hora_fin >= hora_inicio)
);

CREATE TABLE ConteoInventario (
    id_conteo SERIAL PRIMARY KEY,
    id_tarima INT NOT NULL REFERENCES Tarima(id_tarima),
    id_usuario INT NOT NULL REFERENCES Usuario(id_usuario),
    fecha DATE NOT NULL DEFAULT CURRENT_DATE,
    cantidad_sistema DECIMAL(10,2) NOT NULL,
    cantidad_fisica DECIMAL(10,2) NOT NULL,
    diferencia DECIMAL(10,2) GENERATED ALWAYS AS (cantidad_fisica - cantidad_sistema) STORED
);

-- ---------- Extensiones del borrador funcional ----------
CREATE TABLE MovimientoInventario (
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

CREATE TABLE Notificacion (
    id_notificacion SERIAL PRIMARY KEY,
    id_orden_carga INT REFERENCES OrdenCarga(id_orden_carga),
    rol_destino VARCHAR(50) NOT NULL,
    id_usuario_destino INT REFERENCES Usuario(id_usuario),
    mensaje TEXT NOT NULL,
    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    leida BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE FacturaDistribuidor (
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

-- Índices útiles
CREATE INDEX idx_lote_insumo_ingrediente ON LoteInsumo(id_ingrediente);
CREATE INDEX idx_lote_producto_producto ON LoteProducto(id_producto);
CREATE INDEX idx_orden_estado ON OrdenCarga(estado);
CREATE INDEX idx_notificacion_rol ON Notificacion(rol_destino, leida);
CREATE INDEX idx_factura_distribuidor ON FacturaDistribuidor(id_distribuidor);
