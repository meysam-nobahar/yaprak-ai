import { Search, X } from 'lucide-react'

/** The one search box of the catalog: rounded, with a clear button, always reachable above the list. */
export function SearchField({ value, onChange, placeholder, label }: { value: string; onChange: (v: string) => void; placeholder: string; label: string }) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute inset-y-0 start-3.5 my-auto size-4 text-text-muted" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        enterKeyHint="search"
        className="h-11 w-full rounded-full border border-border-soft bg-surface-soft ps-10 pe-10 text-body outline-none transition-colors placeholder:text-text-muted focus:border-brand-green focus:bg-surface [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button type="button" aria-label="پاک کردن جستجو" onClick={() => onChange('')} className="absolute inset-y-0 end-2.5 my-auto flex size-7 cursor-pointer items-center justify-center rounded-full text-text-muted hover:bg-border-soft">
          <X className="size-4" aria-hidden />
        </button>
      )}
    </div>
  )
}
