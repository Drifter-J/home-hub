/** What the database said about one change that was sent. */
export interface Answer {
  /** The HTTP status. Supabase gives 0 when the request never got an answer. */
  status: number
  error: { code?: string } | null
  /** How many rows the database says it saved or removed, when that was asked for. */
  rows?: number
}

export type Outcome = 'saved' | 'retry' | 'refused'

/* An expired or missing sign-in token. Supabase refreshes it by itself, so the change is sent again. */
const SIGN_IN_CODES = new Set(['PGRST301', 'PGRST302', 'PGRST303'])

/**
 * Whether a change reached the database, should wait and go again, or was turned away for good.
 * Only a firm "no" from the database undoes a change here. Anything that may pass by itself (no
 * connection, a timeout, too many requests, a server or gateway fault, an expired sign-in) is kept and
 * sent again, because undoing it would throw away an edit the database might have accepted.
 */
export function outcomeOf({ status, error, rows }: Answer): Outcome {
  if (error) {
    if (status === 0 || status === 401 || status === 408 || status === 429 || status >= 500) return 'retry'
    if (error.code && SIGN_IN_CODES.has(error.code)) return 'retry'
    return 'refused'
  }
  /* The row rules turn a save away by saving nothing, with no error. That is a refusal too. */
  if (rows === 0) return 'refused'
  return 'saved'
}
