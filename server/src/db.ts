import 'dotenv/config'
import pg from 'pg'

// 'mosswire' is the site's former name. The live data sits in that schema, so the default must not change.
const schema = process.env.DB_SCHEMA || 'mosswire'
if (!/^[a-z_][a-z0-9_]*$/.test(schema)) throw new Error('DB_SCHEMA must be a plain lowercase identifier')
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set (see server/.env.example)')

// numeric columns come back as strings by default; these are small money/rate values, so parse to number
pg.types.setTypeParser(1700, v => parseFloat(v))

export const SCHEMA = schema
export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  options: `-c search_path=${schema}`,
})

export const q = <T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, params: unknown[] = []) =>
  pool.query<T>(text, params)
