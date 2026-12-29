import { Component, useEffect, type ReactNode } from 'react'

const RETRY_MS = 60_000

interface Props {
  /** Shown in place of the part that failed. */
  fallback: ReactNode
  children: ReactNode
}

/** Stops one broken part from blanking the whole screen. It tries again by itself after a minute. */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  private tryAgain = () => this.setState({ failed: false })

  render() {
    if (!this.state.failed) return this.props.children
    return <TryAgainLater onTime={this.tryAgain}>{this.props.fallback}</TryAgainLater>
  }
}

/** Shows the fallback, then asks for another try. The timer stops if the fallback goes away first. */
function TryAgainLater({ onTime, children }: { onTime: () => void; children: ReactNode }) {
  useEffect(() => {
    const timer = setTimeout(onTime, RETRY_MS)
    return () => clearTimeout(timer)
  }, [onTime])
  return children
}
