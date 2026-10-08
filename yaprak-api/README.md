# yaprak-api

Backend for YAPRAK AI Studio. Priority one: turning a room photo + a sofa + a fabric into a photorealistic image.

Design, API reference, prompt text and job lifecycle: **`../docs/IMAGE-GENERATION.md`**.

## Run

```bash
npm install
npm run dev        # http://127.0.0.1:8787, offline mock image provider by default
npm test           # 33 tests (prompt builder, sanitising, uploads, jobs, retries, admin API)
npm run typecheck
```

With a Gemini key: set `GEMINI_API_KEY` (and optionally `GEMINI_IMAGE_MODEL`) and the real provider is used.
Check the model id against Google's current docs; the REST contract was written without live access.

In dev, `ADMIN_PASSWORD` is generated and logged once if you do not set it. In production `JWT_SECRET` and `ADMIN_PASSWORD` are required.

## Layout

```
src/contracts.ts          zod schemas (API source of truth)
src/generation/           prompts.ts, service.ts (queue + worker), providers/{mock,gemini}.ts, messages.ts
src/routes/               public.ts (uploads, generations, catalog, files), admin.ts (auth + CRUD)
src/storage/              Storage interface + local disk + memory
src/db/                   JSON-file store (atomic writes) + catalog seed
src/lib/                  image.ts (sharp), sanitize.ts, errors.ts
test/                     vitest suites
```

## Swapping parts

- Model: implement `ImageProvider` (`src/generation/providers/types.ts`), register it in `providers/index.ts`.
- Storage: implement `Storage` (S3/R2) and pass it to `buildApp`.
- Database: `Table` API in `src/db/store.ts` maps 1:1 to SQL tables.
- Queue: `JobService` keeps an in-process queue; replace the `queue`/`pump` pair with BullMQ/SQS when you need several instances.

## KIE.AI provider
Set `KIE_API_KEY` in `.env` (optionally `IMAGE_PROVIDER=kie`, `KIE_IMAGE_MODEL=google/nano-banana-edit`). The provider uploads the room/product/fabric images to KIE's temporary file host, creates a task, polls `jobs/recordInfo`, and stores the result locally. `npm start` / `npm run dev` load `.env` automatically. Set `ADMIN_PASSWORD` and `JWT_SECRET` as well; the admin password is re-applied on every boot.

## Chat (CleanAPIs) and customer accounts
`CLEANAPIS_API_KEY`, `CHAT_MODEL` (default gemini-3.7-flash), `CHAT_FALLBACK_MODEL` (gpt-5.6-luna). Without a key, or when the gateway fails, the assistant answers from simple offline rules. Visitors may build `FREE_GENERATIONS` images (default 2) per device; after that they sign up with name, phone and an SMS code (sms.ir: `SMSIR_API_KEY`, `SMSIR_OTP_TEMPLATE_ID`, `SMSIR_LINE_NUMBER`, or set them in the admin panel).
