/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_MOONPAY_SANDBOX_KEY?: string;
  readonly VITE_THIRDWEB_CLIENT_ID?: string;
  readonly VITE_MOONPAY_SIGN_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly VITE_MERCHANT_WALLET?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
