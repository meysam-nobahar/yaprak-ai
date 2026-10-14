# OpenRouter: the only AI connection

All AI in Yaprak goes through OpenRouter with **one key**: image editing, the assistant's chat and the room analysis. Nothing else (no KIE, Gemini direct, CleanAPIs) exists in the code. Without a key the app runs offline (mock compositor, rule-based chat).

## Structure (`yaprak-api/src/openrouter/`)
| File | Job |
|---|---|
| `client.ts` | The **only** code that calls OpenRouter: key, attribution headers (`X-OpenRouter-Title`, `HTTP-Referer`), timeouts, SSE streaming, capability cache. |
| `errors.ts` | Every failure reduced to a kind: `AUTH` `QUOTA` `MODERATION` `RATE_LIMIT` `TIMEOUT` `UNAVAILABLE` `BAD_REQUEST` `NO_OUTPUT` (from the documented `{error:{code,message,metadata}}`, Retry-After, errors inside a 200 body or an SSE event). |
| `catalog.ts` | The **curated** models the admin may choose. Adding one is a code change on purpose: try it on real photos first. |
| `image-provider.ts` | `ImageProvider` for the job queue: shapes each request to the model's capabilities, optional fallback model. |
| `chat.ts` | `ChatProvider` for the assistant (streaming; fallback = OpenRouter's own `models` list). |

`settings/index.ts` owns one shared client, rebuilt when the key changes. Admin changes apply without a restart.

## How the connection is used
- **Images:** `POST /api/v1/images` (the dedicated Image API): `prompt`, `input_references` (data URLs: room photo first, then the sofa, then the fabric), `aspect_ratio`, `resolution`, `quality`. Billing is all-or-nothing (a failed image costs nothing).
- **Capabilities:** `GET /api/v1/images/models` is read once per 10 minutes. For each model we know the accepted aspect ratios, resolutions, quality levels and **how many reference photos it takes**. The request only carries parameters the model supports.
  - `aspect_ratio` = the supported ratio closest to the customer's photo (so the picture keeps the camera framing).
  - `resolution` = 2K when `auto` (falls back to the nearest supported).
  - `quality` = `high` when `auto` and supported.
  - The job sends only as many reference photos as the model allows (`allocateReferences`), so the prompt never promises a photo that would be dropped. (`google/gemini-2.5-flash-image` accepted only 3 references while the old code sent up to 6.)
- **Chat:** `POST /api/v1/chat/completions` with `stream: true`; two models go in one request as `models: [main, fallback]`. The room analysis uses the same call with `response_format: json_object`.
- **Key check:** `GET /api/v1/key` (valid? credit left?). The admin "آزمون اتصال" uses it and never makes a picture.

## Models (Oct 2026, from OpenRouter's live list)
Image: `google/gemini-3-pro-image` (default, highest quality), `google/gemini-nano-banana-2.1`, `google/gemini-3.1-flash-image`, `openai/gpt-image-2.5-sunburst`, `black-forest-labs/flux-3-image`, `bytedance-seed/seedream-5-0-pro`.
Chat / analysis: `google/gemini-3.8-flash` (default), `openai/gpt-6-luna` (default fallback), `anthropic/claude-haiku-5.5`, `anthropic/claude-sonnet-5.5`, `google/gemini-4-argon`.

## Errors and what happens
| Kind | Job behaviour | Customer sees |
|---|---|---|
| RATE_LIMIT, TIMEOUT, UNAVAILABLE | retried (backoff); UNAVAILABLE/NO_OUTPUT also tries the fallback model | "try again in a moment" |
| QUOTA (402, budget 403) | fails at once, no retry | "capacity is full" (add credit at openrouter.ai) |
| AUTH (401) | fails at once | "service not connected" (check the key) |
| MODERATION (403 + reasons) | fails at once | "this photo could not be processed" |

## Settings and old data
Stored under `settings.openrouter` (`apiKey`, `imageModel`, `imageFallbackModel`, `quality`, `resolution`, `chatModel`, `chatFallbackModel`, `analysisEnabled`, `analysisModel`). An older database is migrated on read: the OpenRouter key stays; the KIE, Gemini and CleanAPIs keys are not read and are deleted on the next save in the panel. Environment defaults: `OPENROUTER_API_KEY`, `OPENROUTER_BASE_URL`, `OPENROUTER_IMAGE_MODEL`, `OPENROUTER_IMAGE_FALLBACK_MODEL`, `OPENROUTER_CHAT_MODEL`, `OPENROUTER_CHAT_FALLBACK_MODEL` (models must be in the catalog).

## Checking it live
```bash
cd yaprak-api
npm run openrouter:check                                    # key, credit, each curated model's limits (free)
npm run openrouter:check -- --generate room.jpg sofa.jpg    # one real picture (a few cents)
```
The code was written from OpenRouter's documentation and tested against a fake server; run the check once with the real key before trusting it.
