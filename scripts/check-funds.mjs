// CLI: show balances for the agent + freelancer wallets (faucet watch).
//   node scripts/check-funds.mjs
import { loadAccount, makeClients, tokenBalance, celoBalance } from '../src/agent.js';
import { TOKENS } from '../src/config.js';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const agent = loadAccount(join(root, '..', '.keys', 'agent.json'));
const freelancer = loadAccount(join(root, '..', '.keys', 'freelancer.json'));
const { pub } = makeClients(agent);

async function show(label, address) {
  const celo = await celoBalance(pub, address);
  const usdt = await tokenBalance(pub, TOKENS.USDT, address);
  const cngn = await tokenBalance(pub, TOKENS.cNGN, address);
  console.log(`${label} ${address}`);
  console.log(`  CELO: ${(Number(celo) / 1e18).toFixed(4)}  USDT: ${(Number(usdt) / 1e6).toFixed(2)}  cNGN: ${(Number(cngn) / 1e6).toFixed(2)}`);
}

await show('agent     ', agent.address);
await show('freelancer', freelancer.address);
console.log('\nNeed for the demo payout: agent USDT >= 1.50 and CELO >= ~0.01 (gas).');
