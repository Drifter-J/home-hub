import { useEffect, useState } from 'react'
import { askQuote } from '@/shared/data/store'
import { parseQuote, untilAsk, type Quote } from './quote'

/**
 * Today's quote once it has arrived, when a request last failed, and the request that is on its way.
 * Kept outside the hook, so a wall that sleeps and wakes later in the day shows the quote without asking again,
 * and a request is never made twice over.
 *
 * In a file of its own, apart from the weather and trains hooks, because the phones load those and never this.
 */
let kept: (Quote & { day: string }) | null = null
let failedAt = -Infinity
let asking: Promise<void> | null = null

function fetchQuote(day: string): Promise<void> {
  asking ??= askQuote().then((answer) => {
    const quote = parseQuote(answer)
    if (quote) kept = { ...quote, day }
    else failedAt = Date.now()
    asking = null
  })
  return asking
}

/**
 * The quote for `day`, as `londonDay` names it, or null while there is none to show.
 *
 * It asks once when first shown and once after each midnight. A quote that has arrived is kept for the rest of
 * its day and never asked for again; a failure is followed by a long wait. Nothing runs while the wall is off.
 */
export function useQuote(day: string): Quote | null {
  const [quote, setQuote] = useState(kept)

  useEffect(() => {
    let stopped = false
    let timer: ReturnType<typeof setTimeout> | undefined

    const check = () => {
      clearTimeout(timer)
      if (stopped || document.hidden) return
      if (kept?.day === day) return setQuote(kept)
      const wait = untilAsk(new Date(), failedAt)
      if (wait > 0) timer = setTimeout(check, wait)
      else void fetchQuote(day).then(check)
    }

    check()
    document.addEventListener('visibilitychange', check)
    return () => {
      stopped = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [day])

  /* Yesterday's quote is never shown today, even before the new one has arrived. */
  return quote?.day === day ? quote : null
}
