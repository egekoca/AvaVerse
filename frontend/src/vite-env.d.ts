/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string
  readonly VITE_FAUCET_PRIVATE_KEY?: string
  readonly VITE_FAUCET_AMOUNT?: string
  readonly VITE_FAUCET_COOLDOWN?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
