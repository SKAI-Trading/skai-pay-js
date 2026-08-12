import { describe, expect, it, vi } from 'vitest';
import {
  buildWidgetUrl,
  loadSkaiPay,
  SKAIPAY_PROCESSOR_DISCLOSURE,
  SkaiPaySdk,
} from './index';

describe('buildWidgetUrl', () => {
  it('targets the MoonPay sandbox buy host by default', () => {
    const url = new URL(buildWidgetUrl({ apiKey: 'pk_test_1' }));
    expect(url.origin).toBe('https://buy-sandbox.moonpay.com');
    expect(url.searchParams.get('apiKey')).toBe('pk_test_1');
  });

  it('targets the production host and passes params through', () => {
    const url = new URL(
      buildWidgetUrl({
        environment: 'production',
        flow: 'buy',
        apiKey: 'pk_live_1',
        params: { baseCurrencyCode: 'usd', baseCurrencyAmount: '100', currencyCode: 'usdc' },
      }),
    );
    expect(url.origin).toBe('https://buy.moonpay.com');
    expect(url.searchParams.get('baseCurrencyCode')).toBe('usd');
    expect(url.searchParams.get('baseCurrencyAmount')).toBe('100');
    expect(url.searchParams.get('currencyCode')).toBe('usdc');
  });

  it('drops empty params', () => {
    const url = new URL(buildWidgetUrl({ apiKey: 'pk', params: { walletAddress: '' } }));
    expect(url.searchParams.has('walletAddress')).toBe(false);
  });

  it('selects the sell host for the sell flow', () => {
    const url = new URL(buildWidgetUrl({ flow: 'sell' }));
    expect(url.origin).toBe('https://sell-sandbox.moonpay.com');
  });
});

describe('SkaiPaySdk overlay', () => {
  it('renders an overlay with the non-removable processor disclosure', async () => {
    const skaiPay = await loadSkaiPay();
    const sdk = skaiPay({ environment: 'sandbox', variant: 'overlay', apiKey: 'pk_test_1' });
    await sdk.show();

    const overlay = document.querySelector('[data-skaipay-overlay]');
    expect(overlay).not.toBeNull();
    const disclosure = document.querySelector('[data-skaipay-disclosure]');
    expect(disclosure?.textContent).toBe(SKAIPAY_PROCESSOR_DISCLOSURE);
    expect(document.querySelector('iframe')?.getAttribute('src')).toContain('buy-sandbox.moonpay.com');

    sdk.close();
    expect(document.querySelector('[data-skaipay-overlay]')).toBeNull();
  });

  it('requires apiBaseUrl in production so the URL can be signed server-side', async () => {
    const sdk = new SkaiPaySdk({ environment: 'production', apiKey: 'pk_live' });
    await expect(sdk.show()).rejects.toThrow(/apiBaseUrl/);
  });

  it('signs the sandbox URL via the signUrl hook and appends the encoded signature', async () => {
    const signUrl = vi.fn().mockResolvedValue('a+b/c=');
    const sdk = new SkaiPaySdk({
      environment: 'sandbox',
      variant: 'newTab',
      apiKey: 'pk_test_1',
      signUrl,
      params: { walletAddress: '0x1', email: 'a@b.co' },
    });
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(null);
    await sdk.show();

    expect(signUrl).toHaveBeenCalledOnce();
    const opened = String(openSpy.mock.calls[0]?.[0]);
    // base64 signature must be URL-encoded when appended.
    expect(opened).toContain('&signature=a%2Bb%2Fc%3D');

    openSpy.mockRestore();
  });

  it('accepts a fully signed URL returned by the signUrl hook', async () => {
    const signed = 'https://buy-sandbox.moonpay.com/?apiKey=pk_test_1&signature=zzz';
    const sdk = new SkaiPaySdk({
      environment: 'sandbox',
      variant: 'newTab',
      apiKey: 'pk_test_1',
      signUrl: () => signed,
    });
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(null);
    await sdk.show();

    expect(openSpy).toHaveBeenCalledWith(signed, '_blank', 'noopener,noreferrer');
    openSpy.mockRestore();
  });

  it('fetches a signed session from the backend in production', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ checkoutUrl: 'https://buy.moonpay.com/?signature=abc' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const sdk = new SkaiPaySdk({
      environment: 'production',
      variant: 'newTab',
      apiBaseUrl: 'https://pay.skai.trade/',
      params: { walletAddress: '0x1' },
    });
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(null);
    await sdk.show();

    expect(fetchMock).toHaveBeenCalledWith(
      'https://pay.skai.trade/onramp/session',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(openSpy).toHaveBeenCalledWith(
      'https://buy.moonpay.com/?signature=abc',
      '_blank',
      'noopener,noreferrer',
    );

    openSpy.mockRestore();
    vi.unstubAllGlobals();
  });
});
