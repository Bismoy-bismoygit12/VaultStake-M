import { readFileSync } from 'node:fs'
import bcrypt from 'bcryptjs'
import { pool, SCHEMA } from './db.js'

const sql = `
create schema if not exists ${SCHEMA};
set search_path = ${SCHEMA};

create table if not exists admins (
  id              serial primary key,
  email           text not null unique,
  password_hash   text not null,
  failed_attempts int not null default 0,
  locked_until    timestamptz,
  last_login_at   timestamptz,
  created_at      timestamptz not null default now()
);

create table if not exists assets (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('coin', 'token')),
  name        text not null,
  symbol      text not null,
  network     text not null,
  contract    text check (contract is null or contract ~ '^0x[a-fA-F0-9]{40}$'),
  decimals    int not null default 18 check (decimals between 0 and 36),
  price       numeric(30, 10) not null default 0 check (price >= 0),
  change24h   numeric(10, 4) not null default 0,
  apy         numeric(10, 4) not null default 0 check (apy between 0 and 100),
  tvl         numeric(30, 2) not null default 0 check (tvl >= 0),
  active      boolean not null default true,
  sort        int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint token_needs_contract check (kind = 'coin' or contract is not null),
  unique (symbol, network)
);

alter table assets add column if not exists logo text;
alter table assets drop constraint if exists logo_https;
alter table assets add constraint logo_https check (logo is null or logo ~ '^https://');

-- Logo URLs looked up from CoinGecko by symbol (url null = no match), refreshed after they age out.
create table if not exists coin_logos (
  symbol      text primary key,
  url         text,
  fetched_at  timestamptz not null default now()
);

-- EVM networks admins add on top of the built-in ones (testnets like Veltis). The site loads the enabled ones into the wallet.
create table if not exists networks (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  chain_id     bigint not null unique check (chain_id > 0),
  rpc_url      text not null check (rpc_url ~ '^https://'),
  symbol       text not null,
  decimals     int not null default 18 check (decimals between 0 and 36),
  explorer_url text check (explorer_url is null or explorer_url ~ '^https://'),
  logo         text check (logo is null or logo ~ '^https://'),
  testnet      boolean not null default true,
  enabled      boolean not null default true,
  sort         int not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- MossVault contracts deployed from Admin → Vaults (the admin signs the deploy in their own wallet).
create table if not exists vaults (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  chain_id       bigint not null check (chain_id > 0),
  address        text not null check (address ~ '^0x[a-fA-F0-9]{40}$'),
  asset_address  text not null check (asset_address ~ '^0x[a-fA-F0-9]{40}$'),
  asset_symbol   text not null,
  asset_decimals int not null check (asset_decimals between 0 and 36),
  share_symbol   text not null,
  faucet         boolean not null default false,
  enabled        boolean not null default true,
  created_at     timestamptz not null default now(),
  unique (chain_id, address)
);

alter table vaults add column if not exists kind text not null default 'savings';
alter table vaults drop constraint if exists vault_kind;
alter table vaults add constraint vault_kind check (kind in ('savings', 'fixed', 'native'));
alter table vaults add column if not exists maturity timestamptz;

create table if not exists content (
  page        text not null check (page ~ '^[a-z][a-z0-9-]{0,39}$'),
  section     text not null check (section ~ '^[a-z][a-z0-9-]{0,39}$'),
  data        jsonb not null check (jsonb_typeof(data) = 'object'),
  updated_at  timestamptz not null default now(),
  updated_by  text,
  primary key (page, section)
);
`

const seedAssets = [
  ['coin', 'Ether', 'ETH', 'Ethereum', null, 18, 3412.55, 1.84, 3.1, 48200000, true],
  ['token', 'USD Coin', 'USDC', 'Ethereum', '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', 6, 1, 0.01, 6.4, 120400000, true],
  ['token', 'Tether USD', 'USDT', 'Ethereum', '0xdAC17F958D2ee523a2206206994597C13D831ec7', 6, 1, 0, 5.1, 61900000, true],
  ['token', 'Dai', 'DAI', 'Ethereum', '0x6B175474E89094C44Da98b954EedeAC495271d0F', 18, 1, 0, 4.25, 2140000000, true],
]

const oldAboutText = {
  title: 'About Mosswire',
  intro: 'Mosswire is an independent demo of a stablecoin savings app. You can supply test tokens to vaults, watch them earn a rate, stake, swap and withdraw, all on the Sepolia test network.',
  independent: 'Mosswire is its own project. It is not affiliated with, endorsed by, or a copy of any other protocol, wallet or company.',
}

async function main() {
  await pool.query(sql)

  // The site used to be called Mosswire. The About page was saved in the CMS with that name, so its saved
  // copy hides the new defaults. Update only fields that still hold the old default text, never edited ones.
  for (const [field, was] of Object.entries(oldAboutText))
    await pool.query(`update ${SCHEMA}.content set data = jsonb_set(data, array[$1::text], to_jsonb($2::text)), updated_at = now() where page = 'about' and section = 'about' and data->>$1 = $3`,
      [field, was.replace('Mosswire', 'VaultStake'), was])

  const { rows } = await pool.query(`select count(*)::int as n from ${SCHEMA}.admins`)
  if (rows[0].n === 0) {
    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase()
    const password = process.env.ADMIN_PASSWORD
    if (!email || !password || password.length < 8) {
      // The site still runs; the admin panel stays locked until these are set and the service restarts.
      console.warn('No admin yet: set ADMIN_EMAIL and ADMIN_PASSWORD (8+ chars), then restart to create one.')
    } else {
      await pool.query(`insert into ${SCHEMA}.admins (email, password_hash) values ($1, $2)`, [email, await bcrypt.hash(password, 12)])
      console.log(`Created admin ${email}`)
    }
  }

  // Starter networks and vaults (public addresses only), added once while those tables are still empty.
  const starter = JSON.parse(readFileSync(new URL('../seed/starter.json', import.meta.url), 'utf8'))
  if ((await pool.query(`select count(*)::int as n from ${SCHEMA}.networks`)).rows[0].n === 0) {
    for (const n of starter.networks)
      await pool.query(`insert into ${SCHEMA}.networks (name, chain_id, rpc_url, symbol, decimals, explorer_url, logo, testnet, enabled) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) on conflict (chain_id) do nothing`,
        [n.name, n.chainId, n.rpcUrl, n.symbol, n.decimals, n.explorerUrl, n.logo, n.testnet, n.enabled])
  }
  if ((await pool.query(`select count(*)::int as n from ${SCHEMA}.vaults`)).rows[0].n === 0) {
    for (const v of starter.vaults)
      await pool.query(`insert into ${SCHEMA}.vaults (name, chain_id, address, asset_address, asset_symbol, asset_decimals, share_symbol, faucet, enabled, kind, maturity) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) on conflict (chain_id, address) do nothing`,
        [v.name, v.chainId, v.address, v.assetAddress, v.assetSymbol, v.assetDecimals, v.shareSymbol, v.faucet, v.enabled, v.kind, v.maturity])
  }

  // Vaults deployed on-chain whose save to the site failed: add each once, unless that coin already has a vault there.
  for (const v of starter.ensureVaults ?? []) {
    const { rows: have } = await pool.query(`select 1 from ${SCHEMA}.vaults where chain_id = $1 and upper(asset_symbol) = upper($2) and kind <> 'fixed'`, [v.chainId, v.assetSymbol])
    if (!have.length)
      await pool.query(`insert into ${SCHEMA}.vaults (name, chain_id, address, asset_address, asset_symbol, asset_decimals, share_symbol, faucet, enabled, kind, maturity) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) on conflict (chain_id, address) do nothing`,
        [v.name, v.chainId, v.address, v.assetAddress, v.assetSymbol, v.assetDecimals, v.shareSymbol, v.faucet, v.enabled, v.kind, v.maturity])
  }

  const a = await pool.query(`select count(*)::int as n from ${SCHEMA}.assets`)
  if (a.rows[0].n === 0) {
    for (const [i, r] of seedAssets.entries()) {
      await pool.query(
        `insert into ${SCHEMA}.assets (kind, name, symbol, network, contract, decimals, price, change24h, apy, tvl, active, sort)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [...r, i],
      )
    }
    console.log(`Seeded ${seedAssets.length} starter assets`)
  }
  console.log(`Schema "${SCHEMA}" is ready`)
  await pool.end()
}

main().catch(e => { console.error(e.message); process.exit(1) })
