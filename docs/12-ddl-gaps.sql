-- =============================================================================
-- Control de Inventario — Gaps DDL vs app (types.ts / DataStore)
-- Aplicar DESPUÉS de 10-schema-actualizado.sql
-- PostgreSQL
-- Ver: docs/12-plan-backend.md
-- =============================================================================

BEGIN;

-- ---------- Producto: mayoreo / menudeo ----------
ALTER TABLE Producto
    ADD COLUMN IF NOT EXISTS precio_mayoreo DECIMAL(10,2),
    ADD COLUMN IF NOT EXISTS precio_menudeo DECIMAL(10,2);

UPDATE Producto
SET
    precio_mayoreo = COALESCE(precio_mayoreo, precio_unitario, 0),
    precio_menudeo = COALESCE(precio_menudeo, precio_unitario, 0)
WHERE precio_mayoreo IS NULL OR precio_menudeo IS NULL;

ALTER TABLE Producto
    ALTER COLUMN precio_mayoreo SET DEFAULT 0,
    ALTER COLUMN precio_menudeo SET DEFAULT 0,
    ALTER COLUMN precio_mayoreo SET NOT NULL,
    ALTER COLUMN precio_menudeo SET NOT NULL;

ALTER TABLE Producto
    DROP CONSTRAINT IF EXISTS producto_precio_mayoreo_check,
    DROP CONSTRAINT IF EXISTS producto_precio_menudeo_check;

ALTER TABLE Producto
    ADD CONSTRAINT producto_precio_mayoreo_check CHECK (precio_mayoreo >= 0),
    ADD CONSTRAINT producto_precio_menudeo_check CHECK (precio_menudeo >= 0);

-- precio_unitario queda deprecado (no se borra aún por compatibilidad con dumps viejos)

-- ---------- Muelle (rampa de despacho) ----------
CREATE TABLE IF NOT EXISTS Muelle (
    id_muelle SERIAL PRIMARY KEY,
    codigo VARCHAR(20) NOT NULL UNIQUE,
    nombre VARCHAR(100) NOT NULL,
    id_bodega INT REFERENCES Bodega(id_bodega),
    estado VARCHAR(20) NOT NULL DEFAULT 'libre'
        CHECK (estado IN ('libre', 'ocupado', 'mantenimiento')),
    id_orden_carga INT REFERENCES OrdenCarga(id_orden_carga)
);

CREATE INDEX IF NOT EXISTS idx_muelle_estado ON Muelle(estado);

-- ---------- Distribuidor: ficha + muelle preferido ----------
ALTER TABLE Distribuidor
    ADD COLUMN IF NOT EXISTS contacto_nombre VARCHAR(100) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS telefono VARCHAR(20) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS rfc VARCHAR(20) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS razon_social VARCHAR(150) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS correo VARCHAR(120) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS whatsapp VARCHAR(20) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS direccion_entrega VARCHAR(255) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS zona VARCHAR(80) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS notas TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS id_muelle INT REFERENCES Muelle(id_muelle);

-- Si existía columna legado "contacto", copiar a contacto_nombre
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'distribuidor' AND column_name = 'contacto'
    ) THEN
        EXECUTE $u$
            UPDATE Distribuidor
            SET contacto_nombre = contacto
            WHERE (contacto_nombre IS NULL OR contacto_nombre = '')
              AND contacto IS NOT NULL AND contacto <> ''
        $u$;
    END IF;
END $$;

-- ---------- OrdenCarga: pago credito, contacto OV, condiciones, muelle, imprevisto ----------
ALTER TABLE OrdenCarga
    ADD COLUMN IF NOT EXISTS id_muelle INT REFERENCES Muelle(id_muelle),
    ADD COLUMN IF NOT EXISTS contacto_nombre VARCHAR(100) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS contacto_telefono VARCHAR(20) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS condiciones_credito VARCHAR(255) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS dias_credito INT,
    ADD COLUMN IF NOT EXISTS imprevisto_tipo VARCHAR(80),
    ADD COLUMN IF NOT EXISTS imprevisto_nota VARCHAR(255),
    ADD COLUMN IF NOT EXISTS imprevisto_fecha TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS imprevisto_id_usuario INT REFERENCES Usuario(id_usuario);

ALTER TABLE OrdenCarga DROP CONSTRAINT IF EXISTS orden_dias_credito_check;
ALTER TABLE OrdenCarga
    ADD CONSTRAINT orden_dias_credito_check
    CHECK (dias_credito IS NULL OR dias_credito >= 0);

-- Ampliar estado_pago: por_pagar | credito | pagada
ALTER TABLE OrdenCarga DROP CONSTRAINT IF EXISTS orden_carga_estado_pago_check;
-- nombre de constraint varía según cómo se creó; buscar y dropear checks de estado_pago
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT con.conname
        FROM pg_constraint con
        JOIN pg_class rel ON rel.oid = con.conrelid
        WHERE rel.relname = 'ordencarga'
          AND con.contype = 'c'
          AND pg_get_constraintdef(con.oid) ILIKE '%estado_pago%'
    LOOP
        EXECUTE format('ALTER TABLE OrdenCarga DROP CONSTRAINT %I', r.conname);
    END LOOP;
END $$;

ALTER TABLE OrdenCarga
    ADD CONSTRAINT orden_carga_estado_pago_check
    CHECK (estado_pago IN ('por_pagar', 'credito', 'pagada'));

-- ---------- SolicitudCarga: lista de precios + snapshot ----------
ALTER TABLE SolicitudCarga
    ADD COLUMN IF NOT EXISTS tipo_precio VARCHAR(20) NOT NULL DEFAULT 'menudeo',
    ADD COLUMN IF NOT EXISTS precio_aplicado DECIMAL(10,2) NOT NULL DEFAULT 0;

ALTER TABLE SolicitudCarga DROP CONSTRAINT IF EXISTS solicitud_tipo_precio_check;
ALTER TABLE SolicitudCarga
    ADD CONSTRAINT solicitud_tipo_precio_check
    CHECK (tipo_precio IN ('mayoreo', 'menudeo'));

ALTER TABLE SolicitudCarga DROP CONSTRAINT IF EXISTS solicitud_precio_aplicado_check;
ALTER TABLE SolicitudCarga
    ADD CONSTRAINT solicitud_precio_aplicado_check
    CHECK (precio_aplicado >= 0);

-- ---------- Plan de carga (líneas FEFO publicadas) ----------
CREATE TABLE IF NOT EXISTS PlanLineaCarga (
    id_plan_linea SERIAL PRIMARY KEY,
    id_orden_carga INT NOT NULL REFERENCES OrdenCarga(id_orden_carga) ON DELETE CASCADE,
    id_producto INT NOT NULL REFERENCES Producto(id_producto),
    cantidad DECIMAL(10,2) NOT NULL CHECK (cantidad > 0),
    id_lote_producto INT REFERENCES LoteProducto(id_lote_producto),
    id_lote_insumo INT REFERENCES LoteInsumo(id_lote_insumo),
    id_tarima INT NOT NULL REFERENCES Tarima(id_tarima),
    CHECK (
        (id_lote_producto IS NOT NULL AND id_lote_insumo IS NULL)
        OR (id_lote_producto IS NULL AND id_lote_insumo IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_plan_orden ON PlanLineaCarga(id_orden_carga);

-- ---------- LoteProducto: flags de cierre de producción ----------
ALTER TABLE LoteProducto
    ADD COLUMN IF NOT EXISTS merma_revisada BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS etiqueta_generada BOOLEAN NOT NULL DEFAULT FALSE;

-- ---------- Merma: origen almacen ----------
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT con.conname
        FROM pg_constraint con
        JOIN pg_class rel ON rel.oid = con.conrelid
        WHERE rel.relname = 'merma'
          AND con.contype = 'c'
          AND pg_get_constraintdef(con.oid) ILIKE '%origen%'
    LOOP
        EXECUTE format('ALTER TABLE Merma DROP CONSTRAINT %I', r.conname);
    END LOOP;
END $$;

ALTER TABLE Merma
    ADD CONSTRAINT merma_origen_check
    CHECK (origen IN ('produccion', 'carga', 'almacen'));

-- FK circular Muelle.id_orden_carga ya apunta a OrdenCarga;
-- OrdenCarga.id_muelle apunta a Muelle (ambos opcionales).

COMMIT;

-- =============================================================================
-- Notas
-- * Tras este script, regenerar 10-schema-actualizado.sql en una pasada futura
--   para instalaciones greenfield.
-- * Seed de demo (usuarios/muelles) queda a cargo del backend / scripts aparte.
-- =============================================================================
