# SkaiPay JS/React SDK

Client SDKs for **SkaiPay** — a compliant on/off-ramp that lets users buy **sUSD**
on SKAI Chain with a card, powered by **MoonPay**.

> **Compliance by design.** MoonPay is a licensed payment processor and runs
> KYC/AML. SkaiPay **always discloses MoonPay** to the buyer and **preserves
> refunds**. These SDKs only ever hold a **publishable** key in the browser;
> production sessions are signed by your SkaiPay backend. There is no no-KYC
> mode and no processor cloaking.

## Packages

| Package | Description |
| --- | --- |
| [`@skai-pay/js`](packages/js) | Framework-agnostic loader + hosted checkout (`loadSkaiPay()`). |
| [`@skai-pay/react`](packages/react) | React bindings: `<SkaiPayCheckout>` and `useSkaiPay()`. |

Native SDKs (`react-native`, iOS, Android) are planned as thin wrappers over the
same hosted flow.

## Quick start (JS)

```bash
npm install @skai-pay/js
```

```ts
import { loadSkaiPay } from '@skai-pay/js';

const skaiPay = await loadSkaiPay();
const sdk = skaiPay({
  flow: 'buy',
  environment: 'sandbox',      // 'sandbox' | 'production'
  variant: 'overlay',          // 'overlay' | 'newTab' | 'embedded'
  apiKey: 'pk_test_...',       // publishable key (sandbox / unsigned flows)
  params: { baseCurrencyCode: 'usd', baseCurrencyAmount: '100', currencyCode: 'usdc' },
});
sdk.show();
```

For **production**, pass `environment: 'production'` and `apiBaseUrl` pointing at
your SkaiPay backend, which mints a signed MoonPay session:

```ts
skaiPay({ environment: 'production', apiBaseUrl: 'https://pay.skai.trade', params: { walletAddress } });
```

## Quick start (React)

```tsx
import { SkaiPayCheckout } from '@skai-pay/react';

<SkaiPayCheckout
  environment="sandbox"
  apiKey="pk_test_..."
  params={{ baseCurrencyCode: 'usd', baseCurrencyAmount: '100', currencyCode: 'usdc' }}
/>;
```

## Sandbox demo

[`examples/sandbox`](examples/sandbox) is the branded demo deployed to
`paytest.skai.trade`. It runs entirely in MoonPay **sandbox** mode — test cards
only, no real payment, no funds move.

```bash
npm install
npm run dev -w @skai-pay/sandbox-demo
```

## Develop

```bash
npm install
npm run typecheck
npm run build
npm test
```
