// Quick check: Textile FX preview for USDT -> cNGN (and backup corridors).
// Preview is free, needs no wallet and no signature.
const API = 'https://api.textilecredit.com/v2';

const USDT = '0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e';
const TOKENS = {
  cNGN: '0xF6829D7393dAe24509eb1E52eE8e572e2E271a4f',
  IDRX: '0x18Bc5bcC660cf2B9cE3cd51a404aFe1a0cBD3C22',
  wBRL: '0xD76f5Faf6888e24D9F04Bf92a0c8B921FE4390e0',
  wARS: '0x0DC4F92879B7670e5f4e4e6e3c801D229129D90D',
};

async function preview(sellToken, buyToken, sellAmount, label) {
  const res = await fetch(`${API}/rfq/preview`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chainId: 42220, sellToken, buyToken, sellAmount }),
    signal: AbortSignal.timeout(75_000),
  });
  const json = await res.json();
  console.log(`\n=== ${label} ===`);
  console.log(JSON.stringify(json.data ?? json, null, 2));
}

const sell = (1.5 * 1e6).toString(); // $1.50 USDT (6 decimals)
await preview(USDT, TOKENS.cNGN, sell, 'USDT -> cNGN ($1.50)');
await preview(USDT, TOKENS.IDRX, sell, 'USDT -> IDRX ($1.50)');
await preview(USDT, TOKENS.wBRL, sell, 'USDT -> wBRL ($1.50)');
