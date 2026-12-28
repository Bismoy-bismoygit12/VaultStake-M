# VaultStake

VaultStake is a stablecoin savings site. Visitors connect MetaMask, see their real balances on every network, and put test stablecoins into on-chain vaults that pay a yearly rate. Admins run everything from a built-in admin panel: the coins the site lists, the networks it knows, the vault contracts it deploys, and every piece of text on every page.

![Home](screenshots/1-home-terminal.jpg)

## Contents

- [What's inside](#whats-inside)
- [Run it on your computer](#run-it-on-your-computer)
- [Deploy on Railway](#deploy-on-railway)
- [Admin panel](#admin-panel)
- [Wallet and networks](#wallet-and-networks)
- [Vaults: real deposits on-chain](#vaults-real-deposits-on-chain)
- [Coin logos](#coin-logos)
- [Security notes](#security-notes)

## What's inside

| Folder | What it is |
| --- | --- |
| `web/` | The site: React + Vite + TanStack Router, wagmi + viem for MetaMask. Dev port 5180. |
| `server/` | The API: Express + PostgreSQL. Dev port 5181. In production it also serves the built site, so one service runs everything. |
| `contracts/` | Solidity vaults (OpenZeppelin 5), their tests, and the build script that feeds the site their ABIs. |
| `screenshots/` | Page previews. |

Pages: landing page, the app (Portfolio, Earn, Stake MOSS, Convert) and the admin panel at `/admin`.

## Run it on your computer

You need Node.js 22 or newer and PostgreSQL.

1. Create the server settings file:

   ```
   cp server/.env.example server/.env
   ```

   Fill in `DATABASE_URL`, a long random `JWT_SECRET` (32+ characters), and the first admin's `ADMIN_EMAIL` and `ADMIN_PASSWORD`.

2. Install and prepare the database (first time, and again after pulling changes):

   ```
   cd server && npm install && npm run migrate
   ```

3. Start the API and the site in two terminals:

   ```
   cd server && npm run dev
   ```

   ```
   cd web && npm install && npm run dev
   ```

Open http://localhost:5180. The admin panel is at http://localhost:5180/admin.

### Server settings (`server/.env`)

| Name | What it does |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string. |
| `DB_SCHEMA` | Schema the tables live in. Default `mosswire`, so it never touches other tables. |
| `JWT_SECRET` | Signs admin sessions. 32+ random characters. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | The first admin, created by `npm run migrate` only when no admin exists yet. |
| `WEB_ORIGIN` | Address of the dev site (`http://localhost:5180`). Not needed in production. |
| `PORT` | Port to listen on. Railway sets it for you. |

`server/.env` is never committed. Only `server/.env.example`, with placeholder values, is in the repository.

## Deploy on Railway

The repository is ready for Railway as a single service: the root `package.json` builds the site, and at start it updates the database and runs the server, which serves both the site and `/api`.

1. In Railway, **New Project → Deploy from GitHub repo** and pick this repository.
2. In the same project, **New → Database → PostgreSQL**.
3. Open the web service → **Variables** and add:

   | Name | Value |
   | --- | --- |
   | `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` (reference to the database) |
   | `JWT_SECRET` | 32+ random characters |
   | `ADMIN_EMAIL` | the first admin's email |
   | `ADMIN_PASSWORD` | the first admin's password |
   | `NODE_ENV` | `production` |

4. **Settings → Networking → Generate Domain** to get a public address.

Railway uses the root scripts:

- Build: `npm run build` installs the server and web packages and builds the site into `web/dist`.
- Start: `npm start` runs the database migration, then the server.

Every push to the connected branch deploys again by itself. No volume is needed: everything the admin changes lives in PostgreSQL.

## Admin panel

Sign in at `/admin` with the admin from `ADMIN_EMAIL`/`ADMIN_PASSWORD`. Five wrong passwords lock the account for 15 minutes. Sessions are an httpOnly cookie that lasts 8 hours.

Change the admin login later:

```
cd server && npx tsx src/set-admin.ts <email> <password>
```

| Section | What you do there |
| --- | --- |
| **Coins and tokens** | Add, edit, hide or delete the coins the site lists (price, APY, contract, logo). |
| **Networks** | Add any EVM chain to the site's wallet. |
| **Vaults** | Deploy savings or fixed-yield vaults from your own wallet and manage them. |
| **CMS** | Edit, hide or reset every section of every page. |

Changes reach visitors within 15 seconds without a reload: the site polls `GET /api/assets` and `GET /api/content`.

### CMS

Admin → **CMS** lists every page: Homepage, Header and footer, App: Earn / Stake MOSS / Convert / Portfolio, and Site settings. Lists (cards, links, articles, table rows) can be added to, reordered and removed.

- Schema and default copy: `web/src/cms/schema.ts`. Add a field there and it appears in the editor.
- Only changed sections are saved (table `content`). "Reset to original" deletes the saved copy.
- Text can use placeholders such as `{savingsRate}` or `{musdSupply:usd-compact}`, filled from Site settings → Protocol figures.

## Wallet and networks

MetaMask connects through wagmi's injected connector. Portfolio then reads the wallet's real balances straight from each chain:

- **Native coin on every network**: Ethereum, Arbitrum One, Base, Optimism, Polygon, BNB Chain, their testnets (Sepolia, Hoodi, Arbitrum Sepolia, Base Sepolia, OP Sepolia, Polygon Amoy, BNB Testnet), and any network added in Admin → Networks. Testnet coins show "No value".
- **Vault tokens**, such as test mUSD on Sepolia.
- **Listed tokens** from Coins and tokens, by contract.

Switching account or network in MetaMask updates Portfolio at once.

**Custom networks.** Admin → Networks adds any EVM chain (name, RPC URL, chain ID, symbol, decimals, optional explorer and logo). Saving asks the RPC for its chain ID and refuses a mismatch. Visitors see new networks after a reload, each with an **Add to MetaMask** card in Portfolio.

**Add a token to MetaMask.** Portfolio has an "Add mUSD to MetaMask" button for each vault token, and the link `/app/portfolio?addToken=mUSD` opens MetaMask's add-token prompt by itself once the wallet is connected.

## Vaults: real deposits on-chain

`contracts/src` holds three contracts, compiled with solc-js for the Cancun EVM:

- **MossVault** (savings): a standard ERC-4626 vault. Deposits earn a yearly rate the owner sets (max 50%), paid from a reserve the owner funds. When the reserve runs out, growth pauses and everyone can still withdraw what they put in plus what they earned. The owner can close new deposits; withdrawals always stay open.
- **FixedVault** (fixed yield): the rate is locked when you supply and paid in full at the vault's maturity date. A deposit is accepted only when the free reserve already covers its interest, which is then set aside, so every promise is backed. Leaving early returns what you put in, without the interest.
- **MossEthVault** (savings in the network's own coin): same rules as MossVault, but you supply and withdraw ETH directly, with no wrapping or approve step.
- **TestUSD**: a valueless test token (`mUSD`) with a faucet, 1,000 per address per hour.

In both vaults nobody, including the owner, can take depositors' money.

Test them:

```
cd contracts && npm install && npm test
```

This compiles the contracts, writes `web/src/contracts.gen.ts` (the ABIs the site uses), and runs the tests on an in-process Hardhat chain.

### Deploy a vault (Sepolia)

The site never holds a private key. Vaults are deployed from the admin's own MetaMask, which becomes the owner and pays the gas.

1. Admin → **Vaults** → Connect wallet and pick Sepolia.
2. Use an existing token address, or press **Deploy test mUSD** for a new faucet token.
3. Pick **Savings** or **Fixed yield** (fixed needs a maturity date), set the name and rate, and deploy.
4. **Manage** → add to the interest reserve. You can also change the rate or close deposits there.

### Make every Earn coin live

Admin → Vaults → **Make every Earn coin live** gives each token in the Earn table its own vault on the chosen testnet in one go. For each token it deploys a free test version with a faucet (1,000 an hour), a savings vault at the row's rate, and funds the interest reserve with 10,000 test tokens. The network's own coin (ETH on Sepolia) gets a MossEthVault funded with a little real testnet ETH. It all happens in one wallet confirmation (the MossLaunch contract does the work in its constructor), and it skips coins that already have a vault.

Once a row has a vault, the Earn table shows it as **Live**, with the vault's on-chain rate, the total supplied, and your position.

### How visitors use them

- Earn → **Moss Savings** and any Earn row supplying the vault's token deposit into the savings vault. **Fixed Yield** deposits into the fixed vault and shows its rate and maturity date.
- Supplying is approve, then deposit, switching MetaMask's network if needed. The popup shows the real wallet balance, a Max button, and the faucet on test tokens.
- Portfolio → **Your savings** shows each savings position growing, with Withdraw and Withdraw all, and each fixed deposit with Exit early, or Claim once matured.

For local testing without a testnet, development builds also know the Hardhat chain (`cd contracts && npx hardhat node`, chain 31337).

## Coin logos

`GET /api/logos?symbols=ETH,USDC` returns the admin-set logo link if there is one, else the CoinGecko image for the highest-ranked coin with that ticker. Lookups are cached in the `coin_logos` table for 30 days. VaultStake's own tokens (MOSS, mUSD, smUSD, fmUSD, stmUSD, CNPY, ROOT) are never looked up.

## Security notes

- Secrets live only in environment variables. `.env` files, keys and build output are in `.gitignore`.
- Admin writes must come from the site itself: cross-site requests are refused.
- Every wallet transaction is simulated first, so a transaction that would fail never reaches MetaMask.
- The test tokens and vaults on Sepolia hold no real value.
