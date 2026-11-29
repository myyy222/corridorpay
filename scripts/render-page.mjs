// Render a static demo page from the payout receipt (if it exists).
//   node scripts/render-page.mjs
// Output: public/index.html (safe to publish with the repo / GitHub Pages).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const receiptPath = join(root, 'receipts', 'INV-2026-114.json');
const outDir = join(root, 'public');
mkdirSync(outDir, { recursive: true });

let body;
if (existsSync(receiptPath)) {
  const r = JSON.parse(readFileSync(receiptPath, 'utf8'));
  body = `
    <h1>CorridorPay — payout complete</h1>
    <p>Job <b>${r.jobId}</b> · ${r.freelancer.name} · ${r.sellAmount} ${r.sellToken} → ${r.buyAmount} ${r.buyToken} (fee ${r.feeAmount})</p>
    <ul>
      <li>Swap: <a href="${r.celoscan.swap}">${r.txs.swap}</a></li>
      <li>Payout: <a href="${r.celoscan.payout}">${r.txs.payout}</a></li>
      <li>RFQ: ${r.rfqId}</li>
    </ul>
    <p>Every transaction carries the CorridorPay ERC-8021 attribution tag; the agent is registered on ERC-8004. See the repo README for the full story.</p>`;
} else {
  body = `
    <h1>CorridorPay — demo payout pending</h1>
    <p>The agent is built and verified off-chain. The mainnet payout (USDT → cNGN → Adaeze Okonkwo, Lagos) runs once the agent wallet is funded from the hackathon faucets. This page updates itself from <code>receipts/INV-2026-114.json</code> after the run.</p>
    <p>Agent wallet: <code>0xAB0056ab3f2666a9Fe9D29C343d0b0B0C1380902</code> · Repo README has the full verification log.</p>`;
}

writeFileSync(join(outDir, 'index.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>CorridorPay — Celo hackathon Track 1</title><style>body{font-family:system-ui;max-width:640px;margin:3em auto;padding:0 1em;line-height:1.6}</style></head><body>${body}</body></html>`);
console.log('wrote public/index.html');
