# Quotes (پیش‌فاکتور) — work checkpoint

Approved by the user on 2026-10-14 (they went to sleep: finish everything without asking). This file is the source of truth for resuming after an interruption.

## Rules
- Additive only: do not break existing flows; run `npx vitest run` (yaprak-api) and `npx tsc -b`, lint, `npm run build` (yaprak-studio) before every commit.
- Each step ends with: commit, `git tag vX`, push (`git -c credential.helper='!gh auth git-credential' push origin main --tags`), `gh release create`, then update the status table below and commit it.
- Use Write/Edit tools for files (shell heredocs with Persian text break). Use `-c user.name=YAPRAK -c user.email=locypen@gmail.com` for commits and end messages with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Never enter passwords into the live site; never commit SOFTCASE_TECHNICAL_SHEET.pdf, docs/brochure, docs/infrastructure-plan.
- Local test servers: API `PORT=8788 DATA_DIR=<temp> ... node --import tsx src/index.ts`, web `MSYS_NO_PATHCONV=1 API_TARGET=http://127.0.0.1:8788 VITE_API_URL=/ npx vite --port 5174 --strictPort` (kill both and delete the temp dir when done).

## Decisions (defaults)
Prices entered by hand per line; money stored as integer rial, shown as toman; VAT optional, default off; validity default 7 days; number `PF-<jalali year>-<4 digits>`; roles `admin` (manager) and `staff` (sales); quote lines from the catalog or typed by hand; fabric per line with mode `per-meter` (price per meter x meters) or `total`; discount toggle per quote (shown on the print only when on); delivery date (Jalali) + optional note; A5 print template is a versioned JSON template; sharing = public token link, SMS (sms.ir), WhatsApp wa.me link, Rubika copy/share, Bale if linked; no server PDF, no official WhatsApp API, no Rubika API.

## Status
| Step | What | State |
|---|---|---|
| A | Staff accounts and roles, real profile/password, registeredBy on customers | done (v1.0.0) |
| B | Quotes backend (model, numbering, pricing, discount, delivery, snapshot, settings/template store, tests) | done (v1.1.0) |
| C | Admin UI: CRM tab, /admin/quotes, editor, A5 print, timeline, stage move | done (v1.2.0) |
| D | Public /q/:token page, SMS/WhatsApp/Rubika/Bale sending, viewed status | done (v1.3.0) |
| E | Staff preview for in-store customers, template settings page, docs, final release | done (v1.4.0) |

## Notes (append as you go)
- B done: `yaprak-api/src/quotes/{jalali,pricing,types,service}.ts`, `routes/quotes.ts`, tables `quotes` + `quoteSettings`. Admin API: `GET/POST /api/admin/quotes`, `GET/PATCH/DELETE /:id`, `POST /:id/status` (sent|accepted|rejected|draft), `POST /:id/duplicate`, `GET/PUT /quotes/settings` (PUT admin+manager). Roles actually: admin / manager / support (not `staff`). Service exports for step D: `markViewed`, `publicView(q, template)`, `effectiveStatus`; token on `quote.token`. Fabric amount applies to the whole line (not × qty). Sending a quote moves the customer to «پیشنهاد قیمت», accepting to «خرید». History kind `quote` added (frontend TimelineKind needs it in step C).
- C done: frontend `components/Quotes/{QuoteSheet,QuoteEditor,QuoteViewer,QuoteList,CustomerQuotes}.tsx`, `pages/admin/QuotesPage.tsx` (`/admin/quotes?q=<id>`), `services/quotes.service.ts`, `lib/{quote,quotePricing,jalali}.ts`, `types/quotes.ts`. CRM customer panel has a «پیش‌فاکتور» tab. Print = `QuotePrintCopy` portal + `printQuote()` (print CSS at end of index.css). `QuoteSheet` takes `QuoteSheetData` so step D's public page can reuse it. Viewer buttons for step D sharing go next to «چاپ» in `QuoteViewer.tsx`.
- D done: `POST /api/admin/quotes/:id/share {channel: sms|bale|whatsapp|rubika|link}` → `{url,text,delivered,quote}` (sms via `ctx.sms`, bale via `messaging.sendToCustomer`; whatsapp/rubika/link return text for the staff to send; sharing a draft marks it sent; expired → 409), public `GET /api/public/quotes/:token` (404 for drafts, marks sent→viewed), SPA route `/q/:token` (`pages/PublicQuotePage.tsx`), «ارسال برای مشتری» dropdown in `QuoteViewer`. Link base = `PUBLIC_BASE_URL` else request host. 180 backend tests.
- E done: staff previews (`routes/staff-preview.ts`, `StaffPreviewDialog`, tab «تصاویر» button), `QuoteSettingsSheet` (button on /admin/quotes for admin/manager), `docs/QUOTES.md`. ALL STEPS DONE (v1.4.0): nothing left to resume; cron job should be deleted.
