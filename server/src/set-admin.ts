// Usage: npx tsx src/set-admin.ts <email> <password>
// Sets the (single) admin's email and password, clears any lockout.
import bcrypt from 'bcryptjs'
import { pool } from './db.js'

const [email, password] = process.argv.slice(2)
if (!email || !password) { console.error('Usage: tsx src/set-admin.ts <email> <password>'); process.exit(1) }
const hash = await bcrypt.hash(password, 12)
const { rowCount } = await pool.query(
  `update admins set email = $1, password_hash = $2, failed_attempts = 0, locked_until = null where id = (select min(id) from admins)`,
  [email.trim().toLowerCase(), hash])
if (!rowCount) await pool.query('insert into admins (email, password_hash) values ($1, $2)', [email.trim().toLowerCase(), hash])
console.log(`Admin is now ${email.trim().toLowerCase()}`)
await pool.end()
