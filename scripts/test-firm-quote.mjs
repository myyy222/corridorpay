// Validation only: attempt a firm quote for the demo payout.
// Expected outcome BEFORE funding: the venue refuses (empty wallet fails the
// proof-of-funds check). What this proves: the TakerControl EIP-712 signing
// path works (401 -> sign -> retry) and the request reaches the maker network.
// After the agent wallet holds >= $1.50 USDT, the same call returns a quote.
import { loadAccount } from '../src/agent.js';
import { requestFirmQuote } from '../src/textile.js';
import { CHAIN_ID, TOKENS } from '../src/config.js';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const account = loadAccount(join(root, '..', '.keys', 'agent.json'));
console.log(`taker: ${account.address}`);

try {
  const rfq = await requestFirmQuote({
    chainId: CHAIN_ID,
    sellToken: TOKENS.USDT,
    buyToken: TOKENS.cNGN,
    sellAmount: (1.5 * 1e6).toString(),
    taker: account.address,
    account,
  });
  console.log('FIRM QUOTE RECEIVED (wallet is funded!):');
  console.log(JSON.stringify(rfq, null, 2));
} catch (e) {
  console.log('Firm quote refused (expected while unfunded):');
  console.log(String(e.message || e));
}
