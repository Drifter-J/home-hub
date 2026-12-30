import { Quote as QuoteMark } from 'lucide-react'
import { memo } from 'react'
import { useQuote } from '@/shared/live/useQuote'
import { londonDay, QUOTE_CREDIT, quoteLength } from '@/shared/live/quote'

/**
 * The quote of the day. With no quote it draws nothing at all, and the calendar takes the room.
 * In `memo`, and given a time that changes with the minute, so the day is only worked out once a minute. See WallView.
 */
export const QuoteBlock = memo(function QuoteBlock({ now }: { now: Date }) {
  const quote = useQuote(londonDay(now))
  if (!quote) return null

  return (
    <section className="card quote" aria-label="Quote">
      <QuoteMark aria-hidden size={64} strokeWidth={1.6} fill="currentColor" />
      <figure>
        <blockquote className={quoteLength(quote.quote)}>{quote.quote}</blockquote>
        <figcaption>{quote.author}</figcaption>
      </figure>
      <small>{QUOTE_CREDIT}</small>
    </section>
  )
})
