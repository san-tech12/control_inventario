/**
 * Gaps para retiros de almacén (Merma origen=almacen sin OV/producción).
 * Idempotente — se corre en cada npm run seed.
 */
import type pg from 'pg'

export async function migrateAlmacenSchema(
  client: pg.PoolClient,
): Promise<void> {
  await client.query(`
    DO $$
    DECLARE r RECORD;
    BEGIN
      FOR r IN
        SELECT con.conname
        FROM pg_constraint con
        JOIN pg_class rel ON rel.oid = con.conrelid
        WHERE rel.relname = 'merma'
          AND con.contype = 'c'
          AND (
            pg_get_constraintdef(con.oid) ILIKE '%origen%'
            OR pg_get_constraintdef(con.oid) ILIKE '%id_produccion%'
            OR con.conname ILIKE '%origen%'
            OR con.conname ILIKE '%chk_origen%'
          )
      LOOP
        EXECUTE format('ALTER TABLE Merma DROP CONSTRAINT %I', r.conname);
      END LOOP;
    END $$;
  `)

  await client.query(`
    ALTER TABLE Merma
      ADD CONSTRAINT merma_origen_check
      CHECK (origen IN ('produccion', 'carga', 'almacen'))
  `).catch(() => {})

  await client.query(`
    ALTER TABLE Merma
      ADD CONSTRAINT merma_origen_refs_check
      CHECK (
        (origen = 'produccion' AND id_produccion IS NOT NULL AND id_orden_carga IS NULL)
        OR (origen = 'carga' AND id_orden_carga IS NOT NULL AND id_produccion IS NULL)
        OR (origen = 'almacen' AND id_produccion IS NULL AND id_orden_carga IS NULL)
      )
  `).catch(() => {})

  console.log('✓ DDL almacén: Merma origen=almacen')
}
