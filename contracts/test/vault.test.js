import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { createPublicClient, createWalletClient, custom, parseUnits, formatUnits } from 'viem'

const require = createRequire(import.meta.url)
const { network } = require('hardhat')
const A = JSON.parse(fs.readFileSync(new URL('../out/artifacts.json', import.meta.url)))
const chain = { id: 31337, name: 'hh', nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: ['http://x'] } } }
const transport = custom(network.provider)
const pub = createPublicClient({ chain, transport })
let owner, alice, bob, usd, vault
const u = n => parseUnits(String(n), 18)
const f = n => Number(formatUnits(n, 18))
const wallet = account => createWalletClient({ chain, transport, account })
const send = async (account, address, abi, functionName, args = []) => {
  const hash = await wallet(account).writeContract({ address, abi, functionName, args })
  const r = await pub.waitForTransactionReceipt({ hash }); assert.equal(r.status, 'success'); return r
}
const read = (address, abi, functionName, args = []) => pub.readContract({ address, abi, functionName, args })
const deploy = async (account, art, args) => {
  const hash = await wallet(account).deployContract({ abi: art.abi, bytecode: art.bytecode, args })
  return (await pub.waitForTransactionReceipt({ hash })).contractAddress
}
const warp = async secs => { await network.provider.send('evm_increaseTime', [secs]); await network.provider.send('evm_mine') }
const V = (fn, args) => read(vault, A.MossVault.abi, fn, args)
const U = (fn, args) => read(usd, A.TestUSD.abi, fn, args)
const YEAR = 365 * 86400

before(async () => {
  ;[owner, alice, bob] = await network.provider.send('eth_accounts')
  usd = await deploy(owner, A.TestUSD, ['Moss USD (test)', 'mUSD', owner])
  vault = await deploy(owner, A.MossVault, [usd, 'Moss Savings USD', 'smUSD', 425n, owner])
})

test('faucet gives 1,000 once an hour', async () => {
  await send(alice, usd, A.TestUSD.abi, 'faucet')
  assert.equal(f(await U('balanceOf', [alice])), 1000)
  await assert.rejects(send(alice, usd, A.TestUSD.abi, 'faucet'), /FaucetCooldown|reverted/)
  await warp(3601)
  await send(alice, usd, A.TestUSD.abi, 'faucet')
  assert.equal(f(await U('balanceOf', [alice])), 2000)
})

test('deposit, earn the rate for a year, withdraw with interest', async () => {
  await send(owner, usd, A.TestUSD.abi, 'mint', [vault, u(1000)]) // interest reserve
  await send(alice, usd, A.TestUSD.abi, 'approve', [vault, u(1000)])
  await send(alice, vault, A.MossVault.abi, 'deposit', [u(1000), alice])
  assert.equal(f(await V('balanceOf', [alice])), 1000)
  assert.equal(f(await V('totalAssets')), 1000)
  await warp(YEAR)
  const worth = f(await V('convertToAssets', [await V('balanceOf', [alice])]))
  assert.ok(Math.abs(worth - 1042.5) < 0.01, `expected ~1042.5, got ${worth}`)
  const shares = await V('balanceOf', [alice])
  await send(alice, vault, A.MossVault.abi, 'redeem', [shares, alice, alice])
  const bal = f(await U('balanceOf', [alice]))
  assert.ok(bal > 2042.49 && bal < 2042.6, `alice got ${bal}`)
})

test('growth stops when the reserve runs out, principal stays safe', async () => {
  const fresh = await deploy(owner, A.MossVault, [usd, 'Dry', 'DRY', 5000n, owner]) // 50%, no reserve
  await send(bob, usd, A.TestUSD.abi, 'faucet')
  await send(bob, usd, A.TestUSD.abi, 'approve', [fresh, u(1000)])
  await send(bob, fresh, A.MossVault.abi, 'deposit', [u(1000), bob])
  await warp(YEAR)
  assert.equal(f(await read(fresh, A.MossVault.abi, 'totalAssets')), 1000)
  await send(bob, fresh, A.MossVault.abi, 'redeem', [await read(fresh, A.MossVault.abi, 'balanceOf', [bob]), bob, bob])
  assert.equal(f(await U('balanceOf', [bob])), 1000)
})

test('after everyone leaves, the next depositor gets a fair 1:1 price', async () => {
  assert.equal(await V('totalSupply'), 0n)
  assert.equal(await V('totalAssets'), 0n)
  await send(bob, usd, A.TestUSD.abi, 'approve', [vault, u(1000)])
  await send(bob, vault, A.MossVault.abi, 'deposit', [u(1), bob])
  assert.equal(await V('balanceOf', [bob]), u(1))
})

test('a donation cannot inflate the share price', async () => {
  const before = f(await V('convertToAssets', [u(1)]))
  await send(bob, usd, A.TestUSD.abi, 'transfer', [vault, u(500)]) // goes to the reserve
  const after = f(await V('convertToAssets', [u(1)]))
  assert.ok(after - before < 1e-6, `share price jumped from ${before} to ${after}`)
})

test('only the owner sets the rate, capped at 50%', async () => {
  await assert.rejects(send(alice, vault, A.MossVault.abi, 'setRate', [500n]))
  await assert.rejects(send(owner, vault, A.MossVault.abi, 'setRate', [5001n]))
  await send(owner, vault, A.MossVault.abi, 'setRate', [600n])
  assert.equal(await V('rateBps'), 600n)
})

test('owner takes back reserve but never depositors\' money', async () => {
  const owed = f(await V('totalAssets')); const res = f(await V('reserve'))
  await assert.rejects(send(owner, vault, A.MossVault.abi, 'withdrawReserve', [owner, u(res + 1)]))
  await send(owner, vault, A.MossVault.abi, 'withdrawReserve', [owner, u(Math.floor(res))])
  assert.ok(f(await V('totalAssets')) >= owed - 1e-9)
})

test('closing deposits blocks new money, withdrawals still work', async () => {
  await send(owner, vault, A.MossVault.abi, 'setDepositsOpen', [false])
  await assert.rejects(send(bob, vault, A.MossVault.abi, 'deposit', [u(1), bob]))
  await send(bob, vault, A.MossVault.abi, 'redeem', [await V('balanceOf', [bob]), bob, bob])
  assert.equal(await V('balanceOf', [bob]), 0n)
})
