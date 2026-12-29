import { Component, type ReactNode } from 'react'

interface Props {
  /** Shown in place of the part that failed. */
  fallback: ReactNode
  children: ReactNode
}

/** Stops one broken part from blanking the whole screen. It tries again by itself after a minute. */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false }
  private retry: ReturnType<typeof setTimeout> | undefined

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: unknown) {
    console.error(error)
    this.retry = setTimeout(() => this.setState({ failed: false }), 60_000)
  }

  componentWillUnmount() {
    clearTimeout(this.retry)
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
