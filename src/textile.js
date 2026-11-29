// CorridorPay — Textile FX RFQ API v2 client (keyless / wallet-only path).
// Docs: https://fx-docs.textilecredit.com/api/v2/rfq.html
// No API key: firm quotes carry a TakerControl EIP-712 proof instead.
import crypto from 'node:crypto';
import { toHex } from 'viem';
import { TEXTILE_API } from './config.js';

const HEADERS = { 'Content-Type': 'application/json' };

async function post(path, body, extraHeaders = {}) {
  const res = await fetch(`${TEXTILE_API}${path}`, {
    method: 'POST',
    headers: { ...HEADERS, ...extraHeaders },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(75_000),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

async function get(path, extraHeaders = {}) {
  const res = await fetch(`${TEXTILE_API}${path}`, {
    headers: { ...extraHeaders },
    signal: AbortSignal.timeout(75_000),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

// Free indicative price. No wallet, no signature.
export async function preview({ chainId, sellToken, buyToken, sellAmount }) {
  const { status, json } = await post('/rfq/preview', { chainId, sellToken, buyToken, sellAmount });
  if (status !== 200) throw new Error(`preview HTTP ${status}: ${JSON.stringify(json)}`);
  return json.data;
}

// EIP-712 TakerControl v1 proof (docs: Authentication / Proof of control).
export async function signTakerControl(account, chainId) {
  const nonce = toHex(crypto.randomBytes(32));
  const issuedAt = Date.now();
  const signature = await account.signTypedData({
    domain: { name: 'Textile Taker Control', version: '1', chainId },
    types: {
      TakerControl: [
        { name: 'taker', type: 'address' },
        { name: 'chainId', type: 'uint256' },
        { name: 'nonce', type: 'bytes32' },
        { name: 'issuedAt', type: 'uint256' },
      ],
    },
    primaryType: 'TakerControl',
    message: { taker: account.address, chainId: BigInt(chainId), nonce, issuedAt: BigInt(issuedAt) },
  });
  return { nonce, issuedAt, signature };
}

// Firm quote. First call goes unsigned; on 401 proof_of_control_required we
// sign TakerControl and retry once (docs: "On POST /v2/rfq/request, send the
// request unsigned first and sign only when asked").
export async function requestFirmQuote({ chainId, sellToken, buyToken, sellAmount, taker, account }) {
  const body = { chainId, sellToken, buyToken, sellAmount, taker };
  let { status, json } = await post('/rfq/request', body);
  if (status === 401 && json?.error?.details?.reason === 'proof_of_control_required') {
    const takerProof = await signTakerControl(account, chainId);
    ({ status, json } = await post('/rfq/request', { ...body, takerProof }));
  }
  if (status !== 200) throw new Error(`rfq/request HTTP ${status}: ${JSON.stringify(json)}`);
  return json.data; // { rfqId, claimToken, status, quote, transactions, routing }
}

// Report the broadcast swap hash (courtesy; settlement is reconciled on-chain).
export async function submitTx(rfqId, claimToken, txHash) {
  const { status, json } = await post(`/rfq/${rfqId}/submit`, { txHash }, { 'X-Rfq-Claim': claimToken });
  if (status !== 200) throw new Error(`rfq/submit HTTP ${status}: ${JSON.stringify(json)}`);
  return json.data;
}

// Read RFQ status (quoted / submitted / filled / failed / expired / no_quote).
export async function getStatus(rfqId, claimToken) {
  const { status, json } = await get(`/rfq/${rfqId}`, { 'X-Rfq-Claim': claimToken });
  if (status !== 200) throw new Error(`rfq/status HTTP ${status}: ${JSON.stringify(json)}`);
  return json.data;
}
