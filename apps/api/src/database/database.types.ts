import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import type * as schema from './schema/index.js';

/**
 * Xizmatlarga kiritiladigan baza turi. Drayverdan mustaqil: ishchi muhitda
 * node-postgres, testlarda jarayon ichidagi PostgreSQL (PGlite) ishlatiladi.
 */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;
