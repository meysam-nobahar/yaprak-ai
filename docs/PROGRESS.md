# YAPRAK AI Studio: Progress Log

Running log of what was done, in order. Newest entries at the bottom. Each entry says what changed and where, and what is still open.

## Status snapshot (update at the end of each work block)

| Area | State |
|---|---|
| Customer app (5 steps, RTL, mobile-first) | Done (mock services) |
| Admin panel (login, dashboard, CRM, conversations, products, projects, assistant, settings) | Done (mock services) |
| Catalog admin v2 (gallery, textures, collections, tags, import, optional dimensions) | Done |
| Backend API (yaprak-api) + image generation pipeline | Backend DONE and tested (33 tests + live smoke test with mock provider). Frontend wiring: see log |

## Plan for this block (user asleep, autonomous)

1. Catalog admin v2
   - Product form: gallery (cover + order), reference images for AI, free-form tags, dimensions OPTIONAL, quick-create, CSV import, quick-add from photos.
   - Fabric form: texture images (primary texture feeds the AI), collection selector, swatch uses the texture photo.
   - New "Fabric collections" page.
   - Mock `uploadService` behind an interface so the real one is a drop-in.
2. Backend (`yaprak-api/`) with image generation as priority one
   - Contracts (zod / OpenAPI), job model, prompt builder, provider interface (Gemini + mock), storage, queue/worker, uploads, auth, tests.
   - Frontend `httpGenerationService` + real before/after slider, switched on by `VITE_API_URL`.
3. Docs + memory updated after every milestone.

## Log

### 2026-10-02: Admin panel complete
- Built `/admin/*` (see `CLAUDE.md` key files). Verified: login, kanban drag and drop, add customer, conversation send, product form validation. No horizontal overflow at 360 / 900 / 1280 / 1440.
- Open: catalog admin forms need rework (this block).

### 2026-10-02: Catalog admin v2 DONE
- Products: new editor (only name required, auto SKU, gallery + AI reference images, free tags, OPTIONAL dimensions, all-fabrics switch), CSV import with per-row validation + template, quick-add from photos. Verified in browser: name-only create, CSV with bad rows.
- Fabrics: texture photos (primary feeds the AI), collection select, colour from texture (canvas), tagline. New pages /admin/fabrics and /admin/collections, nav updated.
- Shared in-memory catalog (data/catalogDb.ts) so admin edits show in the customer app. Style tags are Persian-aware. Customer UI handles products without size/photos.
- NEXT: backend (yaprak-api), image generation first.

### 2026-10-02: Backend core DONE (yaprak-api)
- Designed first: docs/IMAGE-GENERATION.md (pipeline, job lifecycle, HTTP API, provider interface, versioned prompt v1.0.0, safety).
- Built: Fastify+TS+zod; uploads (magic-byte validation, EXIF strip, downscale), job queue/worker (retry with backoff, timeout, idempotency, daily cap, restart recovery), PromptBuilder + sanitiser, MockProvider (sharp) + GeminiProvider (REST), local/memory storage, JSON-file DB with seed (same ids as frontend), JWT admin auth (scrypt), admin CRUD for products/fabrics/collections + catalog uploads, monitoring endpoint.
- Verified: npm test (33 pass), live run: upload -> POST /api/generations -> poll -> /files result image. Fixed a real bug found by tests (duplicate reference image sent twice).
- Gemini provider was written without live API access: verify model id + response shape when a key is available.
- NEXT: frontend wiring (api client, httpGeneration.service, CompareSlider real before/after, store result), then admin catalog -> API (optional), then final customer UI/UX polish.

## RESUME INSTRUCTIONS (read this first if you are a fresh session)

Project: `C:\Users\hp\Desktop\YAPRAK AI\yaprak-studio` (React 19 + Vite + Tailwind v4 + shadcn, RTL Persian). Read `CLAUDE.md` in the parent folder and the memory folder first. The user (Persian speaker) is asleep and wants autonomous progress. Reply/log in Persian where user-facing; keep this file in English.

Order of work (do not skip ahead):
1. **Catalog admin v2** (DONE, see log; the list below is kept for reference). Done: models (optional `dimensions`, `Fabric.textures`, `FabricCollection.cover`), `src/lib/catalog.ts`, `ProductImage`, `catalogDb` shared store, `upload.service`, `ImageUploader`, `TagInput`, new `ProductSheet`, `ProductImportDialog` (CSV + photos), `utils/csv`, `lib/productImport`. TODO: rewrite `pages/admin/ProductsPage.tsx` (products only; wire ProductSheet new props `collections`, `productCollections`, `existingSkus`; Import button; show `formatSize(p) ?? "-"`), new `pages/admin/FabricsPage.tsx` (collection chips, texture-photo swatches, editor with `ImageUploader` for textures + collection select + "color from texture" via canvas), new `pages/admin/CollectionsPage.tsx`, rewrite `FabricSheet`, add nav items `پارچه‌ها` `/admin/fabrics` and `کلکسیون پارچه` `/admin/collections` in `AdminLayout` + routes in `App.tsx`. Make style tags Persian-aware in `catalog.service` (filter matches key OR Persian label) and update mock product tags to Persian.
2. **Backend `yaprak-api/`** (CORE DONE, see log; remaining item here is the frontend wiring) (sibling of `yaprak-studio`), image generation is priority one: Fastify + TypeScript + zod; contracts, job queue/worker, `PromptBuilder` (versioned, sanitises user notes), providers (`MockProvider` using sharp, `GeminiProvider` via REST `generateContent` with image parts), storage abstraction, uploads, auth, rate limit, vitest tests. Document in `docs/IMAGE-GENERATION.md` (architecture, API, prompts, job lifecycle). Frontend: `httpGenerationService` switched by `VITE_API_URL`, real before/after `CompareSlider`.
3. **After the backend is done:** re-review the customer app UI/UX (screenshots at 375/768/1024/1440, headless Edge with `--force-prefers-reduced-motion`) and redesign anything that can look better.

Rules: after every milestone append to the Log below AND update the memory file `project_yaprak_frontend_state.md`. Run `npx tsc -b --noEmit` and `npm run build` before declaring a step done. No demo/mock wording in the UI. Use shadcn components. Windows + Git Bash: write files with the Write tool, avoid heredocs with backslashes.

## Frontend wiring to API (done)
- Frontend `generationService` talks to yaprak-api (upload -> job -> poll) when `VITE_API_URL` is set (`.env.local`, dev proxy `/api`, `/files`). Result page shows a real before/after CompareSlider.
- Server minimum upload size lowered 200px -> 100px so built-in sample rooms work (tests still 33/33).
- Restart API: `cd yaprak-api; MOCK_DELAY_MS=1200 npx tsx src/index.ts`. Dev server for the frontend must be running separately (`npm run dev`).
- Next: browser E2E recheck, then customer UI/UX redesign pass.

## KIE.AI provider + admin AI settings (done)
- `yaprak-api/src/generation/providers/kie.ts`: uploads images to KIE temp host (base64), createTask (model `google/nano-banana-edit`), polls `jobs/recordInfo`, downloads result. Selected automatically when `KIE_API_KEY` is set (see `.env`, gitignored; `.env.example` documents it). `npm start` loads `.env`.
- Live test passed: real room + sofa + fabric -> 1344x658 image in ~20s.
- Admin: real login against API when `VITE_API_URL` set (JWT in localStorage, 401 -> back to login); `ADMIN_PASSWORD` in `.env` is re-applied on each boot. New admin Settings tab "هوش مصنوعی": provider, model, masked key, prompt version, limits, stats, generation history with images/errors (`GET /api/admin/system`, `/api/admin/generations`).
- TODO next: customer-flow browser E2E on real KIE, UX audit + fixes (list below), customer UI redesign pass.

## MVP hardening pass (done)
UX audit findings and fixes:
1. Route change kept the previous scroll position (new page looked empty) -> `ScrollToTop` in `App.tsx`.
2. Refresh mid-journey lost everything -> `project.store` persisted (`yaprak-project`); uploaded photos (blob URLs) are not persisted, sample rooms are.
3. `/studio` without a room silently generated on a stock photo -> redirect to `/start`; `/result` without a result -> redirect to `/studio`.
4. Admin catalog (products, fabrics, collections, image uploads) now talks to the API when `VITE_API_URL` is set (`services/catalogHttp.ts`); customer catalog reads the same API, so an admin edit reaches customers and the generator. Mock services remain for offline use.
5. Customer upload page tells users their photo goes to the AI service (privacy).
6. Admin settings tab list no longer shows a scrollbar on phones.
Known limits / next:
- CRM, conversations, dashboard, assistant, team still use mock data (no backend yet).
- KIE temp file URLs expire (~3 days); results are downloaded and stored locally, so history is safe.
- No retention job for old uploads in `yaprak-api/data` (add cron before production).
- Run: `cd yaprak-api && npm start` (reads `.env`: KIE_API_KEY, ADMIN_PASSWORD, JWT_SECRET) and `cd yaprak-studio && npm run dev` (`.env.local`: VITE_API_URL=/).
- Customer UI/UX redesign pass: next.

## Status 2026-10-02 (end of session)
- Start page hides mock "continue projects" when the API is on; privacy copy made honest (no profile/delete promise).
- All checks: API tests 33/33, `tsc -b` clean, `vite build` ok, live KIE generation verified end-to-end in the browser (upload -> studio -> real result with CompareSlider).
- Remaining ideas: deeper visual redesign of customer pages (current desktop/mobile already match the mockups), wire CRM/conversations to a real backend, retention job for uploads, production deploy notes.

## Real catalog import (done)
- Source: `Yaprak.pdf` (printed catalog). 16 real sofas extracted: Kia, Liam, Toya, Chilan L, Ronica, Goodman, Horizonte, Connery, Elf, Brasilia, Divani (L-shaped / modular) and Chilan, Elena, Lana, Larisa, Verta (straight / classic).
- Single source of truth: `yaprak-api/src/db/catalog.json` (copied to `yaprak-studio/src/data/catalog.json`; keep both identical). Photos: `yaprak-studio/public/images/catalog/*.jpg` (white-background studio shots, normalized 4:3; gallery images for straight sofas). Dimensions only where the catalog prints them (Goodman, Horizonte, Connery, Divani, Brasilia have none -> left empty on purpose; seats left empty too).
- Demo products (Milano/Loma/Arco/Nova) removed from seed, mock data and the live database (backup: `yaprak-api/data/db.backup-before-real-catalog.json`). Old test generations cleared.
- New product field `aiNotes` (English visual description: shape, arms, cushions, legs, materials) -> sent in the prompt (prompt v1.1.0, "SOFA MODEL DETAILS"). Editable in admin product form.
- Live check: Toya (L-shaped) + olive fabric rendered correctly in the room photo.
- Fabrics are still the earlier sample set (not from the catalog).

## Customer accounts, edit flow, chat + voice (done)
- Customer sign-up and sign-in by phone number with an SMS code (`POST /api/auth/otp/request|verify`, `GET /api/auth/config`, `GET /api/session`, `GET /api/customers/me`, JWT role `customer`, 30 days). Sign-up asks name, mobile and age (age optional/required and minimum age are admin settings). A visitor may build `FREE_GENERATIONS` images per device (default 2, editable in the admin panel; failed builds do not count) before the API answers `SIGNUP_REQUIRED` and the app opens the form; the waiting build resumes after sign-up. Codes are stored only as keyed hashes, with expiry, attempt limit, resend cooldown and a per-number daily cap. Admin: Settings > Sign-in & SMS (rules, code policy, sms.ir key/template/line, test, single/bulk sending, history). Admin routes reject customer tokens. Frontend: `AuthDialog`, `AccountMenu`, `customer.store`, `useFreeQuota`.
- CRM is real (`yaprak-api/src/routes/crm.ts`): customers come from sign-ups (and leads added by hand, which become accounts when the person signs up with the same number); stage, owner, tags, notes and a history of team actions are stored on the customer. The profile shows a timeline (sign-up, previews, stage/owner/tag changes, SMS, notes) and before/after pairs of every preview. Endpoints: `GET/POST /api/admin/crm/customers`, `GET/PATCH /api/admin/crm/customers/:id`, `POST .../notes`, `GET /api/admin/team`, `/notifications` (derived; read state kept in the browser), `/projects` (+ archive), `/dashboard` (all numbers computed from the database). UI: pipeline board and list view, stats strip, 360-degree profile (`components/Admin/crm/`). Conversations are still sample data (chats are not stored yet); the admin assistant already uses the real endpoint.
- SMS layer in `yaprak-api/src/sms/` (`SmsProvider`: sms.ir client and an offline sender that only logs). Accounts made before phone sign-in have no mobile number and cannot sign in again.
- Result page redesigned: only the generated image is shown; "ویرایش پیش‌نمایش" opens `RefineDialog` (dialog on desktop, bottom sheet on phones) to change sofa model, fabric, notes and build a new version on the same room photo (upload id reused). After an edit the page switches to a before/after slider (new vs previous version, or vs original photo) with an on/off switch. Versions strip keeps every version with its own sofa/fabric.
- `GenerationOverlay`: new waiting screen (customer's room scanned, sofa + fabric chip, percent, 4 stages, rotating tips). Shared hook `useGenerate` for studio and result.
- Mobile bottom bar fix: `ActionBar` now leaves an in-flow spacer of its exact height.
- Chat: `POST /api/chat` (SSE streaming) via CleanAPIs (`CHAT_MODEL=gemini-3.7-flash`, fallback `gpt-5.6-luna`); system prompt contains only the real catalog; if the gateway fails before the first word the answer comes from offline rules. Admin assistant uses `POST /api/admin/assistant` (grounded in server stats). Voice: CleanAPIs has no audio models, so dictation (fa-IR) and read-aloud use the browser's speech engines (Chrome/Edge).
- NOTE: the CleanAPIs key currently returns "Billing verification failed" from the gateway (account payment), so chat answers come from the offline fallback until the account is fixed. Nothing else to change on our side.
- Tests: 44 backend tests pass; frontend build clean.

## Image generation outage (diagnosed)
- Cause: KIE free accounts may upload only 30 files per 30 days via their file host (`kieai.redpandaai.co`); testing used it up -> every job failed with INVALID_REQUEST. createTask itself works (credit 40).
- Fixes: upload cache (sha256 -> URL, `data/kie-uploads.json`, 40h), clear QUOTA failure code + admin-only `error.detail`, and `PUBLIC_BASE_URL`: when the API is publicly reachable the provider receives URLs (`/files/...`, `/images/...`) and never uploads. Needs either KIE credit top-up (lifts the free upload limit) or a public API URL.

## Admin-editable models + Gemini-optimised prompt (done)
- CleanAPIs has NO image output (tested: models list is text-only, /images/* is 404, modalities param ignored). It is used for chat and as a vision pre-pass (`generation/analysis.ts`: describes light, free wall, scale; fed into the prompt as {{room_analysis}}).
- Image generation = Gemini via KIE (`google/nano-banana-edit`, cheap Gemini 2.5 Flash Image) or Google Gemini direct (`gemini-2.5-flash-image`, inline images, no upload host needed).
- Prompt v2.0.0 (`generation/prompts.ts`): narrative template written for Gemini image editing; placeholders; admin can edit/validate/preview/reset; custom versions are labelled `custom-<hash>` on each result.
- `SettingsService` (`src/settings`): runtime settings in db (provider, models, keys, chat base url, analysis toggle, prompt), layered over env; providers are rebuilt on change (Dynamic providers), no restart. Admin tab "مدل‌ها و پرامپت": provider/model/key, connection test, model list from the gateway, vision toggle, prompt editor with variable chips and live preview.
- Still blocked locally: KIE free upload quota (see outage notes). Fix = paste a Google AI key in the admin panel and choose Gemini direct, top up KIE, or set PUBLIC_BASE_URL.
- Tests: 55 backend tests pass.

## Conversations, assistant and inbox (v0.5.0)
- Every chat is stored as a ticket (`conversations`, `messages` tables; ticket number, status ai / waiting_human / human / resolved, assignee, unread counters, per-message `seq` used as the polling cursor). Code: `yaprak-api/src/assistant/` (settings, prompt builder, hand-off rules, memory, `ConversationService`), routes in `routes/conversations.ts`, SSE helper `lib/sse.ts`.
- Assistant is fully admin-controlled (Settings > "دستیار پاسخگو"): persona preset or custom persona, reply length, emoji, extra instructions, forbidden list, knowledge text, FAQ, greeting, quick replies, canned replies, working hours (Tehran time), memory options, test bench and a "view the final prompt" button. Fixed safety rules are appended by the server and cannot be edited.
- Hand-off to a person: admin keywords, the model marker `[[HANDOFF]]` (stripped from the stream), the customer's own button, or the team taking over. While a person is in the thread the assistant is paused (setting). Message depends on working hours.
- Memory: summary + facts per customer (or per anonymous conversation), refreshed every 4 customer messages by a JSON-only summarizer prompt; editable by the team in the context panel.
- Inbox UI (`components/Admin/inbox/`, `pages/admin/ConversationsPage.tsx`): list with status filters and search, thread with AI / team / customer / note bubbles, canned replies, AI draft, internal notes, assignment, context + memory panel. Customer chat polls for team replies (5 s) and shows a banner and a "talk to a person" button.
- Rate limit now answers 429 `RATE_LIMITED`. Tests: 134 backend tests pass.

## Customer journey UX (v0.6.0)
- Short start: photo -> two taps (room type, style chosen by looking at real catalog photos) -> three personal suggestions -> "see it in my room" builds the first preview straight away (`/studio` with `state.autoBuild`). Windows count was dropped; elevator/delivery questions moved out of the questionnaire.
- Photo check in the browser (`lib/roomPhoto.ts`): brightness guess pre-fills the light level, hints for dark / bright / low-resolution / portrait photos. Nothing is uploaded for this.
- Suggestion engine (`lib/recommend.ts`): every point comes from an answer, so each pick has "why this sofa" reasons and each fabric one reason (pets, kids, light, colours liked/disliked). The extra questions live in `ProfileRefine` (household, use, colours, room size, budget, new or replacing) and re-rank the list live; progress shown as "N of 6".
- Result page: "other sofas that suit you" (one tap builds a new version), share to a partner (Web Share with the image, WhatsApp link as fallback), consult button now opens `OrderDetailsDialog` (branch or delivery, lift, urgency, budget) and the answers reach the team as a private note on the ticket (`POST /api/chat/human` accepts `brief`).
- Compare two sofas side by side on the suggestions page.
- Roadmap: accessories and decor module added to ROADMAP.md (planned).
- Tests: 135 backend tests pass.

## RTL controls and app-like polish (v0.6.1)
- Root cause of left-aligned choice controls: Radix primitives default to `dir="ltr"` unless wrapped in a direction provider. `main.tsx` now wraps the app in `Direction.Provider dir="rtl"`, which fixes chips, segmented controls, tabs, selects and sliders everywhere (customer and admin).
- Customer shell: slowly drifting soft background (`.ambient`, CSS transforms only, off under reduced motion), frosted sticky header, glass bottom action bar with safe-area padding, `viewport-fit=cover`, no tap flash / double-tap delay / page rubber-banding.
- Interaction: buttons press in and primary buttons lift, selected chips are clearly green, tappable cards lift on hover and press in on touch (`.lift`), a light sheen on the best-choice badge and on each new result, floating upload icon with a pulsing ring and a scan beam over a just-chosen photo, balanced headings.

## Small-phone fixes (v0.6.2)
- Fabric picker redesigned: fixed-size named tiles (4.5-5.25rem) that wrap, filters above, compact selected-fabric card; sofa picker is a 2/3-column grid; studio panel content capped at 42rem so tablets do not stretch it. Photo area is shorter on small phones so the sheet has room.
- Cards were clipped on narrow phones because the page grid had an implicit auto column that grew to the widest child; all customer page grids now use `grid-cols-1`, and the main area clips horizontal overflow.
- `ActionBar` now publishes its height as `--action-bar-h`; the shell turns it into bottom padding, so the end of the page is never hidden behind the sticky bar (the old in-flow spacer sat in the middle of the page when the bar lived inside a side column). The bar is nearly opaque with a soft fade above it.

## Customer app structure pass (v0.7.0)
- Audit (desktop and phone) found: no account/profile page, chat only on the result page, 3-screen-tall studio panel with the fabric picker 2000px down, fabric picker 2000px down the page on phones, blank flash between pages, near-identical style photos, empty side margins.
- `/account` (`AccountPage`): profile (edit name/age via `PATCH /api/customers/me`), free-preview quota for guests, previews built on this device (`GET /api/generations`), project in progress, conversation status with continue / ask-for-a-person. `/profile` redirects to `/taste` (the taste questionnaire).
- Global chat: `ChatDock` + `chatDock.store` on every customer page: floating button on tablet/desktop with unread badge, tab on the phone bottom bar; the result page no longer owns the chat, "ask the assistant" chips open the dock with a prepared question.
- Studio on desktop is one screen: room photo beside a tabbed panel (sofa / fabric / notes) that scrolls by itself, with the build button pinned under it. Phones keep the sheet.
- Phone bottom bar (`MobileNav`: start, projects, chat, account); `--bottom-nav-h` and `--action-bar-h` keep every fixed bar and the end of the page clear of each other.
- Header: free-preview pill and account menu (account, projects, chats, sign out). Page-load skeleton (`PageFallback`).
- Suggestions: fabric choice inside each sofa card, phone shows two reasons, the side palette is desktop-only, sofa photos on a warm backdrop. Start page: sample rooms beside the upload box, "how it works" card. Style cards use a hand-picked catalog sofa each.
- Result page: actions as icon tiles under the picture (phone) or in a side panel (desktop).
- Tests: 136 backend tests pass.

## Room measurement and removal (v0.7.1, prompt v2.1.0)
- The vision pre-pass (`generation/analysis.ts`) now returns JSON, not prose: existing sofas/armchairs with position and width, the best wall/spot with an estimated width in cm and what it was measured against (door 205 cm, ceiling 260 cm...), camera. `describeScene()` computes the SCALE PLAN in code: real sofa width / measured wall width = share of the wall, height as a share of a 205 cm door; a sofa wider than the wall is told to run into the corner, never to shrink. The text is injected through `{{room_analysis}}`.
- Prompt template: rule 2 now removes every sofa/loveseat in the photo (and an armchair in the way) and rebuilds floor, rug and shadows before placing the new one; rule 5 says "true real-world size, do not enlarge or shrink". Works even when the pre-pass is off.
- Admin product form asks for real measurements in the AI notes (seat height, arm height, chaise length).
- Tests: `test/analysis.test.ts`; 140 backend tests pass.
- Next quality tier (needs a GPU service or a hosted API): Grounding DINO + SAM mask of the old sofa, LaMa clean-plate, then insert; Depth Anything V2 metric (indoor) for real wall width instead of the LLM's estimate.

## Bale bot, first milestone (v0.8.0)
- Bale's bot API was read from docs.bale.ai before coding: `https://tapi.bale.ai/bot<token>/METHOD`, JSON or multipart, setWebhook (HTTPS, ports 443/88, no secret header), sendMessage/sendPhoto/sendDocument, inline keyboards, `ble.ir/<bot>?start=<param>` deep link, updates kept 24 h. Standard bots have engagement-based limits with no published numbers (`retry_after` on 429); the paid Business API is for bulk. Broadcast milestone must respect that.
- `yaprak-api/src/messaging/`: `ChannelAdapter` interface + `BaleAdapter` (normalised `ChannelError` codes, dry-run outbox), `MessagingService` (config, encrypted token, link tokens stored as hashes and valid 15 minutes, `/start <token>` binding, `/stop` (newsletter off), `/leave` (no more messages), inline menu, results delivery), AES-256-GCM token encryption (`secret.ts`).
- Tables: `channels`, `identities` (consent time and wording stored), `linkTokens`. Routes: webhook `POST /api/bot/bale/:secret` (constant-time compare, 404 otherwise), customer `GET /api/messaging/status`, `POST /api/messaging/link`, `PATCH|DELETE /api/messaging/identities/:id`, admin `GET /api/admin/messaging`, `PUT .../bale`, `POST .../connect|disconnect|test`.
- When a preview finishes, whoever linked the bot from that browser or account gets it as a photo and as a full-quality document (`JobService.onSucceeded`). Linking a moment after the build still sends the recent result.
- UI: waiting-screen card (QR on desktop, button on phones, live "connected" state, explicit newsletter switch, off by default), account page card (connect, newsletter, disconnect), Admin > Settings > Bots (token, connect, texts, switches, stats, test message).
- Tests: `test/messaging.test.ts` (adapter URLs and errors, encryption, full webhook flow in dry-run); 147 backend tests pass.
- Not built yet: posts/broadcasts, scheduling, bot-to-inbox hand-off, Rubika, Telegram (see ROADMAP.md).

## Product categories with layered AI guidance (v0.9.0, prompt v2.2.0)
- **Tree of shop categories** (`catalog/categories.ts`, table `categories`): «مبلمان» with eight built-in children (ست مبلمان، تک نفره، دو نفره، سه نفره، مبل ال، مبل تختخواب‌شو، مبلمان کودک، پاف). Seeded once; existing products get a first-guess category (`guessCategoryId`); after that the team owns the tree. Products have `categoryId`.
- **Layered prompt, not one prompt per category.** Each category carries: `kind` (English noun used in the sentence), `brief`, `placement`, `scale`, `avoid[]`, `typicalSize` (used when a product has no dimensions) and `existing` (what to do with furniture already in the photo: `sofas` remove all sofas / `same-type` remove only the same kind / `none` keep everything / `inherit`). `resolveGuidance` stacks a category on its parents: brief and avoid lists add up (general first), the rest comes from the nearest category that sets it. Texts may use `{{product_name}} {{width}} {{depth}} {{height}}`.
- **How it reaches the prompt:** new template placeholders `{{category}}`, `{{category_block}}` and `{{existing_rule}}`; rule 2 of the default template is now category-driven (a pouf no longer removes the customer's sofa). A custom template without `{{category_block}}` still gets the block appended. The guidance is frozen into the job snapshot (`snapshot.guidance`, result `guidanceHash`), so editing a category never changes an old result. The vision pre-pass wording follows the same policy.
- **API:** public `GET /api/catalog/categories` (active, product counts, picture falls back to the first product's photo, no AI texts); admin `GET/POST/PUT/DELETE /api/admin/categories`, `POST .../reorder`; validation of parents, loops, depth ≤ 3, duplicates, and a category in use cannot be deleted; `/api/admin/prompt/preview` accepts `categoryId`.
- **Admin:** Products → «دسته‌بندی‌ها» (tree, order, hidden/active, product counts, policy at a glance, add sub-category) and a sheet to edit everything including «پرامپت نهایی» (the server's real prompt for a product of that category). Product form has a category picker.
- **Customer:** the first question is now «چه مبلی می‌خواهید؟» with picture cards for categories that hold products (skippable); recommendations show only that kind (with chips to switch, and a notice when none is on sale); the studio sofa list has the same chips. Room type moved to a small control beside the photo.
- Tests: `test/categories.test.ts` (13); 160 backend tests pass.

## Staff accounts and roles (v1.0.0)
- **Roles:** admin (مدیر کل), manager (سرپرست فروش), support (کارمند فروش). One permission table on the server (`routes/permissions.ts`), enforced by `routes/auth-guard.ts` on every admin request; the user is loaded from the DB per request, so deactivating someone or changing a role takes effect at once. The panel hides what a role cannot open (`lib/adminAccess.ts`) and refreshes the role from `/api/admin/me` on load.
- **Team:** Settings → «تیم» (admin only): add a member (one-time temporary password), change role, deactivate, reset password. Last admin and self-deactivation are protected.
- **My account:** `/admin/account` — real name, email and password change (the old fake profile form is gone). The owner account is created from `ADMIN_EMAIL`/`ADMIN_PASSWORD`; after the password is changed in the panel the env value no longer overrides it unless `RESET_ADMIN_PASSWORD=true`.
- **registeredBy:** customers added by hand store who registered them and show «ثبت‌شده توسط …».
- Tests: `test/team.test.ts`; 165 backend tests pass.

## Quotes backend (v1.1.0)
- Module `yaprak-api/src/quotes/` (Jalali dates, pricing, types, service) + `routes/quotes.ts`. Money is integer rial; totals are always computed by the server (line = qty × unit price + fabric; subtotal − discount = taxable; optional VAT on the taxable amount).
- Number `PF-<jalali year>-<4 digits>`; statuses draft → sent → viewed → accepted/rejected, «expired» is computed from the validity date; only drafts are edited or deleted, a sent quote is reopened to draft first (an expired one gets a fresh window).
- Sending moves the customer to «پیشنهاد قیمت», acceptance to «خرید»; every step is written to the customer's history.
- Settings (`/api/admin/quotes/settings`): A5 template JSON (versioned) and defaults for validity, VAT and terms.
- Tests: `test/quotes.test.ts`; 176 backend tests pass.

## Quotes admin UI (v1.2.0)
- Customer file → tab «پیش‌فاکتور»: list, new quote, open. Editor (side sheet): lines from the catalog or typed by hand, quantity, unit price in toman, optional fabric per line (price per metre × metres, or a flat price), discount switch (percent or amount), VAT switch, validity days, Jalali delivery date with quick buttons + note, notes and terms, live totals.
- Viewer: the real A5 sheet plus actions by state (edit, mark sent, accepted / rejected, back to draft or renew, copy, delete drafts, print).
- `/admin/quotes`: every quote with status filters and search. Customer history shows quote events.
- Printing uses a print-only copy of the sheet and the page size A5 (portrait or landscape from the template).

## Sending quotes and the customer's page (v1.3.0)
- «ارسال برای مشتری» in the quote viewer: SMS (sms.ir, logged in the SMS history), Bale (only if the customer linked the bot), WhatsApp (opens `wa.me` with the text), Rubika (copies the text), copy link. Sharing a draft marks it «ارسال‌شده» and moves the customer to «پیشنهاد قیمت».
- Public page `/q/:token`: the same A5 sheet, print / save as PDF from the browser, shows an expiry notice; drafts are hidden; the first open turns the status to «دیده‌شده» and is written to the customer's history. The token is long and random; the public JSON has no internal ids or staff account.
- Link base: `PUBLIC_BASE_URL` if set, otherwise the address the team member is using.

## Staff previews, sheet settings and docs (v1.4.0)
- A team member can build the sofa-in-room preview for a customer standing in the shop (no account needed): customer file → «تصاویر» → «ساخت پیش‌نمایش برای این مشتری». Photos and jobs are stored under the customer and appear in their file.
- `/admin/quotes` → «تنظیمات برگه» (admin and sales lead): brand, seller details, A5 orientation, what the sheet shows, signature labels, footer, default validity, VAT and terms, with a live sample of the sheet.
- Guide for the team and developers: `docs/QUOTES.md`. 182 backend tests pass.

## OpenRouter as the only AI connection (v1.5.0)
- New module `yaprak-api/src/openrouter/` (client, errors, curated catalog, image provider, chat); see `docs/OPENROUTER.md`. Images use OpenRouter's dedicated Image API with `input_references`, an aspect ratio matched to the customer's photo, resolution and quality — each only if the model supports it (capabilities read from `/images/models`). The number of reference photos follows the model's limit, so the prompt never promises a dropped photo.
- Chat and room analysis use the same key (chat fallback through OpenRouter's `models` list). KIE, direct Gemini and CleanAPIs are removed from code, settings, docs and env; an older database keeps only the OpenRouter key.
- Admin: Settings → «مدل‌ها و پرامپت» has one OpenRouter card (key, test), curated image-model cards with tier, note and reference limit, optional fallback, quality/size, chat and analysis models. Only the curated models can be chosen.
- `npm run openrouter:check` verifies the key and models (optionally one real picture). Empty `KEY=` lines in `.env` no longer break startup. 198 backend tests.

## Fixes after live use (v1.5.1, v1.5.2)
- `crypto.randomUUID` does not exist on plain-http pages: one helper (`lib/uuid.ts`) with a safe fallback is used everywhere.
- Admin command palette crashed on open (`<Command>` root missing in `ui/command.tsx`); fixed. The audit report was checked against the code, see `docs/AUDIT_PLAN.md`.

## Audit wave 1: stabilise (v1.6.0)
- Error boundaries around the admin shell and the palette; `usePageEnter` failsafes for missing selectors.
- **Answer-time (SLA):** a conversation waiting for a person has a waiting time counted only in working hours (Tehran, fixed UTC+3:30); target 30 minutes, critical after 2 hours (both editable in Settings → «پاسخ‌گویی»); filter «در خطر», countdown badge, notification to managers when critical.
- **Owner for everyone:** a handed-off conversation and a new customer go to the least-busy active team member at once (`ops/assignment.ts`); the registrar owns what they register; «بدون مسئول» queue and a one-click «تقسیم مشتریان بدون مسئول».
- **Operations inbox** (dashboard): built only from real records: late chats, hot leads, unowned customers, failed previews, quotes about to expire, incomplete catalog.
- **Catalog quality gate:** a fabric without a texture photo or a product without photos cannot be published and is hidden from customers (`ops/health.ts`); page «سلامت کاتالوگ» lists what to complete with a link to each item.
- Result page opens correctly from a direct link; chat has one «گفتگو با کارشناس» action; Bale newsletter consent is opt-in only with time and source recorded; filters only where they make sense; smoke tests (vitest + jsdom) for the shell, palette and boundary.

## Audit wave 2: conversion and trust (v1.7.0)
- Sign-up needs an explicit consent to the terms and privacy statement (`/terms`, `/privacy`, texts editable in Settings → «قوانین», versioned by hash, drafts supplied for legal review), a reason is shown for asking age, the button stays off until the form is valid.
- **Data retention:** photos and previews of visitors who never signed up are erased after N days (default 30, setting); a customer can delete their account and everything tied to it (photos, previews, chats, bot link; quotes are anonymised).
- «Why this sofa» shows only signals that were really collected (`lib/recommend.ts` `usedSignals`); one-line quota note before a preview uses a free one.
- Quote workspace: the editor sheet is wide (a real sheet-width bug in `ui/sheet.tsx`), live A5 sheet beside the form, sticky save bar and an unsaved-change guard in product, fabric and quote forms.

## Audit wave 3: commercial (v1.8.0)
- **Commercial data (staff only):** price per metre, stock and lead time on fabrics; price-from, stock, lead time and delivery note on products (`CommercialSchema`). Customers never receive them (`open()` strips `commercial`); the quote editor autofills prices from them. Prices stay out of the public catalogue by decision.
- **AI operations:** each picture stores the model, duration and OpenRouter's cost in USD. `GET /api/admin/ops/ai-stats` gives totals, success rate, p50/p95 seconds, cost per model and per day, failure reasons. UI: Settings → «هوش مصنوعی» card with a 7/30/90 day switch, cost per job in the history and a «ساخت دوباره با همین ورودی» button (`POST /api/admin/generations/:id/rerun`).
- **Prompt history:** every saved prompt is kept (last 60) with who and when; compare any version with the live one line by line and restore it (Settings → «مدل‌ها و پرامپت»).
- **Audit log + permission table:** every change a signed-in team member makes and every panel sign-in (also failed ones) is written down: who, what in plain Persian, when, status, and the names of the fields sent, never their values (`/api/admin/audit`, newest 5000 kept). Settings → «دسترسی و گزارش» shows the role table, which is computed from the same function the server enforces, plus the searchable log.
- **Two-step sign-in (SMS) for the team:** each person turns it on in «حساب من» after proving the phone with a code. After the password the server returns a 5-minute challenge that opens nothing; `POST /api/auth/login/verify` swaps it plus the code for the real token. Turning it off needs the password. Trying again within the resend wait reuses the code already sent.
- **Guest to account:** previews a visitor made before signing up are linked to the new account after the first OTP.
- **Consultation booking:** customers book from the result page («رزرو وقت»): days and times come from the team's working hours, slot length, days ahead, parallel consultations and lead time (Settings → «رزرو و پرداخت»). The customer is texted on request, the team confirms, moves, hands over or cancels at `/admin/bookings`, the customer is texted again; open requests appear in the operations inbox; a customer who deletes their account loses their bookings. Max two active bookings per person.
- **Payments on quotes:** optional deposit percent per quote; the team records cash, card reader, transfer or cheque (`POST /api/admin/quotes/:id/payments`), can void a payment with a reason (it stays in the list); the first payment counts as acceptance, a quote with payments cannot go back to draft or be rejected. The customer's page shows paid / remaining and, when the Zarinpal merchant id is set (Settings → «رزرو و پرداخت»), pays the deposit or the rest online: the callback is verified with the bank before anything is marked paid, a wrong or repeated callback changes nothing. **The Zarinpal call was written from its documentation and tested against a fake server only; make the first payment in sandbox mode yourself.**
- **Dashboard:** 7 / 30 / 90 day range with change against the previous period (new customers, previews, consultations, accepted sales, plus today's hot leads and chats waiting); a cohort funnel (joined → previewed → talked to the team or booked → quote sent → accepted or paid) by the furthest step reached; each step opens exactly those customers.
- Tests: backend `security`, `bookings`, `payments`, `dashboard` (+ ops, privacy); frontend flow tests for booking and two-step sign-in.

## WhatsApp sending (v1.9.0)
- **Design:** the API never talks to WhatsApp. A click in the panel writes a row to the outbox (`waOutbox`, `routes/whatsapp.ts`, `whatsapp/service.ts`); a separate service, `yaprak-wa/` (open-wa in Docker, runs outside Iran, own phone number), takes rows one at a time through three key-protected routes (`/api/wa-gateway/heartbeat|claim|:id/result`). Nothing else in the project changed: `messaging/` (Bale) is untouched; WhatsApp is its own small module.
- **The server sets the pace:** a claim returns nothing until the minimum gap (default 10 s) has passed and the hourly cap (default 30) is not reached; max 20 messages per customer per day; an identical message within a minute is refused; a temporary failure retries up to 3 times with back-off, «not on WhatsApp» is permanent; a message taken and never answered returns to the queue after 3 minutes; old messages are dropped after 90 days; deleting a customer deletes their messages.
- **Gateway key:** only its hash is stored; shown once; a new key retires the old one. Only the owner sees the QR (the panel shows it so the number can be linked from the browser).
- **Where the team uses it:** customer file → «واتس‌اپ» (text with templates + last messages), a finished preview → «ارسال این تصویر با واتس‌اپ» (the picture itself with a caption), quote → «ارسال برای مشتری» → «واتس‌اپ (ارسال خودکار)» (link, marks the quote sent). Buttons show only when sending is switched on. Settings → «واتس‌اپ»: status, QR, limits, key, queue with retry/cancel. Sent messages appear in the customer's history and in the audit log.
- **Verified:** 14 backend tests including the real gateway loop against the real API with a fake WhatsApp (text, picture with its file, permanent and temporary failures, QR, wrong key). **Not verified live:** `yaprak-wa/src/client.ts` is built on open-wa's documented API (method names checked against its type definitions) but has not run against a real number; the first QR scan and first message are the live check. See `yaprak-wa/README.md`.

## New fabric catalog (v1.11.0)
- All old fabrics and collections were removed and replaced by 67 fabrics in 10 collections (اوتاوا، مدلین، اطلس، استیون، زلدا، تریشا، ساکورا، فرانسیس، دنیس، کالیته ساده آبشاری), built from the supplier folders by `yaprak-api/scripts/import-fabrics.mjs <folder>`.
- Naming: the folder is the fabric **code** (8541); the file name gives the collection name and the shade, so `8541_مدلین_806_1.jpg` is **«مدلین ۸۰۶»** (id `fab-8541`). The two «کالیته ساده آبشاری» folders use the design name as the shade (ونکوور، آدولف).
- Photos: only the first .jpg of each folder (the flat, front-on cloth) is kept, resized to 1024 px, in `yaprak-studio/public/images/fabrics/<code>/1.jpg` (67 files, 17 MB). It shows weave, pattern and scale, which is what the image model copies; the draped/twisted shots and the .png product renders add nothing for that and are not in the repo. Colour (`hex`) and the lightness/warmth scores are read from the photo; durability is a neutral default and no anti-stain / pet flags are set, because the supplier data does not say. The customer picker therefore hides the filters nobody has and no longer shows a made-up «مقاومت».
- One-time migration: on the first boot after deploy, `seedFabricCatalogOnce` (`db/seed.ts`) wipes every fabric and collection in the database (also those the team added) and loads the new ones, then records `fabricCatalog: laramob-1` in the settings row so later restarts never touch the team's changes. **Back up `/data` before deploying.** Products keep only fabric ids that still exist. To re-import another folder: run the script, bump `FABRIC_CATALOG_VERSION`.

## Catalog browser: all sofas and all fabrics (v1.12.0)
- Step 3 still suggests three sofas, but now offers «همهٔ مبل‌ها» and «همهٔ پارچه‌ها» cards and a «+N» chip on every suggestion; the studio's sofa and fabric tabs show the current choice, our suggestions, the collections and one button for everything.
- **One sheet for all of it** (`components/Catalog/`): a bottom drawer on phones (vaul: follows the finger, can be caught mid-way, drag down to close) and a wide side panel on large screens; the page behind keeps its place. The address carries it (`?browse=fabrics`), so the phone's back button closes it. Segmented «مبل‌ها / پارچه‌ها», sticky search, and a bar at the bottom that always names the chosen sofa and cloth next to the action («ببین در اتاق من» / «ساخت پیش‌نمایش»).
- **Sofas (16):** search, kind chips (from the shop categories), «پیشنهاد ما» first with its reasons, then the rest in match order.
- **Fabrics (67):** collection rail with a round texture photo and the count, colour groups (7 broad ones, only those that hold something), search by name, code or collection in any digit style, «پیشنهاد ما» then one block per collection (or a flat list while searching), counts that follow the other filters, empty state with «پاک کردن فیلترها».
- **Large view** of one item grows out of the tile and shrinks back into it (CSS, reversible mid-way, fade only with reduced motion): fabric = flat photo you can enlarge and move, «روی مبل» render, collection, colour group, look-alikes; sofa = big picture, size, reasons, «انتخاب و دیدن پارچه‌ها».
- Data: 320 px `thumb.jpg` per fabric for the grid (fabricSwatchStyle uses it too), the cloth-on-a-pouf photo as `gallery[0]` (`render.webp`, shown only in the large view and never sent to the image model), public collections in the offline demo too. Materials: frosted header and bottom bar (`.glass`), solid when the system asks for less transparency.
- The post-result «ویرایش» dialog still uses the older pickers.
- Tests: `catalogFilter` (colour groups, Persian search, grouping, look-alikes, thumbs) and `catalogBrowser` (search, collections, large view, choosing, bottom bar); 23 frontend tests.

## 2026-10-22: /start becomes a landing page (v1.13.0)

- `/start` redesigned as a premium landing page: full-bleed hero, upload drop zone, ready-made rooms, three steps, "one room, two fabrics", a rail of real fabrics, count-up stats, both showrooms (Delavaran and Pasdaran, with call and route buttons), closing call to action, footer. Guest and signed-in (greeting line) share one page.
- New components in `yaprak-studio/src/components/Start/`; branch and brand data in `src/lib/brand.ts`; `CustomerShell` got a `landing` variant (no step bar).
- Motion: scroll reveal (IntersectionObserver), count-up, slow hero drift, hover zoom; all off under `prefers-reduced-motion`.
- Demo photos are free-licence stock (Pexels / Unsplash, no attribution needed) in `public/images/start/`: hero (Unsplash `Hnec2oEbbxk`), rooms (Pexels 5982764, 7534561, 6970047), ideas (Pexels 6510974, Unsplash 2cfj0Y5ch00, 6ybDmGNE2Yg). Replace with real showroom photos when available.
- Open: confirm Instagram handle (`yaprak_accessory`), map links, branch hours.

## 2026-10-22: Start page, cinematic redesign (v1.14.0)

- `/start` rebuilt edge to edge around the five room photographs the owner supplied (`public/images/start/scene-*.webp`): a full-screen hero that cross-fades four rooms with a slow camera push and a progress bar per scene, the headline rising word by word, the hero sinking back on scroll.
- New scroll-linked sections (GSAP ScrollTrigger, `src/lib/scroll.ts`): a sentence that lights up word by word next to a photograph opening from a narrow frame (`Statement`), a sticky "three steps" story whose photograph changes with the step being read (`StoryScroll`), a pinned sideways gallery of moods on large screens (`HorizontalGallery`), two drifting rows of real fabrics (`FabricShowcase`), a parallax closing call to action (`FinalCta`).
- `CustomerShell` landing variant is now full width with a sticky glass header; a floating "continue" pill on desktop once a room is chosen.
- All motion is off under `prefers-reduced-motion` (still photo, no autoplay, swipeable rows).
- Removed the stock hero and mood photos from v1.13.0; the three sample-room photos stay.

## 2026-10-22: Abar typeface, branch Instagram, hero fit (v1.15.0)

- Typeface switched from Lahzeh to **Abar** (Reza Bakhtiarifard, fontiran.com), using the variable web font (`public/fonts/abar/Abar-VF.woff2`, 150 KB, preloaded): one file carries every weight (100-950) and the contrast axis `CNTR` (0 low, 50 mid, 100 high).
  - Body and UI: low contrast, weight 450 so small text never looks thin.
  - Headings (`h1`-`h4`, and `type-mid` for large display text that is not a heading): mid contrast, bold 700. `--text-h1` weight 800 → 700, `font-extrabold` headings → `font-bold`.
  - The licensed package (`abar pro v2/`) is git-ignored; only the web file is in the app. A web licence from fontiran.com is needed for the live site.
  - Lahzeh files removed from `public/fonts/`.
- Branch Instagram accounts: Delavaran `@yaprak_accessory`, Pasdaran (Hayat Sabz) `@fidatigroup`, shown on each branch card and in the footer.
- Hero no longer slides under the header on short desktop screens: it grows with its content, and the headline scales with screen height.

## 2026-10-22: Logo green, silk buttons, upholstery patterns, new "three steps" (v1.16.0)

- Brand colour is now the green of the Yaprak logo (`#A2AA83`, sampled from `logo.png`): deep tone `#6B7650` for buttons and text on white (AA with white text), hover `#5E6845`, logo tone and `leaf-soft` for washes; gradients `bg-brand-gradient` / `text-brand-gradient`; champagne `#C9A974` for seams and ornaments. Canvas a little whiter (`#FBFAF7`). The printed quote sheet keeps its own colours.
- Abar is used in its low-contrast cut everywhere (headings too), body weight 450.
- Important buttons get `btn-silk`: the gradient drifts slowly like light on fabric, a fine champagne highlight circles the edge (`@property --silk-angle`), and a soft wide sheen passes about every 9 s. `shine` is the same slow sheen for surfaces. All still under reduced motion.
- Upholstery patterns: `bg-tufting` (chesterfield diamonds and buttons), `bg-weave` (herringbone cloth), `stitch` (dashed seam); section kickers (`Eyebrow`) carry a small line-drawn piece of furniture.
- "Three steps" rebuilt: arched photo alcove in a champagne frame, a stitched seam that fills step by step, outlined numerals, gradient keywords, detail chips.
- Hero headline: looser leading and a mask that only cuts below the words, so dots and marks are no longer clipped; no negative tracking on Persian headings.

## 2026-10-22: Calmer buttons, smaller headings, sticky steps fixed (v1.17.0)

- "Three steps": the arched photo did not follow the scroll on desktop because the section had `overflow: hidden` (which stops `position: sticky`); now `overflow: clip`. The step being read is picked from the middle of the screen once per frame, so a fast scroll can no longer skip a step.
- Primary buttons (`btn-luxe`, also the shadcn default variant): a deep three-stop logo-green gradient, a fine light rim, a soft top highlight and a quiet coloured shadow; a shade lighter on hover. The running wave/silk effects are gone.
- Brand gradients made deeper (no washed-out light end).
- Headings on the start page one step smaller; body text weight 480, captions 520.
- Tufting and weave patterns at about half their previous strength.
- v1.17.1: hero room caption moved beside its progress bars (the chat button covered it); from 768 px the floating "continue" pill replaces the full-width bar; outlined step numerals removed; tufting pattern fainter again; the three step photos load eagerly so the first change never shows a blank.

## 2026-10-22: Customer journey redesign and richer sign-up (v1.18.0)

- **Shell** (`CustomerShell`): full width with a sticky glass header; new `JourneyStepper` (a stitched seam with a knot per step and every label visible); chat moved into the header (the floating chat button is gone); inside the four steps the phone bottom menu is hidden so only the step's own button remains; `ActionBar` is a floating glass pill on tablets and small laptops; page titles (`PageHeading`) use the start-page kicker, smaller titles and one short line; product photos stand on a neutral `bg-stage`; footer on account and legal pages.
- **Taste** (`/taste`): the room size is the one required question, with `RoomSizer` (large steppers, small/medium/large presets, a live floor plan and the sofa length that fits). Style, sofa kind, room and light are folded into an optional "سلیقه و جزئیات" panel; styles are shown as whole rooms.
- **Recommendations**: showroom cards (large photo on a stage, rank number, champagne "best for you", reasons as chips, swatches, compare toggle) with a room-fit hint from `lib/roomFit.ts`; a floating compare tray; the personalise card became a small chip.
- **Studio**: two columns from 1024 px (`useIsDesktop` now switches at 1024); calmer generation screen.
- **Result**: curtain reveal, film-strip versions, a `VisitCard` with both showrooms (call, route, book a visit). The edit dialog uses the new catalog panels and can open the whole catalog; the old `SofaPicker` / `FabricPicker` were removed.
- **Sign-up**: name, mobile, province + city (city required; list of 31 provinces in `data/iranCities.ts`, any city can be typed), optional street address and optional Jalali birth date (day / Iranian month / year pickers, `ProfileFields.tsx`); the code is entered in one box per digit; two-column dialog with a room photo on wide screens. The API stores `province`, `city`, `address`, `birthDate` on the customer, works out the age from the birth date, requires the city (`CITY_REQUIRED`), and `auth.ageRequired` now defaults to off. The account page edits them and the CRM panel shows them.
- Tests: API 263, studio 31.

## 2026-10-25: Bug and quality pass before the room studio (v1.19.0)

Found with an automated end-to-end run (Playwright + axe, iPhone 13 and 1440 px desktop, every customer and admin page, plus admin actions) and the linter. Fixed:
- **Steps in order** (`JourneyGuard`): `/taste` needs a room photo; `/recommendations` and `/studio` need the photo and the room size; `/result` needs a preview. Otherwise the customer is sent to the first unfinished step with a short message (before, `/recommendations` opened empty and `/studio` bounced silently).
- The taste page button no longer claims to be disabled while it works (it shows the inline error instead).
- **Contrast**: the muted text colour went from `#80857D` (3.6:1) to `#6B6F67` (about 4.9:1, WCAG AA) everywhere.
- **Tap targets** of 44 px: hero scene bars, size presets, footer and privacy links, header buttons, account pill, swatches on sofa cards (wider hit area, same look), compare toggle, before/after switch, showroom call/route buttons, "try it" on the result page.
- Keyboard access to scrolling rows (mood gallery, CRM board); fabric rows pause while focused.
- Room size fields stack on phones so the numbers are readable.
- Result page: no layout jump (CLS 0.46 → 0): the picture frame uses the saved image size, the caption line and the "other sofas" block keep their space while loading; the version strip and counter only show with two or more versions; the build time is no longer shown to customers.
- **Speed**: hero photos have 828 px versions for phones (about 35 KB instead of 120 KB), only the visible and the next photo load, the first one is preloaded. Mobile LCP 3.6 s → 1.3 s.
- Code: the catalog sheet selection on the recommendations page is derived instead of being set by an effect that ran on every render; the zoomed fabric photo follows the finger 1:1 (a ref was read during render); a new quote's dates no longer change on every keystroke.
- Spelling: «نسخهٔ» everywhere on customer pages.

Checked and clean: no console errors, no failed requests, no horizontal overflow on 40 page visits; admin actions (add lead, note, owner, quote draft, product save, new product/fabric forms, settings tabs, search) work; server log has no errors. Tests: API 263, studio 31.
Left as is on purpose: the faded words of the start-page sentence before they light up on scroll (axe flags them).


## 2026-10-25: Catalog photography on the site (v1.20.0)

- Photographs taken from the Tolica product catalog PDF (139 pages). The embedded JPEGs were extracted directly, and the CMYK images, which are stored inverted, were converted to sRGB. 21 shots were chosen, cropped by hand and saved as WebP in `public/images/start/` (1.4 MB in total).
- Where each image is used:

  | Image files | Where |
  |---|---|
  | `hero-1..4` (+ `-sm`, a taller crop for phones served through `<picture>`) | Hero |
  | `statement` | `Statement` |
  | `story-photo` / `story-taste` / `story-room` | The three steps |
  | `mood-*` (6) | Inspiration gallery |
  | `cta` | Final call to action |
  | `auth-aside` | Sign-up dialog |
  | `admin-login` | Admin sign-in |

  The style cards on the profile page reuse these same images.
- Copy rewritten to fit the new photographs:
  - hero subline and scene captions
  - the `Statement` sentence
  - the three step texts
  - gallery titles
  - the fabric line
  - the showroom line
- The owner's room photos (`scene-*.webp`) were removed. The three sample rooms (`room-*.jpg`) stay, because a sample room has to be empty for the AI to place a sofa in it.
- `index.html` preloads the first hero image for phone and desktop separately.


## 2026-10-28: Admin layout studio (v1.21.0)

- New admin page **استودیوی چیدمان** (`/admin/studio`, `/admin/studio/:id`). The team arranges up to 6 products in 3D (three.js, react-three-fiber, drei) and then has the AI render a real photograph of the arrangement.
- What a scene sits on, chosen when the scene is created:
  - a new room photo, uploaded
  - a room photo the customer already sent
  - an empty studio with a light, warm or stone backdrop
- Editing a scene:
  - Pieces are dragged across the floor and turned with a handle (Shift snaps to 15°). They can be mirrored, duplicated and deleted.
  - Keyboard: Q / E turn, the arrow keys move, Delete removes.
  - Each piece gets its own fabric.
  - The camera has a height, a tilt, a lens and a turn. A perspective floor grid (1 m cells) helps line the camera up with the photo.
  - Scenes save automatically.
- How each piece is drawn:
  - A product with no 3D model gets a simple volume built from its dimensions: a sofa or chair has a back and arms; a sofa 130 cm deep or more is drawn as an L-shape; a table gets a top and legs; storage is a box on legs.
  - A product can carry a GLB model, uploaded from the product form (`ModelField`, up to 10 MB, checked server-side as glTF v2). The model is stretched to the product's real width, depth and height.
- Rendering:
  - The page captures a guide image at the photo's own pixel size, in one of two methods the team chooses: **grey volumes** or **flat colour silhouettes**.
  - It also measures, for each piece, its box in the picture, which way it faces relative to the camera, and how far it is from the camera.
  - The server builds a multi-piece prompt (`studio-v1.0.0`). It names each piece's region and colour, orders the pieces front to back, and attaches each piece's reference photos plus one fabric close-up while staying within the model's 14 images.
  - Renders run in the existing job queue (`JobService.createStudio`) under a `staff-` client id, so the guest clean-up never touches them.
- What can be done with a render:
  - file it in the customer's record (it shows in the CRM previews)
  - download it
  - add it to a product's gallery (managers and admins only)
- The CRM customer panel has a «چیدمان سه‌بعدی در استودیو» button that opens a new scene for that customer.
- The offline mock provider draws one block per piece where the prompt places it, so the whole flow runs without a key.
- Tests: `test/studio.test.ts` (9 tests), covering scenes, renders on a room and on a stage, filing with a customer, the gallery, GLB checks, permissions, and the prompt's numbering, regions and facing. The browser walkthrough was run on a room scene and a stage scene.
- Open:
  - The editor chunk is about 1 MB (270 KB gzipped). It loads only on the studio page.
  - Draco-compressed GLB files need Google's decoder CDN, which may be blocked in Iran, so upload uncompressed GLB.
  - Neither guide method has been tested against the real image model yet.


## 2026-10-28: Manager's AI assistant on Telegram and Bale (v1.22.0)

### What it is
- A private AI assistant for the owner (مدیر کل) in Telegram and Bale (`yaprak-api/src/adminbot/`).
- It answers anything from its own knowledge, and reads live Yaprak data through tools:
  - dashboard numbers
  - customer search and full customer file
  - products and fabrics, with photos
  - bookings, quotes, website conversations and recent previews
- It can make a change, but only after the "✓ انجام بده" button:
  - build a picture from a room photo sent in the chat (the finished image comes back to the chat)
  - add a customer note
  - move a customer to another sales stage

### How it works
- **Tools go through the panel's own API**, in-process (`app.inject`) as the linked team member, so permissions, validation and audit stay the panel's.
- **Tool calling:** a new `OpenRouterClient.chatWithTools` method.
- **Default model:** Claude Sonnet 5.5; another can be chosen per bot.
- **Long polling** (`getUpdates`) instead of a webhook, so nothing has to reach the server from outside.
- **Telegram goes through a relay.** The server in Iran cannot reach `api.telegram.org`, so it uses a Cloudflare Worker in the owner's account; the panel shows its code and a step-by-step guide. The relay checks an `x-relay-key` header and forwards only Bot API paths.
- **Bale** is reached directly.
- **Security:**
  - Linking uses a one-time code from the panel (15 minutes, stored as a hash), sent as `/start CODE`.
  - Only private chats of an active owner account are answered.
  - Tokens and the relay key are encrypted at rest.
  - Settings live in Settings › دستیار مدیر (owner only).
- **Building pictures:** the bot's images use `JobService.create(..., { staff: true })`, which skips the free allowance and the daily cap. Photos are saved as room uploads of `staff-bot`, which the guest clean-up never touches. When the manager names a customer, the picture is filed with that customer.
- **Storage:** new tables `adminBots`, `adminBotLinks`, `adminBotCodes`, `adminBotThreads` (short history) and `adminBotPending` (proposed changes, 30 minutes).

### Tests
- `test/adminbot.test.ts`:
  - linking (wrong code, single-use code)
  - strangers are ignored
  - relay URL and key are used
  - the reply is built from a tool result
  - photo → proposal → nothing built until the button → built and sent
  - cancel
  - owner-only permission
  - tool-loop limit
- API: 278 tests.

### Open
- Voice messages are not understood yet.
- Not tried against a real Telegram relay or Bale bot from the production server.


## 2026-10-28: Manager assistant: memory, reminders, morning report, notices, WhatsApp, cheaper models (v1.23.0)

### Memory and reminders
- **Long-term memory.**
  - The assistant saves lasting facts and preferences (`remember` / `forget_memory`, at most 150 per manager), on its own when the manager shares something lasting.
  - Every conversation's system prompt carries them.
  - Command: `/memory`. Panel: list with delete.
- **Reminders.**
  - Set from plain speech: the model gets NOW as a Tehran ISO time and passes back an ISO time with +03:30. Repeats daily, weekly or monthly. A time already passed is refused.
  - Sent as messages with three buttons: ✓ انجام شد / یک ساعت دیگر / فردا ۹ صبح.
  - Command: `/reminders`. Panel: list with cancel.
  - Times use a fixed +03:30, since Iran has no daylight saving (`adminbot/time.ts`).

### Daily report and notices
- **Morning report.**
  - Sent at a chosen Tehran time, once a day: the last 24 hours' numbers, today's consultations, the ops inbox, and today's reminders.
  - Built from the records with no AI call. Command: `/brief`.
- **Instant notices.**
  - New consultation bookings, new sign-ups, accepted quotes, and customers waiting for a person in the website chat (each announced once).
  - Checked every 30 seconds together with reminders and the report (`AdminBotService.tick`).

### New tools
- `todo_today` (the ops inbox).
- `send_whatsapp` and `send_preview_whatsapp`, both behind the confirm button and going through the panel's WhatsApp queue.

### Panel
- A "دفترچهٔ دستیار" card: report time, notices switch, reminders, memories.
- New endpoints: `PUT /api/admin/assistant-bot/schedule`, `DELETE …/memories/:id`, `DELETE …/reminders/:id`.

### Models
- The bot has its own list (`adminbot/models.ts`): the site's chat models plus DeepSeek V4.1 Flash, DeepSeek V4 Pro, GLM 5.3 Flash, GLM 5.3 and Qwen 3.8 Flash. Ids and tool support were checked against OpenRouter's model list on 2026-10-28.
- Text-only models are not sent the photo; they are told one arrived.
- The site's own chat-model list is unchanged, because the room analysis needs vision.

### Tests
- 283 API tests (5 new in `adminbot.test.ts`).


## 2026-10-30: Unstable AI on the Arvan server: relay, retries, lighter requests, connection test (v1.24.0)

**Problem reported from production:** picture building breaks off and takes long, and the manager bot often answers with "403" until the message is sent again.

**Cause, as far as the code shows.** The server runs in Iran and calls OpenRouter abroad over a filtered, unstable route. When something in between answers with a web page (403 from a filter or a blocked edge) instead of OpenRouter's JSON, the old code took it for a key error ("HTTP 403"). It did not retry, and the bot passed the code on to the manager.

### Changes
- **Relay for OpenRouter.**
  - Settings › مدل‌ها و پرامپت › رلهٔ خارج از ایران: relay URL and key.
  - The client then calls `<relay>/openrouter/api/v1` with `x-relay-key`.
  - The same Cloudflare Worker now forwards both Telegram's Bot API and OpenRouter (`adminbot/relay.ts`). The Telegram bot uses it automatically when it has no relay of its own.
- **Error classification.** A non-JSON error answer is now `UNAVAILABLE` (or `TIMEOUT`), which can be retried, and the page title is kept in the message. A JSON 403 is still a key or moderation problem.
- **Retries.**
  - Picture jobs: 3 attempts instead of 2, and 150 s per attempt instead of 90.
  - Bot: each model call is retried twice (1.5 s, 4 s) on network, timeout or rate-limit errors (`withRetry`).
  - The bot explains a failure in words (`failureText`), pointing to the relay, never as a bare code.
- **Lighter requests.** The room photo sent to the model is a 1600 px copy (the output keeps the photo's size), and at most 4 product photos are sent instead of 5. This means less upload on a slow route.
- **Connection test.** `POST /api/admin/settings/connectivity` measures from the server:
  - OpenRouter direct, and through the relay
  - each bot's `getMe` through its route
  - the server's uptime and memory: a short uptime reveals crash or out-of-memory restarts

  For each route it reports whether the answer was JSON (works), a web page (filtered) or nothing (cut). It has a button in the same settings card.

### Tests
- `test/connectivity.test.ts`: error classification, retry policy, probe wording, relay settings, and Telegram falling back to the shared relay.
- API: 288 tests.


## 2026-11-02: Three-step journey, UI audit fixes, invoices, team-started chats (v1.25.0)

### Customer journey
- The journey is now three steps: room photo, room size, choose and build.
  - The suggestions page and the studio became one page, `/studio`. `/recommendations` redirects there.
  - The sofa and the fabric are swipeable rows with an "all" tile at the end.
  - The placement note sits right above the build button, with quick options.
  - The button says what it will build.
- The old suggestions page was removed.

### Audit of the customer side (Playwright, six viewport sizes from 360 to 1920)
- **Real bug:** on the phone, the last row of note options sat under the bottom bar; the studio variant of the shell now reserves the bar's height.
- **Account page:** the "no picture" icon covered every thumbnail.
- **Room size page:**
  - the zero placeholder was a dot in Abar
  - digits stay Persian while typing
  - the presets fit one row
  - the eyebrow was renamed to match the step
- **Hero:** the headline fits two lines on a phone.
- **Contrast:**
  - new tokens `warning-strong` and `brand-ink`
  - the chips and badges use them
- **Small text** was raised to at least 11.5 px, and **touch targets** to 40 px or more.
- **Filter sheet:** its top picks went from 3 to 4, so the grid has no hole.
- **Result page:** the full-screen button matches the glass buttons.

### Conversations
- **A team member can start a conversation with any customer**, even one who never wrote.
  - API: `POST /api/admin/conversations {customerId, text?}`.
  - It reopens the customer's existing conversation (reopening a closed one), otherwise it creates a new one.
  - Panel: a "گفتگوی تازه" button on the Conversations page and a "شروع گفتگو با این مشتری" button in the customer's file.
  - A customer who has not signed up gets a note in the dialog explaining that they see the message after signing in.

### Quotes and invoices
- **Convert to invoice:**
  - one button turns a sent, viewed or accepted quote into a sales invoice
  - separate sequence `INV-<Jalali year>-<4 digits>`
  - locked afterwards: no edit, no delete, no status change
  - payments can still be recorded
  - to change an invoice, make a copy
- **Archive and delete:**
  - any quote or invoice can be archived (a filter shows the archive)
  - a quote without received money can be deleted whatever its status, with confirmation
  - the old rule "only drafts can be deleted" is gone
- **The sheet gets the parts of a proper invoice:**
  - title «فاکتور فروش», own number, date and the quote it came from
  - seller block: national id, economic code, registration number, address, postal code, phone
  - buyer block: national id or company id, economic code, address, postal code, phone
  - table: row number, description, quantity, unit of measure, unit price, amount
  - sum, discount, amount after discount, VAT, final total
  - total in words, sale terms (cash or credit), delivery, received and remaining
  - signatures, and the "تسویه‌شده" stamp when fully paid
- **Editor:** unit of measure per row, buyer details (validated), sale type.
  - The buyer address is filled from the customer's file when left empty.
- **Settings sheet:** the seller's new details.
- **List:** filters «فاکتورها» and «بایگانی», an invoice badge and the invoice number.
- **Messages to the customer** (SMS, WhatsApp, Bale) say "فاکتور" for an invoice.
- **Customer link page:** the title carries the invoice number.

### Tests
- API: 294. Studio: 32. New: `startchat.test.ts`, invoice and archive tests, `numberWords.test.ts`.

### Left out on purpose
- The faded words of the start page's statement before they light up (axe flags them).
- The log lines for image jobs and bot errors (proposed, not yet approved).

## 2026-11-03: Future payments and reminders, messenger look, categories and tags (v1.26.0)

### Future payments on invoices
- On a quote or invoice, "زمان‌بندی پرداخت" promises a payment for a later date and hour (Jalali date, 24-hour clock, quick buttons).
  - The total of open instalments can never pass what is still owed.
  - "پرداخت شد" records the instalment as a real payment and closes it.
  - Moving the date starts its reminders over.
- Each instalment can be sent to the customer: SMS, WhatsApp phone app, WhatsApp Web (both open `wa.me` in a tab opened at the click), or the automatic WhatsApp outbox.
- API: `POST/PATCH/DELETE /api/admin/quotes/:id/schedule[/:sid]`, `.../paid`, `.../send`.

### Reminders
- Home page card "یادآوری‌های پرداخت": open instalments, nearest first, overdue in red, with send buttons.
- The gear sets the reminder times (default 1 day, 2 hours, 1 hour before, and the due time itself; admin and manager edit them) and, per person, an opt-in "also text me" box with the mobile number.
- A minute clock texts each opted-in team member once per offset.
  - After downtime only the latest passed offset is sent, not a burst.
  - The number cannot be changed here when it is the two-step sign-in number.

### Messenger
- The inbox looks like Telegram: round avatars with a status dot, name and time, one-line preview, unread badge, tabs under the search, filters in a popover.
- The thread has the team's bubbles on the reading start side and the customer's opposite, grouped by sender, with the time and read ticks inside the bubble.
  - Day separators stick to the top.
  - A "new messages" button appears when scrolled up.
  - The composer grows with the text; the lock button turns it into an internal note.
  - Messages spring in, and respect reduced motion.
- The customer-info column shows only on very wide screens (1600 px); otherwise it is under the header menu.

### Categories and tags
- New page "دسته‌بندی و برچسب‌ها" (admin and manager): the category tree (add, edit, order, delete) and a tag list.
- Tags: add, rename, merge (renaming to an existing name) and delete across products and customers at once; product forms suggest the shop's own tags first.
- API: `GET/POST/PUT/DELETE /api/admin/tags`.

### Tests
- API: 302. Studio: 32. New: `schedule.test.ts`, `tags.test.ts`.

## 2026-11-03: Arrows and mouse drag on the choose-and-build rows (v1.26.1)
- The sofa and fabric rows on `/studio` only swiped, so on a desktop the person had no way to move through them.
- Now round arrows sit at the row's edges (shown only on devices with a mouse, and only when there is more that way), the row can be dragged with the mouse (a drag does not also pick the tile under it), and touch still swipes.

## 2026-11-03: Studio panel without scrollbars, settings side menu (v1.26.2)
- The choose-and-build panel hides its scrollbar (it still scrolls by wheel, touch and the row arrows).
- The line under the sofa row now reads "اگر نیاز به تغییری در عکس دارید، از بخش ۳ بنویسید".
- Settings on a desktop: the 13 tabs became a vertical menu beside the content, so none is hidden off-screen. On a phone it stays a swipeable row.

## 2026-11-04: Speed, installable app (PWA), visual fixes (v1.26.3)
Built on `main` at v1.26.2. Measured with Playwright on a 390px phone, slow 4G (1.6 Mbps, 150 ms) and 4x CPU slowdown.

### Speed
- `index.html`: the viewport meta came after the hero preloads, so phones matched the preloads against a 980px page and downloaded the 205 KB desktop hero too. The viewport is now first, and the hero is preloaded only on `/` and `/start` (every other page, the admin included, had been downloading both hero photos).
- The logo was a 900x380 picture (85 KB) shown at most 64px tall; `logo-sm.webp` (379x160, 25 KB). The big one stays for the printed quote.
- First visit, data transferred: `/start` 1348 KB → 520 KB; `/taste`, `/studio`, `/result`, `/admin` ~1 MB → ~410-490 KB. Load event ~2.7 s → ~1.8-2.2 s; LCP 0.7-2.5 s earlier per page.
- Scroll-linked parallax (hero, statement frame, final call to action) now runs only from 1024px; phones keep the entrance animations. Start page at 6x CPU: 22.9 ms → 21.1 ms per frame.
- Server (`webCacheControl` in `yaprak-api/src/server.ts`): `index.html`, `sw.js` and the manifest are `no-cache` (before, the page was cached for an hour, so after a release a phone could ask for build files that no longer exist); `/assets/*` a year, immutable; pictures, fonts and icons a week. Same rules in `deploy/nginx.conf`.
- A page whose code file fails to load (weak connection, or the previous release) shows "این صفحه کامل بارگیری نشد" with a full reload; the old "try again" could never succeed because React keeps the failed import. A `vite:preloadError` after a release reloads once by itself (guarded against loops).

### Installable app (PWA)
- `public/manifest.webmanifest` (name «یاپراک گالری», standalone, RTL, shortcuts for a new project, my projects and the panel), icons in `public/icons/` (192, 512, maskable 512, Apple 180, favicon 48) made from the logo's Y; the default Vite favicon is gone. Chrome reports no installability errors.
- `public/sw.js`: pages network-first with the last copy offline; hashed build files cache-first; pictures/fonts/icons stale-while-revalidate (capped); `/api` and `/files` never touched. Registered only in production builds.
- `src/lib/pwa.ts` keeps the browser's install event; `Common/InstallApp.tsx` shows a dismissible card (customer account page; admin dashboard on phones and tablets) and a menu row in both account menus. iPhone gets the Share → Add to Home Screen steps. A dismissed card returns after 14 days.

### Visual fixes
- No on-screen text below 12px: 52 hand-set sizes (9.5-11.5px) became `text-caption`; the printed A5 quote sheet keeps its print sizes.
- Result page: the internal SKU line (`YP-CHILAN · پارچه 8541`) now reads seats · size · fabric code.
- Admin product list on phones: a product without a category said "—"; it now says «بدون دسته».
- `theme-color` matches the page background; page title «یاپراک گالری».

### Tests
- API: 305 (+3 in `web-cache.test.ts`; cache headers also asserted in `api.test.ts`). Studio: 35 (+`pwa.test.tsx`, chunk-load error case).

## 2026-11-04: Reliable picture making and bots from the Iranian server (v1.26.4)

### Pictures
- The customer's page gave up after 3 minutes while the server could keep trying for about 8 (3 attempts x 150 s, plus a room analysis before each). Customers saw "timed out" for pictures that were still being made. Now one budget covers every attempt of a picture (`GENERATION_BUDGET_MS`, 240 s); the page waits 6 minutes.
- One missed status check on a phone (a dropped connection, the server restarting behind Caddy) failed the whole build. Checks now ride out up to 75 s of silence; the upload and the job request are tried once more on a dropped connection (the job request keeps one idempotency key, so it cannot start twice).
- The room analysis sent the full photo (up to 2048 px) before every attempt and waited for it. It now runs in parallel with preparing the references, on a 1024 px copy, and is cached per photo and model for 30 minutes.
- Retries try the fallback model first; fabric references go at 768 px.
- New error kinds: `ROUTE` (the internet route to OpenRouter failed: no connection, reset, a filter's page, a broken relay; the real reason such as `ECONNRESET` is kept) and `RELAY` (the relay refused its key). Before, both looked like "OpenRouter is down" or "bad key". Each failed attempt is logged on the job and shown to the team; customers never see it.
- The manager's connection test explains a route failure and a relay key mismatch in words.

### Bots
- Manager bot: a web page or an empty answer on the route (a filter, a relay that is not deployed) was read as "invalid token", and the listening loop **stopped until the server restarted**. Only the Bot API's own JSON is now read that way, and even a real refusal is checked again every five minutes.
- Bot calls (send a message, a photo, answer a button) are tried again twice on a dropped connection or a rate limit; long polling keeps its own loop.
- A finished picture is sent at 1600 px (quicker upload); if sending still fails, the manager gets a message saying where the picture is instead of silence. A failed picture now tells the manager the technical reason too.
- Customer Bale bot: a stray 403 web page marked the customer as **blocked for good**, so they never received results again. Only Bale's own JSON 403 does that now. Photos get 60 s instead of 20 s, and calls are retried.

### Tests
- API: 313 (+8). Studio: 37 (+2, `generationPolling.test.ts`).


## 2026-11-06: Manager bot: a menu that needs no AI, and ten fixes (v1.27.0)

### Menu
- A fixed menu under the chat box on Telegram and Bale (`adminbot/menu.ts`): today's tasks, report, consultations, quotes, conversations, customers, reminders, settings. Also `/menu`, and the "/" command list (`setMyCommands`, its failure is ignored).
- Every screen reads the panel's own API with no AI call, so a tap is instant and free. Buttons edit the same message (`m:<route>`).
- Reading only for now, apart from the bot's own things (cancel a reminder, report time, notices switch). A conversation read here is not marked as read in the panel.
- Customer search: the menu asks, and the next message is searched without the AI (`AdminBotThread.awaiting`).

### Cost
- Each AI answer's cost is summed per Tehran day (table `adminBotUsage`), shown under Report › هزینهٔ هوش مصنوعی with the picture costs. Answers that came back without a price are counted, so the total reads as a lower bound. A turn that fails midway is not counted.
- `chatWithTools` now asks OpenRouter for usage explicitly.

### Fixes
- Unlinking a chat left its reminders running, so a customer's name and number kept going to it. They now move to the manager's other chat, or end with the link; the clock also skips any chat without a link.
- The `bookings` tool read the 20 earliest bookings. It now takes the latest requested and can filter by date and status. `quotes` can filter too; `conversations` returns 20 rows and the counts.
- Confirmations cut the text (WhatsApp 600 of 1000, notes 200 of 500, captions 200). They now show all of it.
- Notices past the tenth were dropped, and any notice was lost if sending failed. They now go together in as few messages as fit, and the cursor moves only after sending. A partly sent batch can repeat.
- The morning report was marked as sent before sending; it is now tried again at the next check.
- Clock passes could overlap on a slow route and send a reminder twice; only one runs at a time.
- Money reached the model in rial with no unit. It now gets `total_toman`, `paid_toman` and `price_toman`.
- A failed confirmed action left a dead button; it now offers to try again until the request expires.
- A picture used the latest photo at the moment of the button; it now uses the photo of the proposal (`AdminBotPending.photoId`).
- Consultation dates in notices and in the ops inbox (also in the panel) are Persian instead of `2026-11-06`.
- A memory the assistant saves is announced with a "فراموش کن" button. Switching notices on in the bot no longer announces customers already waiting. Proposals are removed a day after they expire.

### Tests
- API: 339 (+17 in `adminbot.test.ts`), all with a fake Telegram.

### Open
- Not tried on a real Telegram or Bale bot. Bale's support for the fixed menu and the command list still needs checking.
- Next: action buttons on consultations and conversations, notices with buttons, choosing which notices arrive.

## 2026-11-06: Old iPads open the site, Yekan Bakh typeface

### Old iPads
- **Cause:** the build was written for Safari 16.4+. On older Safari a chunk with `static {}` (Radix collection) or `??=` is a syntax error, and all of Tailwind's CSS sits in `@layer`, which Safari before 15.4 ignores. Reproduced in WebKit 14.2: an error message on an unstyled page.
- **Fix:** `build/legacyGate.ts` picks the path with one inline test in `index.html`. Modern browsers get the same files as before; older ones get ES5 files with polyfills (`@vitejs/plugin-legacy`), their own flattened stylesheet (no `@layer`, physical right/left, `vh`, a flex-gap fallback) and `src/lib/legacyShims.ts`. A browser that still fails sees a Persian message with a reload button.
- plugin-legacy's own check is not used: it lets iOS 12 to 16.3 through to the modern files.

### Typeface
- Abar replaced by **Yekan Bakh**, static cuts (`public/fonts/yekan-bakh/`, 31 KB each, Regular and Bold preloaded). The package's variable file is not used: its Bold sits at 600 on the weight axis, so CSS weights would land wrong. The Abar web files moved to the git-ignored `abar pro v2/webfont/`.
- One scale in `@theme`: `display`, `h1`, `h2`, `h3`, `body-lg`, `body`, `btn`, `label`, `caption`, `micro`. Reading text 15px and up from 14. Weights 400, 600, 700, 800 only (`font-medium` became `font-semibold`).
- Raw sizes (`text-[26px]`, `text-sm`) moved to the scale, except the A5 quote sheet. Nothing on screen is under 12px. Letter-spacing removed from Persian. `leading-tight`, `snug`, `normal` and `relaxed` loosened for Persian marks.

### Open
- Tested in WebKit 14.2 and Chromium. Not tried on a real iPad, nor on iOS 12 or 15, where touch controls that rely on pointer events (Radix dropdowns) need checking on iOS 12.
