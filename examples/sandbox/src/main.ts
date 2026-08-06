import { loadSkaiPay, SKAIPAY_PROCESSOR_DISCLOSURE } from '@skai-pay/js';

// MoonPay's publicly documented sandbox demo key. Replace with your own
// SkaiPay MoonPay sandbox key. Publishable (pk_) keys are safe in the browser.
const SANDBOX_API_KEY = import.meta.env.VITE_MOONPAY_SANDBOX_KEY ?? 'pk_test_YOUR_SANDBOX_KEY';

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing #${id}`);
  return el as T;
};

// Clean, disclosed referral analytics only (no processor cloaking / CPA cloak).
const ref = new URLSearchParams(location.search).get('ref') ?? undefined;

document.getElementById('disclosure')!.textContent = SKAIPAY_PROCESSOR_DISCLOSURE;

const amountEl = $<HTMLInputElement>('amount');
const walletEl = $<HTMLInputElement>('wallet');
const errorEl = $<HTMLParagraphElement>('error');
const payBtn = $<HTMLButtonElement>('pay');

function showError(message: string): void {
  errorEl.textContent = message;
  errorEl.hidden = false;
}

payBtn.addEventListener('click', async () => {
  errorEl.hidden = true;
  const amount = Number(amountEl.value);
  if (!Number.isFinite(amount) || amount <= 0) {
    showError('Enter a valid amount.');
    return;
  }

  payBtn.disabled = true;
  payBtn.textContent = 'Opening…';
  try {
    const skaiPay = await loadSkaiPay();
    const sdk = skaiPay({
      flow: 'buy',
      environment: 'sandbox',
      variant: 'overlay',
      apiKey: SANDBOX_API_KEY,
      params: {
        baseCurrencyCode: 'usd',
        baseCurrencyAmount: String(amount),
        currencyCode: 'usdc',
        theme: 'dark',
        ...(walletEl.value ? { walletAddress: walletEl.value } : {}),
        ...(ref ? { externalCustomerId: ref } : {}),
      },
    });
    await sdk.show();
  } catch {
    showError('Could not open checkout. Please try again.');
  } finally {
    payBtn.disabled = false;
    payBtn.textContent = 'Continue to checkout';
  }
});
