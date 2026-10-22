import { useCallback } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'

export type BrowseTab = 'sofas' | 'fabrics'

/**
 * Whether the catalog sheet is open, and on which tab, kept in the address (?browse=fabrics). The back button of the
 * phone then closes the sheet instead of leaving the page, and a link can open it directly.
 */
export function useCatalogBrowse() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const raw = params.get('browse')
  const tab: BrowseTab | null = raw === 'fabrics' ? 'fabrics' : raw === 'sofas' ? 'sofas' : null

  const open = useCallback(
    (t: BrowseTab) =>
      setParams(
        (p) => {
          const next = new URLSearchParams(p)
          next.set('browse', t)
          return next
        },
        { state: { ...(history.state?.usr ?? {}), browse: true } }
      ),
    [setParams]
  )

  const setTab = useCallback(
    (t: BrowseTab) =>
      setParams(
        (p) => {
          const next = new URLSearchParams(p)
          next.set('browse', t)
          return next
        },
        { replace: true, state: history.state?.usr ?? null }
      ),
    [setParams]
  )

  const close = useCallback(() => {
    // opened from this page: go back one step; opened by a link: just drop the parameter
    if (history.state?.usr?.browse) navigate(-1)
    else
      setParams(
        (p) => {
          const next = new URLSearchParams(p)
          next.delete('browse')
          return next
        },
        { replace: true }
      )
  }, [navigate, setParams])

  return { tab, open, setTab, close }
}
