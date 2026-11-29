// CorridorPay — payout engine.
// Flow: client USDT -> Textile FX RFQ swap -> local stablecoin -> freelancer.
// Every transaction the agent sends is tagged (ERC-8021) via the wallet
// client extension, so the swap, the payout and the ERC-8004 registration
// are all attributable on Celo mainnet.
import { readFileSync, writeFileSync } from 'node:fs';
import {
  createPublicClient,
  createWalletClient,
  http,
  erc20Abi,
  parseEventLogs,
  encodeFunctionData,
  parseUnits,
  parseAbi,
} from 'viem';
import { celo } from 'viem/chains';
import { privateKeyToAccount } from 'viem/accounts';
import { withAttribution, verifyTx } from '@celo/attribution-tags';
import { CHAIN_ID, RPC_URL, TOKENS, IDENTITY_REGISTRY, ATTRIBUTION_CODES } from './config.js';
import { preview, requestFirmQuote, submitTx, getStatus } from './textile.js';

export const IDENTITY_REGISTRY_ABI = parseAbi([
  'function register(string agentURI) returns (uint256 agentId)',
  'function setAgentURI(uint256 agentId, string newURI)',
  'event Registered(uint256 indexed agentId, string agentURI, address indexed owner)',
]);

export function loadAccount(keyPath) {
  const { privateKey } = JSON.parse(readFileSync(keyPath, 'utf8'));
  return privateKeyToAccount(privateKey);
}

export function makeClients(account) {
  const pub = createPublicClient({ chain: celo, transport: http(RPC_URL) });
  const wallet = createWalletClient({ account, chain: celo, transport: http(RPC_URL) })
    .extend(withAttribution(ATTRIBUTION_CODES));
  return { pub, wallet };
}

export async function tokenBalance(pub, token, address) {
  return pub.readContract({ address: token, abi: erc20Abi, functionName: 'balanceOf', args: [address] });
}

export async function celoBalance(pub, address) {
  return pub.getBalance({ address });
}

// --- ERC-8004 -------------------------------------------------------------
export async function registerAgent({ pub, wallet }, agentURI) {
  const hash = await wallet.writeContract({
    address: IDENTITY_REGISTRY,
    abi: IDENTITY_REGISTRY_ABI,
    functionName: 'register',
    args: [agentURI],
  });
  const receipt = await pub.waitForTransactionReceipt({ hash });
  const logs = parseEventLogs({ abi: IDENTITY_REGISTRY_ABI, logs: receipt.logs });
  const registered = logs.find((l) => l.eventName === 'Registered');
  if (!registered) throw new Error('Registered event not found in receipt');
  return { agentId: registered.args.agentId, hash, receipt };
}

export async function setAgentURI({ wallet }, agentId, newURI) {
  const hash = await wallet.writeContract({
    address: IDENTITY_REGISTRY,
    abi: IDENTITY_REGISTRY_ABI,
    functionName: 'setAgentURI',
    args: [agentId, newURI],
  });
  return hash;
}

// --- Payout ---------------------------------------------------------------
// job: { jobId, amountUsdt (string, e.g. "1.50"), sellToken, buyToken,
//        freelancer: { name, wallet } }
// onEvent: (step, detail) => void — progress logging.
export async function runPayout({ pub, wallet, account }, job, onEvent = () => {}) {
  const sellToken = TOKENS[job.sellToken];
  const buyToken = TOKENS[job.buyToken];
  const sellAmount = parseUnits(job.amountUsdt, 6); // USDT: 6 decimals
  const t0 = Date.now();
  const log = (step, detail) => onEvent(step, detail);
  let approvalHash = null;

  // 1. Balances
  const usdtBefore = await tokenBalance(pub, sellToken, account.address);
  const celoBefore = await celoBalance(pub, account.address);
  log('balances', { usdt: usdtBefore.toString(), celo: celoBefore.toString() });
  if (usdtBefore < sellAmount) {
    throw new Error(`insufficient USDT: have ${usdtBefore}, need ${sellAmount}`);
  }

  // 2. Indicative preview (free)
  const pv = await preview({ chainId: CHAIN_ID, sellToken, buyToken, sellAmount: sellAmount.toString() });
  log('preview', { status: pv.status, buyAmount: pv.buyAmount, rateRay: pv.rateRay });
  if (pv.status !== 'preview') throw new Error(`preview failed: ${JSON.stringify(pv)}`);

  // 3. Firm quote (signs TakerControl only if the venue asks)
  const rfq = await requestFirmQuote({
    chainId: CHAIN_ID, sellToken, buyToken,
    sellAmount: sellAmount.toString(), taker: account.address, account,
  });
  log('quote', { rfqId: rfq.rfqId, status: rfq.status, buyAmount: rfq.quote?.buyAmount });
  if (rfq.status !== 'quoted') throw new Error(`no firm quote: ${JSON.stringify(rfq)}`);
  const { quote, transactions } = rfq;
  const reactor = quote.reactor;
  const takerPays = BigInt(quote.takerPays);

  // 4. Approve takerPays to the reactor (USDT-style: reset nonzero allowance first)
  const allowance = await pub.readContract({
    address: sellToken, abi: erc20Abi, functionName: 'allowance',
    args: [account.address, reactor],
  });
  if (allowance < takerPays) {
    if (allowance > 0n) {
      const resetHash = await wallet.sendTransaction({
        to: sellToken,
        data: encodeFunctionData({ abi: erc20Abi, functionName: 'approve', args: [reactor, 0n] }),
      });
      await pub.waitForTransactionReceipt({ hash: resetHash });
      log('approve-reset', { hash: resetHash });
    }
    approvalHash = await wallet.sendTransaction({
      to: transactions.approval.to,
      data: transactions.approval.data,
      value: BigInt(transactions.approval.value),
    });
    await pub.waitForTransactionReceipt({ hash: approvalHash });
    log('approve', { hash: approvalHash, spender: reactor, amount: takerPays.toString() });
  } else {
    log('approve', { skipped: true, allowance: allowance.toString() });
  }

  // 5. Execute the swap before the quote expires
  if (Date.now() >= Date.parse(quote.expiresAt)) {
    throw new Error('quote expired during approval — request a new one');
  }
  const swapHash = await wallet.sendTransaction({
    to: transactions.swap.to,
    data: transactions.swap.data,
    value: BigInt(transactions.swap.value),
  });
  log('swap', { hash: swapHash, to: transactions.swap.to });
  const swapReceipt = await pub.waitForTransactionReceipt({ hash: swapHash });
  if (swapReceipt.status !== 'success') throw new Error(`swap tx reverted: ${swapHash}`);

  // 6. Report + confirm the fill
  let fill = null;
  try {
    const sub = await submitTx(rfq.rfqId, rfq.claimToken, swapHash);
    log('rfq-submit', { status: sub.status });
  } catch (e) { log('rfq-submit-failed', { error: String(e) }); }
  for (let i = 0; i < 30; i++) {
    const st = await getStatus(rfq.rfqId, rfq.claimToken);
    if (st.status === 'filled') { fill = st; break; }
    if (['failed', 'expired'].includes(st.status)) throw new Error(`RFQ ${st.status}`);
    await new Promise((r) => setTimeout(r, 2000));
  }
  if (!fill) throw new Error('timed out waiting for RFQ fill');
  log('filled', { buyAmount: fill.buyAmount, sellAmount: fill.sellAmount });

  // 7. Pay the freelancer the full received amount in the local stablecoin
  const cngnBefore = await tokenBalance(pub, buyToken, job.freelancer.wallet);
  const agentBuyBalance = await tokenBalance(pub, buyToken, account.address);
  const payoutAmount = agentBuyBalance; // everything received goes to the freelancer
  const payoutHash = await wallet.sendTransaction({
    to: buyToken,
    data: encodeFunctionData({
      abi: erc20Abi, functionName: 'transfer',
      args: [job.freelancer.wallet, payoutAmount],
    }),
  });
  const payoutReceipt = await pub.waitForTransactionReceipt({ hash: payoutHash });
  if (payoutReceipt.status !== 'success') throw new Error(`payout tx reverted: ${payoutHash}`);
  const cngnAfter = await tokenBalance(pub, buyToken, job.freelancer.wallet);
  log('payout', {
    hash: payoutHash,
    to: job.freelancer.wallet,
    amount: payoutAmount.toString(),
    freelancerBalanceBefore: cngnBefore.toString(),
    freelancerBalanceAfter: cngnAfter.toString(),
  });

  return {
    jobId: job.jobId,
    rfqId: rfq.rfqId,
    sellToken: job.sellToken,
    buyToken: job.buyToken,
    sellAmount: sellAmount.toString(),
    buyAmount: fill.buyAmount,
    feeAmount: fill.feeAmount,
    rateRay: quote.rateRay,
    txs: { approve: approvalHash, swap: swapHash, payout: payoutHash },
    freelancer: job.freelancer,
    celoscan: {
      swap: `https://celoscan.io/tx/${swapHash}`,
      payout: `https://celoscan.io/tx/${payoutHash}`,
    },
    durationMs: Date.now() - t0,
  };
}

// --- Attribution check ----------------------------------------------------
export async function verifyAttribution(pub, hashes) {
  const out = {};
  for (const [name, hash] of Object.entries(hashes)) {
    if (!hash) { out[name] = null; continue; }
    out[name] = await verifyTx({ client: pub, hash });
  }
  return out;
}

export function writeReceipt(path, receipt) {
  writeFileSync(path, JSON.stringify(receipt, null, 2));
}
