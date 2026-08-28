/**
 * Gaps para notificaciones / alertas (href opcional).
 * Idempotente — se corre en cada npm run seed.
 */
import type pg from 'pg'

export async function migrateAlertasSchema(
  client: pg.PoolClient,
): Promise<void> {
  await client.query(`
    ALTER TABLE Notificacion
      ADD COLUMN IF NOT EXISTS href TEXT
  `)
  console.log('✓ DDL alertas: Notificacion.href')
}
