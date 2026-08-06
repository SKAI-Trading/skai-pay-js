/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_MOONPAY_SANDBOX_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
