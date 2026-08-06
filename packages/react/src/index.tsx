import { useCallback, useMemo, useRef, useState } from 'react';
import {
  loadSkaiPay,
  SKAIPAY_PROCESSOR_DISCLOSURE,
  type SkaiPayConfig,
  type SkaiPaySdk,
} from '@skai-pay/js';

export {
  SKAIPAY_PROCESSOR_DISCLOSURE,
  type SkaiPayConfig,
  type SkaiPayEnvironment,
  type SkaiPayFlow,
  type SkaiPayParams,
  type SkaiPayVariant,
} from '@skai-pay/js';

export interface UseSkaiPayResult {
  show: () => Promise<void>;
  close: () => void;
  loading: boolean;
  error: Error | null;
}

/** Imperative hook: build a checkout from config and open it on demand. */
export function useSkaiPay(config: SkaiPayConfig): UseSkaiPayResult {
  const sdkRef = useRef<SkaiPaySdk | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const show = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const factory = await loadSkaiPay();
      const sdk = factory(config);
      sdkRef.current = sdk;
      await sdk.show();
    } catch (err) {
      setError(err instanceof Error ? err : new Error('SkaiPay: checkout failed'));
    } finally {
      setLoading(false);
    }
  }, [config]);

  const close = useCallback(() => sdkRef.current?.close(), []);

  return { show, close, loading, error };
}

export interface SkaiPayCheckoutProps extends SkaiPayConfig {
  buttonLabel?: string;
  className?: string;
  /** Hide the built-in disclosure line (you must display it elsewhere). */
  hideDisclosure?: boolean;
}

/**
 * Drop-in checkout button. Renders a trigger plus the processor disclosure.
 * The disclosure is shown by default; if you hide it here you are responsible
 * for displaying it elsewhere - it is a compliance requirement, not decoration.
 */
export function SkaiPayCheckout({
  buttonLabel = 'Pay with card',
  className,
  hideDisclosure = false,
  ...config
}: SkaiPayCheckoutProps): JSX.Element {
  const { show, loading, error } = useSkaiPay(config);
  const disclosure = useMemo(() => SKAIPAY_PROCESSOR_DISCLOSURE, []);

  return (
    <div className={className} data-skaipay-checkout>
      <button type="button" onClick={() => void show()} disabled={loading}>
        {loading ? 'Opening…' : buttonLabel}
      </button>
      {hideDisclosure ? null : (
        <p data-skaipay-disclosure style={{ fontSize: 12, opacity: 0.8, marginTop: 8 }}>
          {disclosure}
        </p>
      )}
      {error ? (
        <p role="alert" style={{ fontSize: 12, color: '#f87171', marginTop: 4 }}>
          {error.message}
        </p>
      ) : null}
    </div>
  );
}
