/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the Cloudflare Worker that relays Alpaca US stock data (see /worker). */
  readonly VITE_US_STOCK_PROXY?: string
  /** GitHub Pages deployment run and attempt, injected during production builds. */
  readonly VITE_DEPLOY_REVISION?: string
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
