// Generates the two EVM wallets for CorridorPay.
// - agent: the operator wallet (registers ERC-8004, holds USDT, swaps, pays out)
// - freelancer: the demo recipient wallet (receives the cNGN payout)
// Keys are written to ~/.keys files (0600). This script prints ONLY addresses.
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { writeFileSync, mkdirSync, chmodSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const keysDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '.keys');
mkdirSync(keysDir, { recursive: true });
chmodSync(keysDir, 0o700);

function make(name) {
  const pk = generatePrivateKey();
  const account = privateKeyToAccount(pk);
  const file = join(keysDir, `${name}.json`);
  writeFileSync(file, JSON.stringify({ address: account.address, privateKey: pk }, null, 2));
  chmodSync(file, 0o600);
  console.log(`${name} address: ${account.address}  (key -> ${file})`);
}

make('agent');
make('freelancer');
