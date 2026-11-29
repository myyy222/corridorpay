// CorridorPay — shared config (Celo mainnet, Track 1: Stablecoin Corridors).
export const CHAIN_ID = 42220;
export const RPC_URL = process.env.CELO_RPC_URL || 'https://forno.celo.org';
export const TEXTILE_API = 'https://api.textilecredit.com/v2';

export const TOKENS = {
  USDT: '0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e', // 6 decimals
  cNGN: '0xF6829D7393dAe24509eb1E52eE8e572e2E271a4f', // 6 decimals
  IDRX: '0x18Bc5bcC660cf2B9cE3cd51a404aFe1a0cBD3C22', // 2 decimals (Indonesian rupiah stablecoin)
  wARS: '0x0DC4F92879B7670e5f4e4e6e3c801D229129D90D',
  wBRL: '0xD76f5Faf6888e24D9F04Bf92a0c8B921FE4390e0',
  wMXN: '0x337E7456B420bD3481e7FA61fA9850343d610d34',
  wCOP: '0x8a1D45e102e886510e891d2Ec656a708991e2D76', // 18 decimals
};

// Textile LimitOrderReactor on Celo (from the hackathon page; the RFQ
// response also returns the reactor address — prefer the response value).
export const TEXTILE_REACTOR = '0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3';

// ERC-8004 Identity Registry on Celo mainnet.
export const IDENTITY_REGISTRY = '0x8004A169FB4a3325136EB29fA0ceB6D2e539a432';

// Attribution codes (ERC-8021). Default is our own code; after loops.house
// registration, add the assigned code (likely codeFromRepo of the repo) here
// via ATTRIBUTION_CODES="corridorpay,celo_xxxxxxxxxxxx" — both ride the tx.
export const ATTRIBUTION_CODES = (process.env.ATTRIBUTION_CODES || 'corridorpay')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

// Minimum Textile RFQ size on mainnet: $1 of notional (docs: RFQ endpoints).
export const MIN_SWAP_USD = 1;
