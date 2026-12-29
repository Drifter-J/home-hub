/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Public by design. The locks are in supabase/migrations. */
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_KEY?: string
  /** Set to 1 to keep everything on this device, as the browser tests do. */
  readonly VITE_LOCAL_ONLY?: string
}
