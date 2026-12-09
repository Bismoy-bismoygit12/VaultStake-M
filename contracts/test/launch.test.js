import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { createPublicClient, createWalletClient, custom, parseEther, parseEventLogs, formatEther } from 'viem'

const require = createRequire(import.meta.url)
const { network } = require('hardhat')
const A = JSON.parse(fs.readFileSync(new URL('../out/artifacts.json', import.meta.url)))
const chain = { id: 31337, name: 'hh', nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: ['http://x'] } } }
const transport = custom(network.provider)
const pub = createPublicClient({ chain, transport })

test('one transaction launches a vault for every coin, owned by the deployer', async () => {
  const [owner, alice] = await network.provider.send('eth_accounts')
  const w = createWalletClient({ chain, transport, account: owner })
  const coins = [
    { name: 'DAI Savings', symbol: 'DAI', rateBps: 425n, native: false },
    { name: 'ETH Staking', symbol: 'ETH', rateBps: 310n, native: true },
    { name: 'USDT Savings', symbol: 'USDT', rateBps: 510n, native: false },
  ]
  const hash = await w.deployContract({ abi: A.MossLaunch.abi, bytecode: A.MossLaunch.bytecode, args: [coins], value: parseEther('0.02') })
  const r = await pub.waitForTransactionReceipt({ hash })
  assert.equal(r.status, 'success')
  console.log('gas used', r.gasUsed)
  const ev = parseEventLogs({ abi: A.MossLaunch.abi, logs: r.logs, eventName: 'Launched' }).map(l => l.args)
  assert.deepEqual(ev.map(e => e.symbol), ['DAI', 'ETH', 'USDT'])
  const dai = ev[0], eth = ev[1]
  const read = (address, abi, functionName, args = []) => pub.readContract({ address, abi, functionName, args })
  assert.equal((await read(dai.vault, A.MossVault.abi, 'owner')).toLowerCase(), owner)
  assert.equal((await read(dai.token, A.TestUSD.abi, 'owner')).toLowerCase(), owner)
  assert.equal(Number(formatEther(await read(dai.vault, A.MossVault.abi, 'reserve'))), 10000)
  assert.equal(await read(dai.vault, A.MossVault.abi, 'rateBps'), 425n)
  assert.equal((await read(eth.vault, A.MossEthVault.abi, 'owner')).toLowerCase(), owner)
  assert.equal(Number(formatEther(await pub.getBalance({ address: eth.vault }))), 0.02)
  // a visitor can use the faucet and supply
  const a = createWalletClient({ chain, transport, account: alice })
  await pub.waitForTransactionReceipt({ hash: await a.writeContract({ address: dai.token, abi: A.TestUSD.abi, functionName: 'faucet' }) })
  await pub.waitForTransactionReceipt({ hash: await a.writeContract({ address: dai.token, abi: A.TestUSD.abi, functionName: 'approve', args: [dai.vault, parseEther('100')] }) })
  await pub.waitForTransactionReceipt({ hash: await a.writeContract({ address: dai.vault, abi: A.MossVault.abi, functionName: 'deposit', args: [parseEther('100'), alice] }) })
  assert.equal(Number(formatEther(await read(dai.vault, A.MossVault.abi, 'balanceOf', [alice]))), 100)
})
