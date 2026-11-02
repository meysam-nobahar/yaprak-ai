import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import { RotateCcw, TriangleAlert, WifiOff } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface Props {
  children: ReactNode
  /** The boundary clears itself when this changes (e.g. the route), so one broken page does not poison the next. */
  resetKey?: string
  /** What to show instead of the crashed part. Omit for the default message with a retry button; `null` renders nothing. */
  fallback?: ReactNode
  /** Called once per crash (for logging). */
  onError?: (error: Error) => void
  /** Smaller message for a widget instead of a whole page. */
  compact?: boolean
}

interface State {
  error: Error | null
}

/** A page's code file did not arrive (weak connection, offline, or a phone still holding the previous release). */
export const isChunkLoadError = (e: Error | null) =>
  Boolean(e) && /dynamically imported module|Importing a module script failed|error loading dynamically imported|Unable to preload CSS/i.test(e!.message)

/**
 * Keeps a crash inside the part that crashed: the rest of the app (menu, header, other pages) stays usable.
 * Without it, one failing component unmounts the whole React tree and the user sees a white page.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', error, info.componentStack)
    this.props.onError?.(error)
  }

  componentDidUpdate(prev: Props) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null })
  }

  render() {
    if (!this.state.error) return this.props.children
    if (this.props.fallback !== undefined) return this.props.fallback
    // a failed import stays failed inside React: only a fresh page load fetches it again
    if (isChunkLoadError(this.state.error)) {
      return (
        <div role="alert" dir="rtl" lang="fa" className="mx-auto flex max-w-md flex-col items-center gap-4 py-16 text-center">
          <WifiOff className="size-10 text-warning" aria-hidden />
          <div className="flex flex-col gap-1">
            <p className="text-h3 font-bold text-text-primary">این صفحه کامل بارگیری نشد</p>
            <p className="text-body text-text-secondary">اتصال اینترنت ضعیف یا قطع است. وقتی وصل شدید، دوباره باز کنید.</p>
          </div>
          <Button type="button" variant="outline" onClick={() => window.location.reload()}>
            <RotateCcw data-icon="inline-start" aria-hidden /> بارگیری دوباره
          </Button>
        </div>
      )
    }
    return (
      <div role="alert" dir="rtl" lang="fa" className={this.props.compact ? 'flex items-center gap-3 rounded-lg bg-error/10 p-4 text-label text-error' : 'mx-auto flex max-w-md flex-col items-center gap-4 py-16 text-center'}>
        <TriangleAlert className={this.props.compact ? 'size-5 shrink-0' : 'size-10 text-warning'} aria-hidden />
        <div className="flex flex-col gap-1">
          <p className={this.props.compact ? 'font-semibold' : 'text-h3 font-bold text-text-primary'}>این بخش درست باز نشد</p>
          {!this.props.compact && <p className="text-body text-text-secondary">مشکلی پیش آمد، اما بقیهٔ برنامه سالم است. دوباره امتحان کنید یا به بخش دیگری بروید.</p>}
        </div>
        <Button type="button" variant="outline" size={this.props.compact ? 'sm' : 'default'} onClick={() => this.setState({ error: null })}>
          <RotateCcw data-icon="inline-start" aria-hidden /> تلاش دوباره
        </Button>
      </div>
    )
  }
}
