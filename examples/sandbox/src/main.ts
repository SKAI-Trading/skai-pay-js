import { loadSkaiPay, SKAIPAY_PROCESSOR_DISCLOSURE } from '@skai-pay/js';

// --- config (publishable, browser-safe) ------------------------------------
// MoonPay's publicly documented sandbox key. Replace with your own SkaiPay
// MoonPay sandbox key. pk_ keys are safe in the browser.
const SANDBOX_API_KEY = import.meta.env.VITE_MOONPAY_SANDBOX_KEY ?? 'pk_test_YOUR_SANDBOX_KEY';

// Server-side MoonPay URL signer. MoonPay requires a signature whenever the
// widget URL prefills walletAddress or email — the secret key stays in this
// Supabase edge function, never in the browser bundle.
const SIGN_URL =
  import.meta.env.VITE_MOONPAY_SIGN_URL ??
  'https://hpongymihuyqgcecowjr.supabase.co/functions/v1/moonpay-sign';
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY ?? '';

// The merchant wallet that receives sUSD once the buyer's card payment settles.
// In a real integration this comes from the merchant's SkaiPay account.
const MERCHANT_WALLET =
  import.meta.env.VITE_MERCHANT_WALLET ?? '0x000000000000000000000000000000000000dEaD';

async function signMoonPayUrl(url: string): Promise<string> {
  const res = await fetch(SIGN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(SUPABASE_ANON_KEY
        ? { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` }
        : {}),
    },
    body: JSON.stringify({ url }),
  });
  const data = (await res.json().catch(() => ({}))) as { signature?: string; error?: string };
  if (!res.ok || !data.signature) {
    throw new Error(data.error ?? 'Could not sign the checkout URL.');
  }
  return data.signature;
}

// Clean, disclosed referral analytics only (no processor cloaking).
const ref = new URLSearchParams(location.search).get('ref') ?? undefined;

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing #${id}`);
  return el as T;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const usd = (n: number): string =>
  `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// --- offer catalogue --------------------------------------------------------
interface Pkg {
  id: string;
  title: string;
  bundle: string; // "Buy 3, Get 3 Free"
  bottles: number;
  supply: string;
  each: number; // avg price per bottle
  save: number;
  bonus: string;
  tag?: string;
  best?: boolean;
}

const PACKAGES: Pkg[] = [
  {
    id: 'b3g3',
    title: 'Best Value',
    bundle: 'Buy 3, Get 3 Free',
    bottles: 6,
    supply: '6-month supply',
    each: 39.95,
    save: 210,
    bonus: '+ $210 in free bottles',
    tag: 'MOST POPULAR',
    best: true,
  },
  {
    id: 'b2g2',
    title: 'Buy 2, Get 2 Free',
    bundle: 'Buy 2, Get 2 Free',
    bottles: 4,
    supply: '4-month supply',
    each: 49.95,
    save: 115,
    bonus: '+ $115 in free bottles',
    tag: 'GREAT DEAL',
  },
  {
    id: 'b1g1',
    title: 'Buy 1, Get 1 Free',
    bundle: 'Buy 1, Get 1 Free',
    bottles: 2,
    supply: '2-month supply',
    each: 64.95,
    save: 59,
    bonus: '+ $59 in free bottles',
  },
];

const total = (p: Pkg): number => Math.round(p.each * p.bottles * 100) / 100;

let selected: Pkg = PACKAGES[0]!;

// --- disclosures (compliance text, must stay visible) -----------------------
$<HTMLParagraphElement>('disclosure').textContent =
  `${SKAIPAY_PROCESSOR_DISCLOSURE} You are buying sUSD, which settles your order to the merchant on SKAI Chain.`;
$<HTMLParagraphElement>('foot-disclosure').textContent =
  'Checkout is a cryptocurrency purchase: your card buys sUSD via MoonPay, a licensed payment ' +
  'processor. KYC and refunds are handled by MoonPay. This is a sandbox demo — no real charge occurs.';

// Today's date in the urgency banner.
$('today').textContent = new Date().toLocaleDateString('en-US', {
  weekday: 'long',
  month: 'numeric',
  day: 'numeric',
  year: 'numeric',
});

// Gentle "live viewers" drift so the counter feels alive.
const viewerEl = $('viewer-count');
setInterval(() => {
  const cur = Number(viewerEl.textContent) || 14;
  const next = Math.min(29, Math.max(8, cur + (Math.random() < 0.5 ? -1 : 1)));
  viewerEl.textContent = String(next);
}, 4000);

// --- render packages --------------------------------------------------------
const packagesEl = $('packages');

function renderPackages(): void {
  packagesEl.innerHTML = '';
  for (const p of PACKAGES) {
    const el = document.createElement('div');
    el.className = 'pkg' + (p.id === selected.id ? ' is-selected' : '');
    el.setAttribute('role', 'radio');
    el.setAttribute('aria-checked', String(p.id === selected.id));
    el.tabIndex = 0;
    el.innerHTML = `
      ${p.tag ? `<span class="pkg-tag ${p.best ? 'best' : ''}">${p.tag}</span>` : ''}
      <span class="pkg-radio" aria-hidden="true"></span>
      <div class="pkg-info">
        <h3>${p.bundle} · FREE shipping</h3>
        <p>${p.bottles} bottles · ${p.supply}</p>
        <span class="pkg-bonus">${p.bonus}</span>
      </div>
      <div class="pkg-price">
        <div class="each">${usd(p.each)}<small>/ea*</small></div>
        <div class="ship">${usd(total(p))} today</div>
      </div>`;
    const choose = (): void => {
      selected = p;
      renderPackages();
      renderSummary();
    };
    el.addEventListener('click', choose);
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        choose();
      }
    });
    packagesEl.appendChild(el);
  }
}

// --- render order summary ---------------------------------------------------
function renderSummary(): void {
  const t = total(selected);
  $('sum-name').textContent = selected.bundle;
  $('sum-qty').textContent = `${selected.bottles} bottles • ${selected.supply}`;
  $('sum-each').textContent = usd(selected.each);
  $('sum-save').textContent = usd(selected.save);
  $('sum-total').textContent = usd(t);
  $('pay-total').textContent = usd(t);
}

renderPackages();
renderSummary();

// --- form validation --------------------------------------------------------
const formError = $<HTMLParagraphElement>('form-error');
const REQUIRED = ['first', 'last', 'email', 'phone', 'address', 'city', 'state', 'zip'];

function collectDetails(): Record<string, string> | null {
  formError.hidden = true;
  const values: Record<string, string> = {};
  let firstBad: HTMLInputElement | null = null;

  for (const id of REQUIRED) {
    const input = $<HTMLInputElement>(id);
    const v = input.value.trim();
    values[id] = v;
    const bad = !v || (id === 'email' && !EMAIL_RE.test(v));
    input.classList.toggle('invalid', bad);
    if (bad && !firstBad) firstBad = input;
  }
  values.apt = $<HTMLInputElement>('apt').value.trim();

  if (firstBad) {
    formError.textContent =
      firstBad.id === 'email' && firstBad.value.trim()
        ? 'Please enter a valid email address.'
        : 'Please fill in all required fields to continue.';
    formError.hidden = false;
    firstBad.focus();
    firstBad.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return null;
  }
  return values;
}

// --- checkout button --------------------------------------------------------
const checkoutBtn = $<HTMLButtonElement>('checkout');

function setBtnText(btn: HTMLButtonElement, text: string): void {
  const span = btn.querySelector('.cta-text');
  if (span) span.textContent = text;
}

// --- inline payment (embedded card form) ------------------------------------
const payEmbed = $('pay-embed');
const payEmbedFrame = $('pay-embed-frame');
const orderTotalRow = $('order-total-row');

function showPaymentStage(on: boolean): void {
  payEmbed.hidden = !on;
  orderTotalRow.hidden = on;
  checkoutBtn.hidden = on;
  if (on) {
    $('embed-total').textContent = usd(total(selected));
    payEmbed.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

$('embed-back').addEventListener('click', () => {
  payEmbedFrame.innerHTML = '';
  showPaymentStage(false);
});

checkoutBtn.addEventListener('click', async () => {
  const details = collectDetails();
  if (!details) return;

  // Mark the earlier steps complete for the progress bar.
  document.querySelectorAll('.step').forEach((s) => {
    const n = Number((s as HTMLElement).dataset.step);
    s.classList.toggle('is-done', n < 3);
    s.classList.toggle('is-active', n === 3);
  });

  await openCheckout(details.email ?? '');
});

// --- open the inline card form; funds settle to the merchant ----------------
async function openCheckout(buyerEmail: string): Promise<void> {
  const amount = total(selected);

  checkoutBtn.disabled = true;
  setBtnText(checkoutBtn, 'Opening secure payment…');
  try {
    const skaiPay = await loadSkaiPay();
    payEmbedFrame.innerHTML = '';
    const sdk = skaiPay({
      flow: 'buy',
      environment: 'sandbox',
      // Render the card form inline on the page, like a live merchant checkout.
      variant: 'embedded',
      containerId: 'pay-embed-frame',
      apiKey: SANDBOX_API_KEY,
      // walletAddress + email are sensitive prefills → the URL must be signed.
      signUrl: signMoonPayUrl,
      params: {
        baseCurrencyCode: 'usd',
        baseCurrencyAmount: String(amount),
        currencyCode: 'usdc',
        theme: 'light',
        // Funds settle straight to the MERCHANT's wallet — locked so the buyer
        // never chooses, edits, or focuses on a destination address.
        walletAddress: MERCHANT_WALLET,
        lockWalletAddress: 'true',
        // Prefill the buyer's email for their receipt (consented, from the form).
        email: buyerEmail,
        externalTransactionId: `${selected.id}-${Date.now()}`,
        externalCustomerId: ref ?? selected.id,
        redirectURL: location.origin + location.pathname,
      },
    });
    await sdk.show();
    showPaymentStage(true);
  } catch {
    formError.textContent = 'Could not open the secure payment form. Please try again.';
    formError.hidden = false;
  } finally {
    checkoutBtn.disabled = false;
    setBtnText(checkoutBtn, 'RUSH MY ORDER — Pay Securely');
  }
}
