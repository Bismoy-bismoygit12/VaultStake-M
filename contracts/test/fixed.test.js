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
const u = n => parseUnits(String(n), 18)
const f = n => Number(formatUnits(n, 18))
const wallet = account => createWalletClient({ chain, transport, account })
const send = async (account, address, abi, functionName, args = []) => {
  const hash = await wallet(account).writeContract({ address, abi, functionName, args })
  const r = await pub.waitForTransactionReceipt({ hash }); assert.equal(r.status, 'success'); return r
}
const read = (address, abi, functionName, args = []) => pub.readContract({ address, abi, functionName, args })
const deploy = async (account, art, args) => (await pub.waitForTransactionReceipt({ hash: await wallet(account).deployContract({ abi: art.abi, bytecode: art.bytecode, args }) })).contractAddress
const now = async () => Number((await pub.getBlock()).timestamp)
const warp = async secs => { await network.provider.send('evm_increaseTime', [secs]); await network.provider.send('evm_mine') }
const YEAR = 365 * 86400
let owner, alice, bob, usd, fx
const F = (fn, args) => read(fx, A.FixedVault.abi, fn, args)
const bal = async a => f(await read(usd, A.TestUSD.abi, 'balanceOf', [a]))

before(async () => {
  ;[owner, alice, bob] = await network.provider.send('eth_accounts')
  usd = await deploy(owner, A.TestUSD, ['Moss USD (test)', 'mUSD', owner])
  fx = await deploy(owner, A.FixedVault, [usd, 'Fixed Yield', 510n, BigInt(await now() + YEAR), owner])
  for (const a of [alice, bob]) { await send(a, usd, A.TestUSD.abi, 'faucet'); await send(a, usd, A.TestUSD.abi, 'approve', [fx, u(1000)]) }
})

test('refuses deposits whose interest the reserve cannot cover', async () => {
  await assert.rejects(send(alice, fx, A.FixedVault.abi, 'deposit', [u(100)]))
  await send(owner, usd, A.TestUSD.abi, 'mint', [fx, u(60)])
})

test('locks the rate at supply and pays it in full at maturity', async () => {
  await send(alice, fx, A.FixedVault.abi, 'deposit', [u(1000)])
  const [p] = await F('positionsOf', [alice])
  assert.ok(Math.abs(f(p.interest) - 51) < 0.01, `interest ${f(p.interest)}`)
  await send(owner, fx, A.FixedVault.abi, 'setRate', [100n]) // new rate does not touch the open position
  await warp(YEAR)
  await assert.rejects(send(bob, fx, A.FixedVault.abi, 'deposit', [u(1)])) // matured
  await send(alice, fx, A.FixedVault.abi, 'withdraw', [0n])
  assert.ok(Math.abs(await bal(alice) - 1051) < 0.01)
  await assert.rejects(send(alice, fx, A.FixedVault.abi, 'withdraw', [0n])) // cannot claim twice
})

test('leaving early returns principal and frees the interest', async () => {
  const fx2 = await deploy(owner, A.FixedVault, [usd, 'Fixed 2', 1000n, BigInt(await now() + YEAR), owner])
  await send(owner, usd, A.TestUSD.abi, 'mint', [fx2, u(100)])
  await send(bob, usd, A.TestUSD.abi, 'approve', [fx2, u(1000)])
  await send(bob, fx2, A.FixedVault.abi, 'deposit', [u(1000)])
  assert.ok(f(await read(fx2, A.FixedVault.abi, 'freeReserve')) < 0.01)
  await assert.rejects(send(owner, fx2, A.FixedVault.abi, 'withdrawReserve', [owner, u(1)])) // promised to bob
  await warp(30 * 86400)
  await send(bob, fx2, A.FixedVault.abi, 'withdraw', [0n])
  assert.equal(await bal(bob), 1000)
  assert.equal(f(await read(fx2, A.FixedVault.abi, 'freeReserve')), 100)
  await send(owner, fx2, A.FixedVault.abi, 'withdrawReserve', [owner, u(100)])
})
