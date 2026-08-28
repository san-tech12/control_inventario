/**
 * Gaps adicionales para flujo producción (en_cierre, tarima/caducidad null).
 * Idempotente — se corre en cada npm run seed.
 */
import type pg from 'pg'

export async function migrateProduccionSchema(
  client: pg.PoolClient,
): Promise<void> {
  await client.query(`
    ALTER TABLE LoteProducto ALTER COLUMN id_tarima DROP NOT NULL;
  `).catch(() => {})
  await client.query(`
    ALTER TABLE LoteProducto ALTER COLUMN fecha_caducidad DROP NOT NULL;
  `).catch(() => {})

  await client.query(`
    DO $$
    DECLARE r RECORD;
    BEGIN
      FOR r IN
        SELECT con.conname
        FROM pg_constraint con
        JOIN pg_class rel ON rel.oid = con.conrelid
        WHERE rel.relname = 'loteproducto'
          AND con.contype = 'c'
          AND pg_get_constraintdef(con.oid) ILIKE '%estado_ubicacion%'
      LOOP
        EXECUTE format('ALTER TABLE LoteProducto DROP CONSTRAINT %I', r.conname);
      END LOOP;
    END $$;
  `)
  await client.query(`
    ALTER TABLE LoteProducto
      ADD CONSTRAINT loteproducto_estado_ubicacion_check
      CHECK (estado_ubicacion IN ('en_cierre', 'por_ubicar', 'ubicado'));
  `).catch(() => {})

  console.log('✓ DDL producción: en_cierre + tarima/caducidad nullable')
}
