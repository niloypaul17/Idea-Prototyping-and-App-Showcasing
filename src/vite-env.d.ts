/// <reference types="vite/client" />

// Typed access to the public env vars in .env.local (only VITE_* reach the browser).
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string
  readonly VITE_SUPABASE_ANON_KEY: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

// the glass engine's graphics program (vite.config.ts)
declare module 'virtual:glass-program' {
  export const VERTEX: string
  export const FRAGMENT: string
}
