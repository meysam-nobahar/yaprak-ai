import { Fragment, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, FileText } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { API_ENABLED, apiFetch } from '@/lib/api'

interface Legal { terms: string; privacy: string; version: string }

/** "## heading", "- item" and blank-line paragraphs, the format the shop writes its texts in. */
function Body({ text }: { text: string }) {
  const blocks = text.trim().split(/\n{2,}/)
  return (
    <div className="flex flex-col gap-4">
      {blocks.map((block, i) => {
        const lines = block.split('\n')
        return (
          <Fragment key={i}>
            {lines.map((line, j) => {
              if (line.startsWith('## ')) return <h2 key={j} className="mt-4 text-h3 font-bold text-text-primary">{line.slice(3)}</h2>
              if (line.startsWith('- ')) return null
              return line.trim() ? <p key={j} className="text-body leading-8 text-text-secondary">{line}</p> : null
            })}
            {lines.some((l) => l.startsWith('- ')) && (
              <ul className="list-disc ps-6 text-body leading-8 text-text-secondary">
                {lines.filter((l) => l.startsWith('- ')).map((l, k) => <li key={k}>{l.slice(2)}</li>)}
              </ul>
            )}
          </Fragment>
        )
      })}
    </div>
  )
}

/** /terms and /privacy: the texts the shop edits in Settings, shown as plain readable pages. */
function LegalPage({ kind }: { kind: 'terms' | 'privacy' }) {
  const [legal, setLegal] = useState<Legal | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    document.title = `${kind === 'terms' ? 'شرایط استفاده' : 'حریم خصوصی'} | یاپراک`
    if (!API_ENABLED) { setFailed(true); return }
    apiFetch<Legal>('/api/legal').then(setLegal).catch(() => setFailed(true))
  }, [kind])

  return (
    <main dir="rtl" lang="fa" className="min-h-dvh bg-canvas px-4 py-8 sm:py-12">
      <article className="mx-auto flex max-w-2xl flex-col gap-6 rounded-2xl bg-surface p-6 shadow-sm sm:p-10">
        <header className="flex flex-col gap-3">
          <Link to="/start" className="flex w-fit items-center gap-2 text-label font-semibold text-brand-green hover:underline"><ArrowRight className="size-4" aria-hidden /> بازگشت به یاپراک</Link>
          <h1 className="flex items-center gap-3 text-h1 font-extrabold"><FileText className="size-7 text-brand-green" aria-hidden /> {kind === 'terms' ? 'شرایط استفاده' : 'حریم خصوصی'}</h1>
        </header>
        {!legal && !failed && <Skeleton className="h-64 rounded-lg" />}
        {failed && <p role="alert" className="rounded-lg bg-surface-soft p-4 text-label text-text-secondary">متن در دسترس نیست. کمی بعد دوباره امتحان کنید.</p>}
        {legal && <Body text={kind === 'terms' ? legal.terms : legal.privacy} />}
      </article>
    </main>
  )
}

export const TermsPage = () => <LegalPage kind="terms" />
export const PrivacyPage = () => <LegalPage kind="privacy" />
