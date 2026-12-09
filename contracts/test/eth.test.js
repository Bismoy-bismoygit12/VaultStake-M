import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { createPublicClient, createWalletClient, custom, parseEther, formatEther } from 'viem'

const require = createRequire(import.meta.url)
const { network } = require('hardhat')
const A = JSON.parse(fs.readFileSync(new URL('../out/artifacts.json', import.meta.url)))
const chain = { id: 31337, name: 'hh', nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: ['http://x'] } } }
const transport = custom(network.provider)
const pub = createPublicClient({ chain, transport })
const wallet = account => createWalletClient({ chain, transport, account })
const abi = () => A.MossEthVault.abi
let owner, alice, bob, v
const send = async (account, fn, args = [], value) => {
  const r = await pub.waitForTransactionReceipt({ hash: await wallet(account).writeContract({ address: v, abi: abi(), functionName: fn, args, value }) })
  assert.equal(r.status, 'success'); return r
}
const read = (fn, args = []) => pub.readContract({ address: v, abi: abi(), functionName: fn, args })
const warp = async s => { await network.provider.send('evm_increaseTime', [s]); await network.provider.send('evm_mine') }
const e = n => Number(formatEther(n))
const YEAR = 365 * 86400

before(async () => {
  ;[owner, alice, bob] = await network.provider.send('eth_accounts')
  const hash = await wallet(owner).deployContract({ abi: abi(), bytecode: A.MossEthVault.bytecode, args: ['Moss ETH Savings', 'smETH', 310n, owner] })
  v = (await pub.waitForTransactionReceipt({ hash })).contractAddress
})

test('supply ETH, earn the rate from the reserve, withdraw ETH', async () => {
  await pub.waitForTransactionReceipt({ hash: await wallet(owner).sendTransaction({ to: v, value: parseEther('1') }) }) // reserve
  await send(alice, 'deposit', [alice], parseEther('10'))
  assert.equal(e(await read('totalAssets')), 10)
  assert.ok(Math.abs(e(await read('reserve')) - 1) < 1e-9)
  await warp(YEAR)
  const worth = e(await read('maxWithdraw', [alice]))
  assert.ok(Math.abs(worth - 10.31) < 0.001, `worth ${worth}`)
  const before = e(await pub.getBalance({ address: alice }))
  await send(alice, 'withdraw', [parseEther('5'), alice, alice])
  const after = e(await pub.getBalance({ address: alice }))
  assert.ok(after - before > 4.99 && after - before <= 5, `got ${after - before}`)
  await send(alice, 'redeem', [await read('balanceOf', [alice]), alice, alice])
  assert.equal(e(await read('totalSupply')), 0)
  assert.equal(e(await read('totalAssets')), 0)
})

test('a second depositor gets a fair price and the owner cannot take their coin', async () => {
  await send(bob, 'deposit', [bob], parseEther('2'))
  assert.ok(Math.abs(e(await read('balanceOf', [bob])) - 2) < 1e-9)
  const free = await read('reserve')
  await assert.rejects(send(owner, 'withdrawReserve', [owner, free + parseEther('0.5')]))
  await send(owner, 'withdrawReserve', [owner, free / 2n]) // interest keeps accruing each block, so take part of it
  await send(owner, 'setDepositsOpen', [false])
  await assert.rejects(send(alice, 'deposit', [alice], parseEther('1')))
  await send(bob, 'redeem', [await read('balanceOf', [bob]), bob, bob])
  assert.equal(e(await read('totalSupply')), 0) // bob is fully out; only reserve is left
})
