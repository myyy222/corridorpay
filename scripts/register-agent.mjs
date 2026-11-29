// CLI: ERC-8004 agent registration on Celo mainnet.
//   node scripts/register-agent.mjs --uri <agentURI> [--simulate]
//   node scripts/register-agent.mjs --set-uri <agentId> <newURI>
// Env: AGENT_KEY_PATH (default ../.keys/agent.json), ATTRIBUTION_CODES
// The agentURI should point at the registration file (agent-8004.json).
// Register first with a placeholder URI, then update the file with the
// returned agentId and re-point with --set-uri (same URL — the file content
// is what changed, so setAgentURI is only needed if the URL itself moves).
import { loadAccount, makeClients, registerAgent, setAgentURI } from '../src/agent.js';
import { IDENTITY_REGISTRY, CHAIN_ID } from '../src/config.js';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodeFunctionData } from 'viem';
import { IDENTITY_REGISTRY_ABI } from '../src/agent.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const account = loadAccount(process.env.AGENT_KEY_PATH || join(root, '..', '.keys', 'agent.json'));
const { pub, wallet } = makeClients(account);
console.log(`agent wallet: ${account.address}`);
console.log(`registry: ${IDENTITY_REGISTRY} (chain ${CHAIN_ID})`);

if (args.includes('--set-uri')) {
  const agentId = BigInt(args[args.indexOf('--set-uri') + 1]);
  const newURI = args[args.indexOf('--set-uri') + 2];
  const hash = await setAgentURI({ wallet }, agentId, newURI);
  console.log(`setAgentURI tx: ${hash}  (https://celoscan.io/tx/${hash})`);
  await pub.waitForTransactionReceipt({ hash });
  console.log('confirmed.');
  process.exit(0);
}

const uri = args[args.indexOf('--uri') + 1];
if (!uri) { console.error('usage: --uri <agentURI> [--simulate] | --set-uri <id> <uri>'); process.exit(1); }

if (args.includes('--simulate')) {
  // eth_call simulation: validates the calldata without spending gas.
  const data = encodeFunctionData({ abi: IDENTITY_REGISTRY_ABI, functionName: 'register', args: [uri] });
  const result = await pub.call({ account: account.address, to: IDENTITY_REGISTRY, data });
  console.log('simulation OK — register(string) would not revert. Return data:', result.data);
  process.exit(0);
}

const { agentId, hash } = await registerAgent({ pub, wallet }, uri);
console.log(`\nREGISTERED — agentId: ${agentId}`);
console.log(`tx: https://celoscan.io/tx/${hash}`);
console.log(`view: https://8004scan.io/agent/${CHAIN_ID}/${agentId}`);
console.log(`\nNext: put ${agentId} into agent-8004.json "registrations", push the repo,`);
console.log('then re-run with --set-uri if the file URL changed.');
