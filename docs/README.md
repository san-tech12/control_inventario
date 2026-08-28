# Documentación del proyecto

Aquí se queda la documentación del sistema, en el mismo estilo de los entregables iniciales.

| Archivo | Contenido |
|---------|-----------|
| `06-modelo-entidad-relacion.pdf` / `.docx` | MER original (adjunto inicial) |
| `07-modelo-logico-ddl.pdf` / `.docx` | Modelo lógico / DDL original |
| **`10-schema-actualizado.sql`** | **DDL actualizado (tablas listas para PostgreSQL)** |
| `10-migracion-desde-ddl-07.sql` | ALTER/CREATE solo de lo nuevo, si ya tienes el DDL 07 |
| `10-cambios-ddl.md` | Lista de cambios de tablas/columnas |
| **`12-ddl-gaps.sql`** | **Parches DDL para alinear con la app actual (`types.ts`)** |
| **`12-plan-backend.md`** | **Plan de paso a API + PostgreSQL (fases, endpoints)** |
| **`../backend/README.md`** | **Scaffold API fase 0–1 (Docker, login, health)** |
| `08-implementacion-borrador.md` | Lo construido en la app |
| `09-almacenamiento-datos.md` | Dónde se guardan los datos hoy (mock + localStorage) |
| **`11-presentacion-demo.md`** | **Guion para presentar / demo en vivo** |
| **`13-como-pedir-cambios.md`** | Frases útiles para pedir cambios al agente |
| **`14-checklist-aws.md`** | **Checklist EC2 / AWS (puertos, env, arranque)** |

## Tablas de base de datos — dónde mirar

1. Abre: `docs/10-schema-actualizado.sql`  
2. Aplica gaps: `docs/12-ddl-gaps.sql`  
3. Lee el resumen: `docs/10-cambios-ddl.md` + plan backend `docs/12-plan-backend.md`  
4. El PDF original sigue en: `docs/07-modelo-logico-ddl.pdf`
