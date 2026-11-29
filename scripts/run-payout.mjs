// CLI: run one payout job end to end.
//   node scripts/run-payout.mjs [--job jobs/adaeze.json] [--dry-run]
// Env: AGENT_KEY_PATH (default ../.keys/agent.json), ATTRIBUTION_CODES
import { readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadAccount, makeClients, runPayout, tokenBalance, celoBalance, writeReceipt } from '../src/agent.js';
import { TOKENS } from '../src/config.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const jobPath = args[args.indexOf('--job') + 1] || join(root, 'jobs', 'adaeze.json');
const dryRun = args.includes('--dry-run');

const job = JSON.parse(readFileSync(jobPath, 'utf8'));
const account = loadAccount(process.env.AGENT_KEY_PATH || join(root, '..', '.keys', 'agent.json'));
const { pub, wallet } = makeClients(account);

console.log(`agent: ${account.address}`);
console.log(`job: ${job.jobId} — ${job.invoice.description}`);
console.log(`route: ${job.amountUsdt} ${job.sellToken} -> ${job.buyToken} -> ${job.freelancer.name} (${job.freelancer.wallet})`);

const usdt = await tokenBalance(pub, TOKENS[job.sellToken], account.address);
const celo = await celoBalance(pub, account.address);
console.log(`balances: USDT=${usdt} (6dp)  CELO=${celo} wei`);
if (dryRun) { console.log('dry run: stopping before any transaction.'); process.exit(0); }

const receipt = await runPayout({ pub, wallet, account }, job, (step, detail) => {
  console.log(`[${step}]`, JSON.stringify(detail));
});
mkdirSync(join(root, 'receipts'), { recursive: true });
const out = join(root, 'receipts', `${job.jobId}.json`);
writeReceipt(out, receipt);
console.log(`\nPAYOUT COMPLETE — receipt: ${out}`);
console.log(`swap:   ${receipt.celoscan.swap}`);
console.log(`payout: ${receipt.celoscan.payout}`);
console.log(`${receipt.sellAmount} ${job.sellToken} -> ${receipt.buyAmount} ${job.buyToken} (fee ${receipt.feeAmount})`);
