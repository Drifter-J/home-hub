/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Public by design. The locks are in supabase/migrations. */
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_KEY?: string
  /** Base addresses for live trains and weather. Optional: the public ones are used without them. */
  readonly VITE_TFL_API?: string
  readonly VITE_WEATHER_API?: string
  /** Set to 1 to keep everything on this device, as the browser tests do. */
  readonly VITE_LOCAL_ONLY?: string
}
