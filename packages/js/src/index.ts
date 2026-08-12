/**
 * SkaiPay JS SDK.
 *
 * A thin, browser-safe client that opens a MoonPay-powered on/off-ramp and
 * settles to sUSD on SKAI Chain. It mirrors the shape of MoonPay's own
 * `loadMoonPay()` loader so the migration is familiar, but bakes in SkaiPay's
 * compliance posture:
 *   - the payment processor (MoonPay) is always disclosed to the buyer;
 *   - only the publishable key ever touches the browser;
 *   - production sessions are signed server-side by your SkaiPay backend -
 *     no secret key or URL-signing logic ships in this SDK.
 */

export type SkaiPayFlow = 'buy' | 'sell';
export type SkaiPayEnvironment = 'sandbox' | 'production';
export type SkaiPayVariant = 'overlay' | 'newTab' | 'embedded';

/** MoonPay is the licensed processor. This disclosure is non-removable. */
export const SKAIPAY_PROCESSOR_DISCLOSURE =
  'Payments are processed by MoonPay. Identity verification (KYC) applies.';

export interface SkaiPayParams {
  /** Destination SKAI wallet for a buy (or source for a sell). */
  walletAddress?: string;
  /**
   * Buyer email to prefill in the processor's flow. This must be an email the
   * buyer gave YOU (e.g. via your own sign-in), passed forward with consent -
   * never scraped back out of the processor.
   */
  email?: string;
  /** Fiat currency, e.g. "usd". */
  baseCurrencyCode?: string;
  /** Fiat amount as a string, e.g. "100". */
  baseCurrencyAmount?: string;
  /** Crypto to receive, e.g. "usdc". */
  currencyCode?: string;
  defaultCurrencyCode?: string;
  externalCustomerId?: string;
  externalTransactionId?: string;
  redirectURL?: string;
  theme?: 'light' | 'dark';
  [key: string]: string | undefined;
}

export interface SkaiPayConfig {
  flow?: SkaiPayFlow;
  environment?: SkaiPayEnvironment;
  variant?: SkaiPayVariant;
  /** Publishable key (pk_...). Safe for the browser; used for sandbox/unsigned flows. */
  apiKey?: string;
  /** SkaiPay backend base URL that mints signed sessions for production. */
  apiBaseUrl?: string;
  /**
   * Server-side URL signer. Receives the fully-built widget URL and returns
   * either the base64 HMAC-SHA256 signature (the SDK URL-encodes and appends
   * it) or a complete signed URL. MoonPay REQUIRES a signature whenever you
   * prefill sensitive params (`walletAddress`, `walletAddresses`, `email`) -
   * the widget refuses to load otherwise. The secret key must stay on your
   * server; only the signature (or signed URL) crosses back to the browser.
   */
  signUrl?: (url: string) => Promise<string> | string;
  params?: SkaiPayParams;
  /** Element id to mount into when variant === 'embedded'. */
  containerId?: string;
  onOpen?: () => void;
  onClose?: () => void;
}

const MOONPAY_HOSTS: Record<SkaiPayEnvironment, Record<SkaiPayFlow, string>> = {
  sandbox: {
    buy: 'https://buy-sandbox.moonpay.com',
    sell: 'https://sell-sandbox.moonpay.com',
  },
  production: {
    buy: 'https://buy.moonpay.com',
    sell: 'https://sell.moonpay.com',
  },
};

/**
 * Builds an unsigned MoonPay widget URL from a config. Valid for sandbox (and
 * any account that does not enforce URL signing). Production accounts that
 * enforce signing must go through `apiBaseUrl` instead - see `resolveUrl`.
 */
export function buildWidgetUrl(config: SkaiPayConfig): string {
  const environment = config.environment ?? 'sandbox';
  const flow = config.flow ?? 'buy';
  const url = new URL(MOONPAY_HOSTS[environment][flow]);
  if (config.apiKey) url.searchParams.set('apiKey', config.apiKey);
  for (const [key, value] of Object.entries(config.params ?? {})) {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

async function fetchSignedUrl(config: SkaiPayConfig): Promise<string> {
  const base = config.apiBaseUrl!.replace(/\/$/, '');
  const res = await fetch(`${base}/onramp/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...config.params, flow: config.flow ?? 'buy' }),
  });
  const data = (await res.json().catch(() => ({}))) as { checkoutUrl?: string; error?: string };
  if (!res.ok || !data.checkoutUrl) {
    throw new Error(data.error ?? 'SkaiPay: failed to create checkout session');
  }
  return data.checkoutUrl;
}

/** Appends a signature to a widget URL, accepting either a bare signature or a full signed URL. */
function applySignature(url: string, signed: string): string {
  if (/[?&]signature=/.test(signed)) return signed; // signer returned the whole URL
  return `${url}&signature=${encodeURIComponent(signed)}`;
}

async function resolveUrl(config: SkaiPayConfig): Promise<string> {
  const environment = config.environment ?? 'sandbox';
  if (environment === 'production') {
    if (config.apiBaseUrl) return fetchSignedUrl(config);
    if (!config.signUrl) {
      throw new Error(
        'SkaiPay: production requires `apiBaseUrl` (or a `signUrl` signer) so the session URL can be signed by your backend.',
      );
    }
  }
  const url = buildWidgetUrl(config);
  if (config.signUrl) return applySignature(url, await config.signUrl(url));
  return url;
}

type SkaiPayEvent = 'open' | 'close';

export class SkaiPaySdk {
  private readonly config: SkaiPayConfig;
  private overlay: HTMLElement | null = null;
  private readonly listeners: Record<SkaiPayEvent, Set<() => void>> = {
    open: new Set(),
    close: new Set(),
  };

  constructor(config: SkaiPayConfig) {
    this.config = config;
  }

  on(event: SkaiPayEvent, handler: () => void): () => void {
    this.listeners[event].add(handler);
    return () => this.listeners[event].delete(handler);
  }

  private emit(event: SkaiPayEvent): void {
    for (const handler of this.listeners[event]) handler();
  }

  /** Opens the checkout using the configured variant. */
  async show(): Promise<void> {
    const url = await resolveUrl(this.config);
    const variant = this.config.variant ?? 'overlay';

    if (variant === 'newTab') {
      if (typeof window !== 'undefined') window.open(url, '_blank', 'noopener,noreferrer');
      this.config.onOpen?.();
      this.emit('open');
      return;
    }

    if (typeof document === 'undefined') return; // SSR no-op

    if (variant === 'embedded') {
      const container = this.config.containerId ? document.getElementById(this.config.containerId) : null;
      if (!container) throw new Error('SkaiPay: embedded variant requires a valid `containerId`.');
      container.appendChild(this.buildFrame(url, false));
    } else {
      this.overlay = this.buildOverlay(url);
      document.body.appendChild(this.overlay);
    }
    this.config.onOpen?.();
    this.emit('open');
  }

  close(): void {
    if (this.overlay && this.overlay.parentNode) {
      this.overlay.parentNode.removeChild(this.overlay);
    }
    this.overlay = null;
    this.config.onClose?.();
    this.emit('close');
  }

  private buildFrame(url: string, fill: boolean): HTMLIFrameElement {
    const frame = document.createElement('iframe');
    frame.src = url;
    frame.title = 'SkaiPay checkout (MoonPay)';
    frame.allow = 'accelerometer; autoplay; camera; gyroscope; payment';
    frame.style.border = 'none';
    frame.style.width = fill ? '100%' : '100%';
    frame.style.height = fill ? '100%' : '640px';
    frame.style.maxWidth = fill ? 'none' : '480px';
    return frame;
  }

  private buildOverlay(url: string): HTMLElement {
    const overlay = document.createElement('div');
    overlay.setAttribute('data-skaipay-overlay', '');
    Object.assign(overlay.style, {
      position: 'fixed',
      inset: '0',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '12px',
      background: 'rgba(6, 8, 16, 0.72)',
      zIndex: '2147483647',
    } satisfies Partial<CSSStyleDeclaration>);

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) this.close();
    });

    const card = document.createElement('div');
    Object.assign(card.style, {
      position: 'relative',
      width: '100%',
      maxWidth: '480px',
      background: '#0b0e17',
      borderRadius: '16px',
      overflow: 'hidden',
      boxShadow: '0 24px 64px rgba(0,0,0,0.5)',
    } satisfies Partial<CSSStyleDeclaration>);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Close checkout');
    closeBtn.textContent = '\u00d7';
    Object.assign(closeBtn.style, {
      position: 'absolute',
      top: '8px',
      right: '10px',
      zIndex: '1',
      width: '28px',
      height: '28px',
      border: 'none',
      borderRadius: '50%',
      background: 'rgba(255,255,255,0.12)',
      color: '#fff',
      fontSize: '18px',
      cursor: 'pointer',
    } satisfies Partial<CSSStyleDeclaration>);
    closeBtn.addEventListener('click', () => this.close());

    card.appendChild(closeBtn);
    card.appendChild(this.buildFrame(url, false));

    const disclosure = document.createElement('p');
    disclosure.setAttribute('data-skaipay-disclosure', '');
    disclosure.textContent = SKAIPAY_PROCESSOR_DISCLOSURE;
    Object.assign(disclosure.style, {
      margin: '0',
      maxWidth: '480px',
      textAlign: 'center',
      fontSize: '12px',
      lineHeight: '1.4',
      color: 'rgba(255,255,255,0.8)',
      fontFamily: 'system-ui, sans-serif',
    } satisfies Partial<CSSStyleDeclaration>);

    overlay.appendChild(card);
    overlay.appendChild(disclosure);
    return overlay;
  }
}

/**
 * Loads the SkaiPay SDK and returns a factory, mirroring `loadMoonPay()`.
 *
 * @example
 * const skaiPay = await loadSkaiPay();
 * const sdk = skaiPay({
 *   flow: 'buy',
 *   environment: 'sandbox',
 *   variant: 'overlay',
 *   apiKey: 'pk_test_...',
 *   params: { baseCurrencyCode: 'usd', baseCurrencyAmount: '100', currencyCode: 'usdc' },
 * });
 * sdk.show();
 */
export async function loadSkaiPay(): Promise<(config: SkaiPayConfig) => SkaiPaySdk> {
  return (config: SkaiPayConfig) => new SkaiPaySdk(config);
}
