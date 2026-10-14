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

AI runs through OpenRouter only: set `OPENROUTER_API_KEY` (or paste it in Admin > Settings > OpenRouter). Without a key the app is offline: a mock compositor draws the image and the chat answers from rules. Check the connection any time with `npm run openrouter:check`. Architecture: `docs/OPENROUTER.md`.

In dev, `ADMIN_PASSWORD` is generated and logged once if you do not set it. In production `JWT_SECRET` and `ADMIN_PASSWORD` are required.

## Layout

```
src/contracts.ts          zod schemas (API source of truth)
src/openrouter/           client.ts (the only code that calls OpenRouter), catalog.ts (the curated models), image-provider.ts, chat.ts, errors.ts
src/generation/           prompts.ts, service.ts (queue + worker), providers/{types,mock}.ts, messages.ts
src/routes/               public.ts (uploads, generations, catalog, files), admin.ts (auth + CRUD)
src/storage/              Storage interface + local disk + memory
src/db/                   JSON-file store (atomic writes) + catalog seed
src/lib/                  image.ts (sharp), sanitize.ts, errors.ts
test/                     vitest suites
```

## Swapping parts

- Model: add it to `src/openrouter/catalog.ts` (after trying it on real photos); the admin panel then offers it.
- Storage: implement `Storage` (S3/R2) and pass it to `buildApp`.
- Database: `Table` API in `src/db/store.ts` maps 1:1 to SQL tables.
- Queue: `JobService` keeps an in-process queue; replace the `queue`/`pump` pair with BullMQ/SQS when you need several instances.

## Customer accounts
The chat assistant and room analysis use the same OpenRouter key (models are chosen in the admin panel); without a key, or when OpenRouter fails, the assistant answers from simple offline rules. Visitors may build `FREE_GENERATIONS` images (default 2) per device; after that they sign up with name, phone and an SMS code (sms.ir: `SMSIR_API_KEY`, `SMSIR_OTP_TEMPLATE_ID`, `SMSIR_LINE_NUMBER`, or set them in the admin panel).
