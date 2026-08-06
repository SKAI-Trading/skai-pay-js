import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SkaiPayCheckout, SKAIPAY_PROCESSOR_DISCLOSURE } from './index';

afterEach(() => {
  document.querySelectorAll('[data-skaipay-overlay]').forEach((n) => n.remove());
  vi.restoreAllMocks();
});

describe('SkaiPayCheckout', () => {
  it('renders the trigger and the processor disclosure', () => {
    render(<SkaiPayCheckout apiKey="pk_test_1" environment="sandbox" buttonLabel="Buy sUSD" />);
    expect(screen.getByRole('button', { name: 'Buy sUSD' })).toBeInTheDocument();
    expect(screen.getByText(SKAIPAY_PROCESSOR_DISCLOSURE)).toBeInTheDocument();
  });

  it('opens the sandbox overlay when clicked', async () => {
    render(<SkaiPayCheckout apiKey="pk_test_1" environment="sandbox" variant="overlay" />);
    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => {
      expect(document.querySelector('[data-skaipay-overlay]')).not.toBeNull();
    });
    expect(document.querySelector('iframe')?.getAttribute('src')).toContain('buy-sandbox.moonpay.com');
  });

  it('surfaces an error when production has no backend to sign the session', async () => {
    render(<SkaiPayCheckout apiKey="pk_live" environment="production" />);
    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/apiBaseUrl/);
    });
  });
});
