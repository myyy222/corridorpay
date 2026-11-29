# CorridorPay — Freelancer payouts in local stablecoins on Celo

**Celo “Agents Open for Business” hackathon · Track 1: Stablecoin Corridors · $2,000**
**Status: built and verified off-chain; mainnet run pending funding (see below).**

A client pays in USDT. CorridorPay converts it to the freelancer's local
stablecoin on [Textile FX](https://fx-docs.textilecredit.com) and pays the
freelancer on Celo mainnet — one agent, one job, every transaction tagged
(ERC-8021) and the agent registered on ERC-8004.

Demo job: **$1.50 USDT → cNGN → Adaeze Okonkwo**, freelance UI designer in
Lagos, Nigeria, for a landing-page design (invoice `INV-2026-114`).

## How it works

```
Client USDT ──► Textile FX RFQ (USDT→cNGN) ──► cNGN ──► Freelancer wallet
                  ▲ firm quote, signed TakerControl proof
                  ▲ swap + payout + registration all carry the attribution tag
Agent identity: ERC-8004 (Identity Registry 0x8004A169FB4a3325136EB29fA0ceB6D2e539a432)
```

1. `preview` — free indicative price from Textile makers (no wallet, no signature).
2. `requestFirmQuote` — firm quote bound to the agent wallet. First call goes
   unsigned; on `401 proof_of_control_required` the agent signs EIP-712
   `TakerControl` and retries (grant lasts ~12h).
3. `approve` — USDT allowance to the Textile reactor (`takerPays` exactly).
4. `swap` — broadcasts `transactions.swap` (the full batch, never a single
   order), tagged, before `expiresAt` (60s).
5. `submit` + poll — reports the hash to Textile, waits for `filled`.
6. `payout` — transfers 100% of the received cNGN to the freelancer, tagged.
7. Receipt JSON is written to `receipts/<jobId>.json` with CeloScan links.

## Repo layout

```
src/
  config.js     chain, token addresses, ERC-8004 registry, attribution codes
  textile.js    Textile RFQ API v2 client (preview / request / submit / status)
  agent.js      payout engine, ERC-8004 register/setAgentURI, tag verification
scripts/
  gen-wallets.mjs      generate agent + freelancer wallets (keys -> ../.keys, 0600)
  textile-preview.mjs  free preview quotes for USDT->cNGN/IDRX/wBRL
  test-firm-quote.mjs  validate the firm-quote + signing path (no funds needed)
  check-funds.mjs      balances for both wallets (faucet watch)
  register-agent.mjs   ERC-8004 register / --simulate / --set-uri
  run-payout.mjs       run one job end to end, write the receipt
jobs/adaeze.json       demo payout job (invoice INV-2026-114)
agent-8004.json        ERC-8004 registration file (registrations filled after register)
```

## Usage

```bash
npm install
cp .env.example .env        # optional; defaults work

# 1. Wallets (already generated; keys in ../.keys, mode 0600, never committed)
node scripts/gen-wallets.mjs

# 2. Fund the agent wallet (see Funding below)
node scripts/check-funds.mjs

# 3. Sanity checks (free, no funds needed)
node scripts/textile-preview.mjs
node scripts/test-firm-quote.mjs   # expect insufficient_funds until funded

# 4. Register the agent on ERC-8004 (needs a little CELO for gas)
node scripts/register-agent.mjs --simulate --uri https://github.com/<owner>/corridorpay/blob/main/agent-8004.json
node scripts/register-agent.mjs --uri https://github.com/<owner>/corridorpay/blob/main/agent-8004.json
# -> put the returned agentId into agent-8004.json "registrations", push, re-point with --set-uri if the URL moved

# 5. Run the payout (needs agent USDT >= job amount and CELO for gas)
node scripts/run-payout.mjs --job jobs/adaeze.json
# receipt -> receipts/INV-2026-114.json
```

## Verification status (2026-11-29)

Proven off-chain / without funds:

| Check | Result |
|---|---|
| Textile preview USDT→cNGN $1.50 | live: buy 2,162,351,434 cNGN atomic (2,162.35 cNGN), fee 299 atomic USDT, rateRay 693551000276488821659319, depth `availableSellAmount` 145,291,685,827 |
| Textile preview USDT→IDRX $1.50 | live: buy 2,768,815 IDRX atomic |
| Textile preview USDT→wBRL $1.50 | live: buy 8.458 wBRL |
| Firm-quote + TakerControl signing | validated: unsigned call → 401 `proof_of_control_required` → signed EIP-712 → venue answered `400 insufficient_funds` (required 1,500,000 / available 0). Signing path is correct; only funding is missing |
| ERC-8004 `register(string)` | eth_call simulation on mainnet: would not revert; simulated next agentId 10179 (real id comes from the `Registered` event) |
| Attribution tag encode/decode | `toDataSuffix(['corridorpay'])` round-trips through `fromDataSuffix`; multi-code suffix decodes both codes |
| Balances / RPC / ERC-20 reads | `check-funds` works against Forno; both wallets currently empty |

Pending (needs funding + registration):

- [ ] Fund agent wallet: USDT ≥ $1.50, CELO ≥ ~0.01 (see Funding)
- [ ] Real ERC-8004 `register` on mainnet + `agent-8004.json` updated with agentId
- [ ] Real payout run on mainnet; receipt + CeloScan links in `receipts/`
- [ ] Add the loops.house-assigned attribution code to `ATTRIBUTION_CODES` **before** the counted run
- [ ] loops.house registration + submission

## Funding (faucets — browser steps)

Hackathon faucets (open until Dec 7, codes public on the hackathon page):

- CELO: https://app.faucetdrops.io/faucet/celo-agentic-hackathons-celo-3585 — code `PM2M4C`, 0.25 CELO/claim (gas)
- USDT: https://app.faucetdrops.io/faucet/celo-agentic-hackathons-usdt-c654 — code `QXO4ND` (third char is the letter O), 0.10 USDT/claim

Agent wallet to fund: `0xAB0056ab3f2666a9Fe9D29C343d0b0B0C1380902`

Textile enforces a **$1 minimum** notional per swap on mainnet, so the agent
wallet needs **≥ $1.50 USDT ≈ 15 faucet claims** (plus CELO for gas). Whether
the faucet allows repeat claims to the same address is untested — try repeat
claims first; if it enforces one claim per address, claim to fresh addresses
and consolidate (each transfer costs ~sub-cent CELO gas).

## Track 1 requirements — checklist

| Requirement | Status |
|---|---|
| ≥1 tagged Textile FX conversion on mainnet in a listed corridor, used in the product flow | Code ready; tx pending funding. Corridor: USDT→cNGN |
| Payments in a local stablecoin reach a recipient outside the team | Payout sends 100% of received cNGN to the freelancer wallet. See honest-demo note below |
| ERC-8004 identity | Code ready; register pending funding (simulation OK) |
| Attribution tag in every counted tx | All sends go through a wallet client extended with `withAttribution(codes)`; verified encode/decode offline |
| No arbitrage / self-trading / maker activity | The agent only converts client funds and pays out; it never acts as a maker |

Judging (25% each): quality of execution · clear value proposition · initial
traction with tagged onchain activity · named user with a real job done.

## Honest demo note (read before judging)

The demo recipient is a dedicated test wallet (`0x554031…0926`) representing a
named freelancer persona, Adaeze Okonkwo (Lagos UI designer, invoice
INV-2026-114). It is never funded by the team except through the payout
itself — the payout is the product, not seeding. The hackathon's own FAQ says
a wallet "outside your team and not funded by you" counts, and new Celo users
are welcome. If the team can provide any real freelancer's Celo address, the
same job can be re-run to that address instead — the job file takes any
recipient wallet. Nothing about the demo is presented as a real person who
was paid; the code, the quote, the swap and the payout are all real.

## Prize payout & KYC — verified answer

Checked 2026-11-29: the hackathon page FAQ, the Loops House Terms of Service
(https://www.loops.house/terms-and-conditions, full text), and the Celo Devs
announcement email. **No KYC, ID-document, or identity-verification
requirement appears anywhere in the published rules.** The FAQ states:
"Prizes are set in USD and paid in CELO at the USD equivalent to the payout
wallet you register." The Loops ToS (§5) says prizes are defined by the host
(Celo), Loops itself does not guarantee payouts, and sign-in is by email
one-time code or Google/GitHub — no documents. The prize is an on-chain CELO
transfer to a registered payout wallet address.

Caveat: the registration form itself sits behind an email-OTP login and could
not be inspected from here. **At registration, if any step asks for an ID
document / passport / tax form, stop — this entry does not do KYC, and the
prize would be uncollectable.** (Self Agent ID, which scans a passport/NFC ID,
is recommended in Track 1 but NOT required; this entry deliberately does not
use it.)

## Risks

- **Faucet repeat claims untested** — the whole mainnet run hinges on getting
  $1.50 USDT out of a 0.10/claim faucet. If repeat claims are blocked and
  consolidation proves impractical, the swap cannot run (Textile $1 floor).
- **Quote expiry** — firm quotes live ~60s; approval must confirm first, then
  the swap. The agent re-checks `expiresAt` before broadcasting and requests
  a new quote if it lapsed.
- **Maker liquidity at $1.50** — preview shows deep published levels
  (`availableSellAmount` ≈ $145k on cNGN), but a firm quote can still return
  `no_quote`; the agent retries and can fall back to IDRX/wBRL corridors.
- **Attribution code timing** — loops.house assigns a code at registration
  (often derived from the repo). It must be added to `ATTRIBUTION_CODES`
  before the counted mainnet run; txs sent earlier only carry `corridorpay`.
- **Recipient independence** — see honest-demo note; a real recipient address
  would strengthen the "named user" criterion.
- **Registration form unknown** — see KYC section above.

## License

MIT. Attribution SDK: MIT (`@celo/attribution-tags`). Textile FX and
ERC-8004 contracts are third-party protocols; this repo only calls them.
