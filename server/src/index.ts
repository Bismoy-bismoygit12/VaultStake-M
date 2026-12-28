import 'dotenv/config'
import bcrypt from 'bcryptjs'
import cookieParser from 'cookie-parser'
import express, { type NextFunction, type Request, type Response } from 'express'
import jwt from 'jsonwebtoken'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { pool, q } from './db.js'
import { resolveLogos } from './logos.js'

const PORT = Number(process.env.PORT || 5181)
const JWT_SECRET = process.env.JWT_SECRET
if (!JWT_SECRET || JWT_SECRET.length < 32) throw new Error('JWT_SECRET must be set (32+ chars)')
const WEB_ORIGIN = process.env.WEB_ORIGIN || 'http://localhost:5180'
const COOKIE = 'mw_admin'
const SESSION_HOURS = 8
const MAX_FAILS = 5
const LOCK_MINUTES = 15
const DUMMY_HASH = bcrypt.hashSync('timing-equalizer', 12) // keeps unknown-email logins as slow as real ones

const app = express()
app.disable('x-powered-by')
app.set('trust proxy', 1) // behind Railway's proxy: real https, so the secure admin cookie is set
app.use(express.json({ limit: '50kb' }))
app.use(cookieParser())

// Writes must come from our own web app: blocks cross-site form posts against the admin cookie.
app.use((req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next()
  const origin = req.get('origin')
  // Same-origin (the built site served by this server) or the dev web app.
  const same = (() => { try { return !!origin && new URL(origin).host === req.get('host') } catch { return false } })()
  if (origin && origin !== WEB_ORIGIN && !same) return res.status(403).json({ error: 'Origin not allowed' })
  if (req.method !== 'DELETE' && !req.is('application/json')) return res.status(415).json({ error: 'Send JSON' })
  next()
})

// ── Public ───────────────────────────────────────────────
const assetCols = `id, kind, name, symbol, network, contract, decimals, price, change24h as "change24h", apy, tvl, active, logo, updated_at as "updatedAt"`

app.get('/api/health', async (_req, res) => {
  await q('select 1')
  res.json({ ok: true })
})

app.get('/api/assets', async (_req, res) => {
  const { rows } = await q(`select ${assetCols} from assets where active order by sort, created_at`)
  res.set('Cache-Control', 'no-store').json({ assets: rows, serverTime: new Date().toISOString() })
})

// Real coin logos by symbol: admin-set logo first, then CoinGecko (cached in coin_logos).
const symbolList = z.string().max(600).transform(v => [...new Set(v.split(',').map(x => x.trim().toUpperCase()).filter(Boolean))])
  .pipe(z.array(z.string().regex(/^[A-Z0-9.]{1,12}$/)).max(40))
app.get('/api/logos', async (req, res) => {
  const s = symbolList.safeParse(String(req.query.symbols ?? ''))
  if (!s.success) return res.status(400).json({ error: 'Pass up to 40 symbols, comma separated' })
  res.set('Cache-Control', 'public, max-age=300').json({ logos: await resolveLogos(s.data) })
})

// ── Admin auth ───────────────────────────────────────────
interface AdminReq extends Request { admin?: { id: number; email: string } }

function requireAdmin(req: AdminReq, res: Response, next: NextFunction) {
  const token = req.cookies?.[COOKIE]
  if (!token) return res.status(401).json({ error: 'Sign in first' })
  try {
    const p = jwt.verify(token, JWT_SECRET!) as { sub: string; email: string }
    req.admin = { id: Number(p.sub), email: p.email }
    next()
  } catch {
    res.clearCookie(COOKIE, { path: '/' })
    res.status(401).json({ error: 'Your session has ended. Sign in again.' })
  }
}

const loginBody = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(200) })

app.post('/api/admin/login', async (req, res) => {
  const body = loginBody.safeParse(req.body)
  if (!body.success) return res.status(400).json({ error: 'Enter your email and password' })
  const { email, password } = body.data
  const { rows } = await q<{ id: number; email: string; password_hash: string; failed_attempts: number; locked_until: Date | null }>(
    'select id, email, password_hash, failed_attempts, locked_until from admins where email = $1', [email])
  const a = rows[0]
  const wrong = () => res.status(401).json({ error: 'Email or password is wrong' })
  if (!a) { await bcrypt.compare(password, DUMMY_HASH); return wrong() }
  if (a.locked_until && a.locked_until > new Date()) {
    const mins = Math.ceil((a.locked_until.getTime() - Date.now()) / 60000)
    return res.status(423).json({ error: `Too many failed attempts. Try again in ${mins} minute${mins === 1 ? '' : 's'}.` })
  }
  if (!(await bcrypt.compare(password, a.password_hash))) {
    const fails = a.failed_attempts + 1
    await q(`update admins set failed_attempts = $2, locked_until = case when $2 >= ${MAX_FAILS} then now() + interval '${LOCK_MINUTES} minutes' else null end where id = $1`, [a.id, fails >= MAX_FAILS ? 0 : fails])
    if (fails >= MAX_FAILS) return res.status(423).json({ error: `Too many failed attempts. The account is locked for ${LOCK_MINUTES} minutes.` })
    return wrong()
  }
  await q('update admins set failed_attempts = 0, locked_until = null, last_login_at = now() where id = $1', [a.id])
  const token = jwt.sign({ sub: String(a.id), email: a.email }, JWT_SECRET!, { expiresIn: `${SESSION_HOURS}h` })
  res.cookie(COOKIE, token, {
    httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: SESSION_HOURS * 3600_000,
  })
  res.json({ admin: { email: a.email } })
})

app.post('/api/admin/logout', (_req, res) => {
  res.clearCookie(COOKIE, { path: '/' }).json({ ok: true })
})

app.get('/api/admin/me', requireAdmin, (req: AdminReq, res) => res.json({ admin: { email: req.admin!.email } }))

// ── Admin assets ─────────────────────────────────────────
const assetBody = z.object({
  kind: z.enum(['coin', 'token']),
  name: z.string().trim().min(1).max(60),
  symbol: z.string().trim().toUpperCase().min(1).max(10).regex(/^[A-Z0-9.]+$/i, 'Letters and numbers only'),
  network: z.string().trim().min(1).max(40),
  contract: z.string().trim().regex(/^0x[a-fA-F0-9]{40}$/, 'Contract must be 0x followed by 40 hex characters').nullish(),
  decimals: z.coerce.number().int().min(0).max(36),
  price: z.coerce.number().min(0),
  change24h: z.coerce.number().min(-100).max(10000).default(0),
  apy: z.coerce.number().min(0).max(100),
  tvl: z.coerce.number().min(0).default(0),
  active: z.boolean(),
  logo: z.union([z.literal(''), z.string().trim().max(500).url('Logo must be a full https:// link').startsWith('https://', 'Logo must be a full https:// link')]).nullish(),
}).transform(a => ({ ...a, contract: a.kind === 'coin' ? null : a.contract ?? null, logo: a.logo || null }))
  .refine(a => a.kind === 'coin' || !!a.contract, { message: 'A token needs its contract address', path: ['contract'] })

const issue = (e: z.ZodError) => e.issues[0]?.message || 'Check the form'
const uuid = z.string().uuid()

function pgError(e: unknown, res: Response) {
  if ((e as { code?: string }).code === '23505') return res.status(409).json({ error: 'That symbol is already listed on this network' })
  throw e
}

app.get('/api/admin/assets', requireAdmin, async (_req, res) => {
  const { rows } = await q(`select ${assetCols} from assets order by sort, created_at`)
  res.json({ assets: rows })
})

app.post('/api/admin/assets', requireAdmin, async (req, res) => {
  const b = assetBody.safeParse(req.body)
  if (!b.success) return res.status(400).json({ error: issue(b.error) })
  const a = b.data
  try {
    const { rows } = await q(
      `insert into assets (kind, name, symbol, network, contract, decimals, price, change24h, apy, tvl, active, logo, sort)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12, (select coalesce(max(sort), 0) + 1 from assets))
       returning ${assetCols}`,
      [a.kind, a.name, a.symbol, a.network, a.contract, a.decimals, a.price, a.change24h, a.apy, a.tvl, a.active, a.logo])
    res.status(201).json({ asset: rows[0] })
  } catch (e) { pgError(e, res) }
})

app.put('/api/admin/assets/:id', requireAdmin, async (req, res) => {
  const id = uuid.safeParse(req.params.id)
  const b = assetBody.safeParse(req.body)
  if (!id.success) return res.status(404).json({ error: 'Asset not found' })
  if (!b.success) return res.status(400).json({ error: issue(b.error) })
  const a = b.data
  try {
    const { rows } = await q(
      `update assets set kind=$2, name=$3, symbol=$4, network=$5, contract=$6, decimals=$7, price=$8, change24h=$9, apy=$10, tvl=$11, active=$12, logo=$13, updated_at=now()
       where id=$1 returning ${assetCols}`,
      [id.data, a.kind, a.name, a.symbol, a.network, a.contract, a.decimals, a.price, a.change24h, a.apy, a.tvl, a.active, a.logo])
    if (!rows[0]) return res.status(404).json({ error: 'Asset not found' })
    res.json({ asset: rows[0] })
  } catch (e) { pgError(e, res) }
})

app.patch('/api/admin/assets/:id/active', requireAdmin, async (req, res) => {
  const id = uuid.safeParse(req.params.id)
  const b = z.object({ active: z.boolean() }).safeParse(req.body)
  if (!id.success || !b.success) return res.status(400).json({ error: 'Bad request' })
  const { rows } = await q(`update assets set active=$2, updated_at=now() where id=$1 returning ${assetCols}`, [id.data, b.data.active])
  if (!rows[0]) return res.status(404).json({ error: 'Asset not found' })
  res.json({ asset: rows[0] })
})

app.delete('/api/admin/assets/:id', requireAdmin, async (req, res) => {
  const id = uuid.safeParse(req.params.id)
  if (!id.success) return res.status(404).json({ error: 'Asset not found' })
  const { rowCount } = await q('delete from assets where id=$1', [id.data])
  if (!rowCount) return res.status(404).json({ error: 'Asset not found' })
  res.json({ ok: true })
})

// ── Networks (custom EVM chains) ─────────────────────────
const netCols = `id, name, chain_id::int as "chainId", rpc_url as "rpcUrl", symbol, decimals, explorer_url as "explorerUrl", logo, testnet, enabled, updated_at as "updatedAt"`
const httpsUrl = (what: string) => z.string().trim().max(300).url(`${what} must be a full https:// link`).startsWith('https://', `${what} must be a full https:// link`)
const optUrl = (what: string) => z.union([z.literal(''), httpsUrl(what)]).nullish().transform(v => v || null)
const networkBody = z.object({
  name: z.string().trim().min(1).max(60),
  chainId: z.coerce.number().int().min(1, 'Chain ID must be a whole number above 0').max(2 ** 48),
  rpcUrl: httpsUrl('RPC URL'),
  symbol: z.string().trim().min(1).max(10).regex(/^[A-Za-z0-9.]+$/, 'Symbol: letters and numbers only'),
  decimals: z.coerce.number().int().min(0).max(36).default(18),
  explorerUrl: optUrl('Explorer link'),
  logo: optUrl('Logo link'),
  testnet: z.boolean().default(true),
  enabled: z.boolean().default(true),
})
// Built into the site already, so they can't be added again here.
const BUILT_IN = new Set([1, 42161, 8453, 10, 137, 56, 11155111, 560048, 421614, 84532, 11155420, 80002, 97])

/** Asks the RPC which chain it serves, so a typo in the chain ID or URL is caught before saving. */
async function rpcChainId(url: string): Promise<number> {
  const r = await fetch(url, {
    method: 'POST', headers: { 'content-type': 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(8000),
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_chainId', params: [] }),
  })
  const j = await r.json() as { result?: string }
  if (!j.result) throw new Error('no result')
  return Number(BigInt(j.result))
}

async function checkNetwork(n: z.infer<typeof networkBody>, res: Response): Promise<boolean> {
  if (BUILT_IN.has(n.chainId)) { res.status(409).json({ error: 'That chain is already built into VaultStake' }); return false }
  let got: number
  try { got = await rpcChainId(n.rpcUrl) } catch {
    res.status(400).json({ error: 'The RPC URL did not answer. Check the link and try again.' }); return false
  }
  if (got !== n.chainId) { res.status(400).json({ error: `That RPC serves chain ${got}, not ${n.chainId}. Fix the chain ID or the RPC URL.` }); return false }
  return true
}
const netConflict = (e: unknown, res: Response) => {
  if ((e as { code?: string }).code === '23505') return res.status(409).json({ error: 'A network with that chain ID already exists' })
  throw e
}

app.get('/api/networks', async (_req, res) => {
  const { rows } = await q(`select ${netCols} from networks where enabled order by sort, created_at`)
  res.set('Cache-Control', 'no-store').json({ networks: rows })
})

app.get('/api/admin/networks', requireAdmin, async (_req, res) => {
  const { rows } = await q(`select ${netCols} from networks order by sort, created_at`)
  res.json({ networks: rows })
})

app.post('/api/admin/networks', requireAdmin, async (req, res) => {
  const b = networkBody.safeParse(req.body)
  if (!b.success) return res.status(400).json({ error: issue(b.error) })
  const n = b.data
  if (!(await checkNetwork(n, res))) return
  try {
    const { rows } = await q(
      `insert into networks (name, chain_id, rpc_url, symbol, decimals, explorer_url, logo, testnet, enabled, sort)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9, (select coalesce(max(sort), 0) + 1 from networks)) returning ${netCols}`,
      [n.name, n.chainId, n.rpcUrl, n.symbol, n.decimals, n.explorerUrl, n.logo, n.testnet, n.enabled])
    res.status(201).json({ network: rows[0] })
  } catch (e) { netConflict(e, res) }
})

app.put('/api/admin/networks/:id', requireAdmin, async (req, res) => {
  const id = uuid.safeParse(req.params.id)
  const b = networkBody.safeParse(req.body)
  if (!id.success) return res.status(404).json({ error: 'Network not found' })
  if (!b.success) return res.status(400).json({ error: issue(b.error) })
  const n = b.data
  if (!(await checkNetwork(n, res))) return
  try {
    const { rows } = await q(
      `update networks set name=$2, chain_id=$3, rpc_url=$4, symbol=$5, decimals=$6, explorer_url=$7, logo=$8, testnet=$9, enabled=$10, updated_at=now()
       where id=$1 returning ${netCols}`,
      [id.data, n.name, n.chainId, n.rpcUrl, n.symbol, n.decimals, n.explorerUrl, n.logo, n.testnet, n.enabled])
    if (!rows[0]) return res.status(404).json({ error: 'Network not found' })
    res.json({ network: rows[0] })
  } catch (e) { netConflict(e, res) }
})

app.patch('/api/admin/networks/:id/enabled', requireAdmin, async (req, res) => {
  const id = uuid.safeParse(req.params.id)
  const b = z.object({ enabled: z.boolean() }).safeParse(req.body)
  if (!id.success || !b.success) return res.status(400).json({ error: 'Bad request' })
  const { rows } = await q(`update networks set enabled=$2, updated_at=now() where id=$1 returning ${netCols}`, [id.data, b.data.enabled])
  if (!rows[0]) return res.status(404).json({ error: 'Network not found' })
  res.json({ network: rows[0] })
})

app.delete('/api/admin/networks/:id', requireAdmin, async (req, res) => {
  const id = uuid.safeParse(req.params.id)
  if (!id.success) return res.status(404).json({ error: 'Network not found' })
  const { rowCount } = await q('delete from networks where id=$1', [id.data])
  if (!rowCount) return res.status(404).json({ error: 'Network not found' })
  res.json({ ok: true })
})

// ── Vaults ───────────────────────────────────────────────
const vaultCols = `id, name, chain_id::int as "chainId", address, asset_address as "assetAddress", asset_symbol as "assetSymbol", asset_decimals as "assetDecimals", share_symbol as "shareSymbol", faucet, enabled, kind, maturity`
const addr = z.string().trim().regex(/^0x[a-fA-F0-9]{40}$/, 'Address must be 0x followed by 40 hex characters')
const vaultBody = z.object({
  name: z.string().trim().min(1).max(60),
  chainId: z.coerce.number().int().min(1),
  address: addr,
  assetAddress: addr,
  assetSymbol: z.string().trim().min(1).max(12),
  assetDecimals: z.coerce.number().int().min(0).max(36),
  shareSymbol: z.string().trim().min(1).max(12),
  faucet: z.boolean().default(false),
  enabled: z.boolean().default(true),
  kind: z.enum(['savings', 'fixed', 'native']).default('savings'),
  maturity: z.string().datetime().nullish(),
}).refine(v => v.kind !== 'fixed' || !!v.maturity, { message: 'A fixed vault needs its maturity date', path: ['maturity'] })

app.get('/api/vaults', async (_req, res) => {
  const { rows } = await q(`select ${vaultCols} from vaults where enabled order by created_at`)
  res.set('Cache-Control', 'no-store').json({ vaults: rows })
})

app.get('/api/admin/vaults', requireAdmin, async (_req, res) => {
  const { rows } = await q(`select ${vaultCols} from vaults order by created_at`)
  res.json({ vaults: rows })
})

app.post('/api/admin/vaults', requireAdmin, async (req, res) => {
  const b = vaultBody.safeParse(req.body)
  if (!b.success) return res.status(400).json({ error: issue(b.error) })
  const v = b.data
  try {
    const { rows } = await q(
      `insert into vaults (name, chain_id, address, asset_address, asset_symbol, asset_decimals, share_symbol, faucet, enabled, kind, maturity)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning ${vaultCols}`,
      [v.name, v.chainId, v.address, v.assetAddress, v.assetSymbol, v.assetDecimals, v.shareSymbol, v.faucet, v.enabled, v.kind, v.kind === 'fixed' ? v.maturity : null])
    res.status(201).json({ vault: rows[0] })
  } catch (e) {
    if ((e as { code?: string }).code === '23505') return res.status(409).json({ error: 'That vault is already listed' })
    throw e
  }
})

app.patch('/api/admin/vaults/:id', requireAdmin, async (req, res) => {
  const id = uuid.safeParse(req.params.id)
  const b = z.object({ enabled: z.boolean().optional(), name: z.string().trim().min(1).max(60).optional() }).safeParse(req.body)
  if (!id.success || !b.success) return res.status(400).json({ error: 'Bad request' })
  const { rows } = await q(
    `update vaults set enabled=coalesce($2, enabled), name=coalesce($3, name) where id=$1 returning ${vaultCols}`,
    [id.data, b.data.enabled ?? null, b.data.name ?? null])
  if (!rows[0]) return res.status(404).json({ error: 'Vault not found' })
  res.json({ vault: rows[0] })
})

app.delete('/api/admin/vaults/:id', requireAdmin, async (req, res) => {
  const id = uuid.safeParse(req.params.id)
  if (!id.success) return res.status(404).json({ error: 'Vault not found' })
  const { rowCount } = await q('delete from vaults where id=$1', [id.data])
  if (!rowCount) return res.status(404).json({ error: 'Vault not found' })
  res.json({ ok: true })
})

// ── CMS content ──────────────────────────────────────────
// Stored per page + section as JSON. The web app holds the schema and defaults; this only stores overrides.
const slug = z.string().regex(/^[a-z][a-z0-9-]{0,39}$/)
const contentBody = z.object({ data: z.record(z.string(), z.unknown()) })
  .refine(b => JSON.stringify(b.data).length <= 60_000, { message: 'This section is too large to save (60 KB max)' })

app.get('/api/content', async (_req, res) => {
  const { rows } = await q<{ page: string; section: string; data: Record<string, unknown>; updated_at: Date }>('select page, section, data, updated_at from content')
  const content: Record<string, Record<string, unknown>> = {}
  for (const r of rows) (content[r.page] ??= {})[r.section] = { data: r.data, updatedAt: r.updated_at }
  res.set('Cache-Control', 'no-store').json({ content })
})

app.put('/api/admin/content/:page/:section', requireAdmin, async (req: AdminReq, res) => {
  const page = slug.safeParse(req.params.page), section = slug.safeParse(req.params.section)
  if (!page.success || !section.success) return res.status(404).json({ error: 'Unknown page or section' })
  const b = contentBody.safeParse(req.body)
  if (!b.success) return res.status(400).json({ error: issue(b.error) })
  const { rows } = await q(
    `insert into content (page, section, data, updated_by) values ($1, $2, $3, $4)
     on conflict (page, section) do update set data = excluded.data, updated_at = now(), updated_by = excluded.updated_by
     returning page, section, data, updated_at as "updatedAt"`,
    [page.data, section.data, JSON.stringify(b.data.data), req.admin!.email])
  res.json({ content: rows[0] })
})

app.delete('/api/admin/content/:page/:section', requireAdmin, async (req, res) => {
  const page = slug.safeParse(req.params.page), section = slug.safeParse(req.params.section)
  if (!page.success || !section.success) return res.status(404).json({ error: 'Unknown page or section' })
  await q('delete from content where page = $1 and section = $2', [page.data, section.data])
  res.json({ ok: true })
})

app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }))

// Production: serve the built web app (web/dist) from this same server, so one service runs the whole site.
const dist = fileURLToPath(new URL('../../web/dist', import.meta.url))
if (existsSync(dist)) {
  app.use(express.static(dist, { index: false, maxAge: '1h' }))
  app.get(/.*/, (_req, res) => res.sendFile('index.html', { root: dist }))
}

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err)
  res.status(500).json({ error: 'Something went wrong on the server. Try again.' })
})

const server = app.listen(PORT, () => console.log(`VaultStake API on http://localhost:${PORT}`))
const stop = () => server.close(() => pool.end().then(() => process.exit(0)))
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
