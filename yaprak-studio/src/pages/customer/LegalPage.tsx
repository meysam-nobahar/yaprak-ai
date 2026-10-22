import { Fragment, useEffect, useState } from 'react'
import { FileText } from 'lucide-react'
import { CustomerShell } from '@/components/Layout/CustomerShell'
import { PageHeading } from '@/components/Layout/PageHeading'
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
    <CustomerShell step={0} heading={kind === 'terms' ? 'شرایط استفاده' : 'حریم خصوصی'} backTo="/start">
      <article className="mx-auto flex max-w-2xl flex-col gap-6 rounded-[28px] border border-border-soft bg-surface p-6 sm:p-10">
        <PageHeading eyebrow="یاپراک گالری" icon={FileText} title={kind === 'terms' ? 'شرایط استفاده' : 'حریم خصوصی'} />
        {!legal && !failed && <Skeleton className="h-64 rounded-2xl" />}
        {failed && <p role="alert" className="rounded-2xl bg-surface-soft p-4 text-label text-text-secondary">متن در دسترس نیست. کمی بعد دوباره امتحان کنید.</p>}
        {legal && <Body text={kind === 'terms' ? legal.terms : legal.privacy} />}
      </article>
    </CustomerShell>
  )
}

export const TermsPage = () => <LegalPage kind="terms" />
export const PrivacyPage = () => <LegalPage kind="privacy" />
