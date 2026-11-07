# Graph Report - yaprak-ai  (2026-11-04)

## Corpus Check
- 468 files · ~700,510 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 62 file(s) not represented in the graph (top: .woff2 15, (none) 11, .woff 10)

## Summary
- 3871 nodes · 14113 edges · 135 communities (127 shown, 8 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 311 edges (avg confidence: 0.92)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- cn
- API Config & DB
- server.ts
- types/admin.ts
- store.ts
- Errors & Jalali Utils
- QuoteEditor.tsx
- Button
- App Routing
- motion.ts
- Auth Guard & Admin Data
- toFa
- StudioEditorPage.tsx
- Image Relay & OpenRouter
- MessagingService
- image-provider.ts
- api.ts
- ProfileRefine.tsx
- generation.service.ts
- prompts.ts
- IQuotesService
- assistant/service.ts
- Table
- Input
- ProductSheet.tsx
- command.tsx
- server.ts
- sidebar.tsx
- conversation.service.ts
- Build Tooling
- tools.ts
- Checkpoint 1A-4 Cont: Service Contracts
- types/models.ts
- Frontend Libraries
- Funnel Logic
- Product
- quote.ts
- Defaults & Chat Models
- Docx Build Script
- Fastify Plugins
- app
- auth.service.ts
- api.ts
- seed.ts
- YAPRAK AI Studio: Progress Log
- Input
- bookings.service.ts
- ChoiceChips.tsx
- StudioCanvas.tsx
- 2026-11-03: Future payments and reminders, messenger look, categories and tags (v1.26.0)
- SmsIrProvider
- ThreadView.tsx
- customerAuth.service.ts
- studio.service.ts
- productImport.ts
- with
- whatsapp-gateway.test.ts
- FabricsTab.tsx
- whatsapp/service.ts
- team.test.ts
- IStudioService
- ۲. یافته‌های ممیزی
- Log
- YAPRAK AI Studio — Engineering Roadmap
- 2026-11-04: Reliable picture making and bots from the Iranian server (v1.26.4)
- components.json
- import-fabrics.mjs
- AdminBotService
- CustomerShell.tsx
- compilerOptions
- SettingsService
- customers.ts
- 2026-11-04: Speed, installable app (PWA), visual fixes (v1.26.3)
- api
- catalogHttp.ts
- compilerOptions
- ۴. مدیر یاپراک: «هر کاری در ۳۰ ثانیه»
- compilerOptions
- lib/jalali.ts
- chart.tsx
- messaging.service.ts
- zarinpal.ts
- compilerOptions
- step-trial.ts
- adminAudit.service.ts
- adminMessaging.service.ts
- adminSettings.service.ts
- ConversationService
- IAdminTeamService
- Audit wave 2: conversion and trust (v1.7.0)
- next-themes
- whatsapp.service.ts
- tokens.ts
- yaprak.sh
- .oxlintrc.json
- scripts
- sw.js
- yaprak-studio/tsconfig.json
- setup.sh
- LoginPage.tsx
- BotApi
- YAPRAK AI Studio — Project Context for Claude
- .handle
- یاپراک گالری: فلوی کامل اپ (نسخهٔ فعلی برانچ، بعد از v1.26.4)
- یاپراک استودیو ۲ — ممیزی و نقشهٔ راه بازطراحی (موبایل‌اول، بعد دسکتاپ)
- ChatPanel.tsx
- upload.service.ts
- YAPRAK AI Studio — Phase 1A Status
- ops.service.ts
- Image Generation: Architecture, API, Prompts
- برنامهٔ اصلاح بر پایهٔ ممیزی مسیر کاربر و پنل ادمین (۲۳ مهر ۱۴۰۵)
- CatalogBrowser.tsx
- فهرست کار (به ترتیب اولویت)
- ۶. سیستم طراحی V2 («برگ»): مشخصات
- ۸. نقشهٔ راه (۱۰ تا ۱۲ هفته)
- blockDocx
- fa
- 2026-10-28: Manager assistant: memory, reminders, morning report, notices, WhatsApp, cheaper models (v1.23.0)
- RoomSizer.tsx
- 2026-11-02: Three-step journey, UI audit fixes, invoices, team-started chats (v1.25.0)
- Deploying YAPRAK AI Studio
- staffPreview.service.ts
- 2026-10-28: Manager's AI assistant on Telegram and Bale (v1.22.0)
- BotLocal
- LegalPage.tsx
- numberWords.ts
- ۳. پنل مدیریت
- withRetry
- yaprak-wa — درگاه واتس‌اپ
- React + TypeScript + Vite
- .claude/CLAUDE.md
- IChatService
- پیش‌فاکتور یاپراک
- Quotes (پیش‌فاکتور) — work checkpoint

## God Nodes (most connected - your core abstractions)
1. `cn()` - 367 edges
2. `toFa()` - 203 edges
3. `Button()` - 192 edges
4. `react` - 168 edges
5. `lucide-react` - 134 edges
6. `Spinner()` - 99 edges
7. `Skeleton()` - 94 edges
8. `Input()` - 90 edges
9. `Field()` - 85 edges
10. `FieldLabel()` - 85 edges

## Surprising Connections (you probably didn't know these)
- `Checkpoint 1D-2: Service Implementations (Mock)` --references--> `ConversationService`  [INFERRED]
  ROADMAP.md → yaprak-api/src/assistant/service.ts
- `How the connection is used` --references--> `allocateReferences()`  [INFERRED]
  docs/OPENROUTER.md → yaprak-api/src/generation/service.ts
- `🤖 NEXT (planned): Yaprak Bot — an opt-in messenger channel (Telegram, Bale, Rubika)` --references--> `ChannelAdapter`  [INFERRED]
  ROADMAP.md → yaprak-api/src/messaging/types.ts
- `Admin-editable models + Gemini-optimised prompt (done)` --references--> `SettingsService`  [INFERRED]
  docs/PROGRESS.md → yaprak-api/src/settings/index.ts
- `Key Files to Know` --references--> `RequireAuth()`  [INFERRED]
  CLAUDE.md → yaprak-studio/src/components/Admin/AdminLayout.tsx

## Import Cycles
- None detected.

## Communities (135 total, 8 thin omitted)

### Community 0 - "cn"
Cohesion: 0.05
Nodes (88): ۳.۳ مشتریان (`/admin/customers`), ۳.۴ گفتگوها (`/admin/conversations`), class-variance-authority, radix-ui, react, avatarTint(), date, dateFa() (+80 more)

### Community 1 - "API Config & DB"
Cohesion: 0.05
Nodes (72): createDb(), DEFAULT_TEMPLATE, DEFAULT_OPS, MockMessage, MockSms, SmsErrorCode, createMemoryStorage(), adminHeaders() (+64 more)

### Community 2 - "server.ts"
Cohesion: 0.06
Nodes (72): Speed, fastify, @fastify/multipart, registerAdminBot(), publicMessage(), CategoryInputSchema, chainOf(), resolveGuidance() (+64 more)

### Community 3 - "types/admin.ts"
Cohesion: 0.07
Nodes (27): Props, CustomerCardProps, Props, Props, Props, Props, crmCustomers, db (+19 more)

### Community 4 - "store.ts"
Cohesion: 0.06
Nodes (56): AgentLlm, BotApiOptions, BOT_MODELS, BotModel, botModel(), Patch, ADMIN_BOT_CHANNELS, AdminBotDeps (+48 more)

### Community 5 - "Errors & Jalali Utils"
Cohesion: 0.06
Nodes (91): faMoment(), AppError, badRequest(), conflict(), forbidden(), signupRequired(), formatJalali(), addManualPayment() (+83 more)

### Community 6 - "QuoteEditor.tsx"
Cohesion: 0.13
Nodes (21): blankLine(), EditorFabric, EditorLine, emptyFabric(), fromQuote(), newKey(), qtyOf(), SAMPLE() (+13 more)

### Community 7 - "Button"
Cohesion: 0.07
Nodes (84): lucide-react, sonner, NewCustomerDialog(), schema, SOURCES, Frame(), PreviewGallery(), STATUS (+76 more)

### Community 8 - "App Routing"
Cohesion: 0.05
Nodes (49): AboutPage, AccountPage, AdminAccountPage, AdminStudioPage, App(), AssistantPage, BookingsPage, CollectionsPage (+41 more)

### Community 9 - "motion.ts"
Cohesion: 0.11
Nodes (28): ۲.۱ مرحلهٔ ۱: `/start` (عکس اتاق), 2026-10-22: Start page, cinematic redesign (v1.14.0), gsap, CinemaHero(), LINES, SCENES, Eyebrow(), FabricShowcase() (+20 more)

### Community 10 - "Auth Guard & Admin Data"
Cohesion: 0.09
Nodes (23): activities, adminNotifications, adminProjects, adminUsers, adminAiService, DashboardData, dashboardService, FunnelStepRow (+15 more)

### Community 11 - "toFa"
Cohesion: 0.11
Nodes (55): react-router-dom, AdminPage(), AdminPageProps, CategoriesPanel(), flatten(), POLICY_SHORT, STATUS_LABEL, CrmStats() (+47 more)

### Community 12 - "StudioEditorPage.tsx"
Cohesion: 0.22
Nodes (13): wrapDeg(), StudioCanvasHandle, canOpenAdminPath(), errorText(), loadImage(), newId(), STAGE_SIZE, StudioEditorPage() (+5 more)

### Community 13 - "Image Relay & OpenRouter"
Cohesion: 0.08
Nodes (29): RELAY_WORKER, ChatError, KIND_TO_CODE, OpenRouterChat, ChatMessage, ChatRequest, ClientOptions, dataUrl() (+21 more)

### Community 14 - "MessagingService"
Cohesion: 0.07
Nodes (25): Bale bot, first milestone (v0.8.0), BaleAdapter, DryRunMessage, markup(), Reply, decryptSecret(), encryptSecret(), key() (+17 more)

### Community 15 - "image-provider.ts"
Cohesion: 0.07
Nodes (30): MockProvider, sleep(), ImageProvider, ProviderError, ProviderErrorCode, ProviderRequest, ProviderResult, RETRYABLE (+22 more)

### Community 16 - "api.ts"
Cohesion: 0.08
Nodes (28): API_ENABLED, ApiError, apiFetch(), apiUrl(), BASE, clientId(), FetchOptions, uuid() (+20 more)

### Community 17 - "ProfileRefine.tsx"
Cohesion: 0.06
Nodes (42): Block(), BUDGETS, COLOR_PREFS, DISLIKES, ProfileRefineProps, REPLACES, SECTION_LABEL, SOFA_USES (+34 more)

### Community 18 - "generation.service.ts"
Cohesion: 0.09
Nodes (19): assistantService, IAssistantService, delay(), GenerationError, httpGenerationService, JobListItem, JobResponse, MOCK_STAGES (+11 more)

### Community 19 - "prompts.ts"
Cohesion: 0.05
Nodes (73): Product categories with layered AI guidance (v0.9.0, prompt v2.2.0), CategoryAi, CategoryAiSchema, CategoryInput, CategorySchema, effectiveDimensions(), EXISTING_POLICIES, ExistingPolicy (+65 more)

### Community 20 - "IQuotesService"
Cohesion: 0.08
Nodes (14): Props, http, IQuotesService, offline, ScheduleInput, ScheduleSendResult, ShareChannel, ShareResult (+6 more)

### Community 21 - "assistant/service.ts"
Cohesion: 0.07
Nodes (38): catalogDigest(), MarkerFilter, matchHandoffKeyword(), normalizeFa(), tehran, WEEKDAY, withinHours(), collect() (+30 more)

### Community 23 - "Input"
Cohesion: 0.08
Nodes (84): ۶.۴ کتابخانهٔ کامپوننت (هدف: ۳۰ کامپوننت مستند), AiSettings(), PROVIDER_LABEL, Row(), STATUS, AiStatsCard(), RANGES, usd() (+76 more)

### Community 24 - "ProductSheet.tsx"
Cohesion: 0.10
Nodes (69): ۳.۵ پیش‌فاکتور و فاکتور (`/admin/quotes`), ۳.۷ محصولات، دسته‌بندی، پارچه‌ها، کلکسیون, RESUME INSTRUCTIONS (read this first if you are a fresh session), AssistantSettings(), DAYS, errorText(), LENGTHS, same() (+61 more)

### Community 25 - "command.tsx"
Cohesion: 0.23
Nodes (13): SearchPalette(), Command(), CommandDialog(), CommandEmpty(), CommandGroup(), CommandInput(), CommandItem(), CommandList() (+5 more)

### Community 26 - "server.ts"
Cohesion: 0.06
Nodes (42): Room measurement and removal (v0.7.1, prompt v2.1.0), Customer accounts, Layout, Run, Swapping parts, yaprak-api, CreateGeneration, GenerationJob (+34 more)

### Community 27 - "sidebar.tsx"
Cohesion: 0.11
Nodes (34): AdminLayout(), AppSidebar(), BrandLink(), initials(), NAV, Topbar(), SidebarContent(), SidebarContext (+26 more)

### Community 28 - "conversation.service.ts"
Cohesion: 0.18
Nodes (7): Props, Props, Props, IConversationService, AssistantMemoryView, ChatStatus, InboxDetail

### Community 29 - "Build Tooling"
Cohesion: 0.07
Nodes (38): autoprefixer, jsdom, oxlint, postcss, shadcn, tailwindcss, @tailwindcss/postcss, @testing-library/jest-dom (+30 more)

### Community 30 - "tools.ts"
Cohesion: 0.08
Nodes (24): AgentTurn, ProposedChange, runAgent(), systemPrompt(), nextDue(), TEHRAN_OFFSET, tehranIso(), asText() (+16 more)

### Community 31 - "Checkpoint 1A-4 Cont: Service Contracts"
Cohesion: 0.17
Nodes (8): IAdminAiService, IAuthService, IGenerationService, AssistantMessage, Checkpoint 1A-2 Cont: Tokens, Checkpoint 1A-3 Cont: Routing + Main Files, Checkpoint 1A-4 Cont: Service Contracts, ⏳ In Progress (Next 2 Hours)

### Community 32 - "types/models.ts"
Cohesion: 0.04
Nodes (57): Row, CategorySheetProps, Props, Props, PlacedItem, ItemsProps, SofaTileProps, catalogDb (+49 more)

### Community 33 - "Frontend Libraries"
Cohesion: 0.05
Nodes (38): axios, clsx, cmdk, cn, @gsap/react, qrcode-generator, react-dom, @react-three/drei (+30 more)

### Community 34 - "Funnel Logic"
Cohesion: 0.06
Nodes (54): ChatSender, CollectionInput, CollectionInputSchema, CollectionSchema, Commercial, CommercialSchema, CRM_STAGES, CrmStage (+46 more)

### Community 35 - "Product"
Cohesion: 0.06
Nodes (34): EMPTY_SOFA_FILTER, FiltersProps, ListProps, ProfileArg, rankProducts(), SofaFilter, SofasFilters(), guessCategoryId() (+26 more)

### Community 36 - "quote.ts"
Cohesion: 0.19
Nodes (24): Notes (append as you go), printQuote(), QuotePrintCopy(), QuoteSheet(), Fact(), Parties(), Row(), SheetHeader() (+16 more)

### Community 37 - "Defaults & Chat Models"
Cohesion: 0.09
Nodes (33): DEFAULT_PRIVACY, DEFAULT_TERMS, CHAT_MODEL_IDS, CHAT_MODELS, ChatModelEntry, DEFAULT_ANALYSIS_MODEL, DEFAULT_CHAT_FALLBACK, DEFAULT_CHAT_MODEL (+25 more)

### Community 38 - "Docx Build Script"
Cohesion: 0.13
Nodes (13): CALL, calloutIcon, D, doc, fs, kids, OUT, path (+5 more)

### Community 39 - "Fastify Plugins"
Cohesion: 0.07
Nodes (34): @fastify/cors, @fastify/jwt, @fastify/rate-limit, @fastify/static, dependencies, fastify@^5.12.5, @fastify/cors@^11.3.0, @fastify/jwt@^10.2.2 (+26 more)

### Community 40 - "app"
Cohesion: 0.06
Nodes (33): build, env_file, environment, healthcheck, image, logging, restart, volumes (+25 more)

### Community 41 - "auth.service.ts"
Cohesion: 0.29
Nodes (7): adminToken, asAuthError(), AuthError, httpAuthService, LoginResult, mockAuthService, Signed

### Community 42 - "api.ts"
Cohesion: 0.09
Nodes (23): fromRemote(), ROLE, useAssistantChat(), ERRORS, readSpeak(), Recognition, RecognitionCtor, recognitionCtor() (+15 more)

### Community 43 - "seed.ts"
Cohesion: 0.07
Nodes (31): New fabric catalog (v1.11.0), guessCategoryId(), seedCategories, base, CatalogRow, DEMO_PRODUCT_IDS, FABRIC_CATALOG_VERSION, fabricData (+23 more)

### Community 44 - "YAPRAK AI Studio: Progress Log"
Cohesion: 0.06
Nodes (32): 2026-10-22: Abar typeface, branch Instagram, hero fit (v1.15.0), 2026-10-22: Calmer buttons, smaller headings, sticky steps fixed (v1.17.0), 2026-10-22: Logo green, silk buttons, upholstery patterns, new "three steps" (v1.16.0), 2026-10-22: /start becomes a landing page (v1.13.0), 2026-10-25: Catalog photography on the site (v1.20.0), 2026-10-28: Admin layout studio (v1.21.0), 2026-11-03: Arrows and mouse drag on the choose-and-build rows (v1.26.1), 2026-11-03: Studio panel without scrollbars, settings side menu (v1.26.2) (+24 more)

### Community 45 - "Input"
Cohesion: 0.10
Nodes (67): ListEditor(), NumberField(), BOOKING_KEYS, BookingPaymentSettings(), errorText(), CommercialFields(), STOCK_LABEL, CrmFilters() (+59 more)

### Community 46 - "bookings.service.ts"
Cohesion: 0.12
Nodes (9): AdminBooking, BookingPatch, bookingsService, BookingStatus, http, IBookingsService, MyBooking, offline (+1 more)

### Community 47 - "ChoiceChips.tsx"
Cohesion: 0.38
Nodes (6): BaseProps, ChoiceOption, GRID, MultiProps, SegmentedProps, SingleProps

### Community 48 - "StudioCanvas.tsx"
Cohesion: 0.14
Nodes (23): Block, footprint(), Part, proxyBlocks(), seat(), sizeOf(), turnToCamera(), TYPICAL (+15 more)

### Community 49 - "2026-11-03: Future payments and reminders, messenger look, categories and tags (v1.26.0)"
Cohesion: 0.33
Nodes (6): 2026-11-03: Future payments and reminders, messenger look, categories and tags (v1.26.0), Categories and tags, Future payments on invoices, Messenger, Reminders, Tests

### Community 50 - "SmsIrProvider"
Cohesion: 0.12
Nodes (7): DynamicSms, ApiBody, SmsIrOptions, SmsIrProvider, BulkResult, SmsError, SmsProvider

### Community 51 - "ThreadView.tsx"
Cohesion: 0.09
Nodes (37): NotificationsPopover(), UserMenu(), clock(), dayFmt, dayKey(), dayLabel(), minutesText(), REASON (+29 more)

### Community 52 - "customerAuth.service.ts"
Cohesion: 0.11
Nodes (12): AuthConfig, AuthResult, CodeRequest, CodeSent, http, ICustomerAuthService, offline, ProfilePatch (+4 more)

### Community 53 - "studio.service.ts"
Cohesion: 0.12
Nodes (18): Props, CameraProps, RenderProps, DEFAULT_CAMERA, GuideMethod, http, MASK_COLORS, MAX_ITEMS (+10 more)

### Community 54 - "productImport.ts"
Cohesion: 0.20
Nodes (12): RFC-4180, ALIASES, CATEGORY, ImportField, ImportRow, norm(), parseProductCsv(), STATUS (+4 more)

### Community 55 - "with"
Cohesion: 0.08
Nodes (25): runs-on, steps, jobs, build, name, on, push, workflow_dispatch (+17 more)

### Community 56 - "whatsapp-gateway.test.ts"
Cohesion: 0.06
Nodes (28): @open-wa/wa-automate, dependencies, @open-wa/wa-automate@^4.76.0, devDependencies, tsx@^4.23.15, @types/node@^26.6.4, typescript@^7.0.2, vitest@^5.0.3 (+20 more)

### Community 57 - "FabricsTab.tsx"
Cohesion: 0.11
Nodes (34): Props, FabricsFilters(), ListProps, Shared, thumbOf(), FabricLookProps, FabricQuickLook(), Frame() (+26 more)

### Community 58 - "whatsapp/service.ts"
Cohesion: 0.12
Nodes (8): DEFAULT_WA_CONFIG(), GatewayState, GatewayStatus, sha(), WaKind, WaStatus, WhatsAppService, service()

### Community 59 - "team.test.ts"
Cohesion: 0.53
Nodes (5): App, as(), login(), setup(), tokenOf()

### Community 61 - "۲. یافته‌های ممیزی"
Cohesion: 0.40
Nodes (5): ۲. یافته‌های ممیزی, ۲.۱ سیستم طراحی: عدد و رقم, ۲.۲ موبایل مشتری (۳۷۵px), ۲.۳ موبایل مدیر (۳۷۵px), ۲.۴ دسکتاپ (۱۴۴۰px)

### Community 62 - "Log"
Cohesion: 0.50
Nodes (4): 2026-10-02: Admin panel complete, 2026-10-02: Backend core DONE (yaprak-api), 2026-10-02: Catalog admin v2 DONE, Log

### Community 63 - "YAPRAK AI Studio — Engineering Roadmap"
Cohesion: 0.04
Nodes (44): Checkpoint 1A-1: Project Init, Checkpoint 1A-2: Font System & Design Tokens, Checkpoint 1A-3: Folder Structure, Checkpoint 1A-4: Routing Setup, Checkpoint 1B-1: Primitives, Checkpoint 1B-2: Layouts, Checkpoint 1B-3: Specialized Components, Checkpoint 1C-1: Core Models (+36 more)

### Community 64 - "2026-11-04: Reliable picture making and bots from the Iranian server (v1.26.4)"
Cohesion: 0.50
Nodes (4): 2026-11-04: Reliable picture making and bots from the Iranian server (v1.26.4), Bots, Pictures, Tests

### Community 65 - "components.json"
Cohesion: 0.09
Nodes (21): aliases, components, hooks, lib, ui, utils, iconLibrary, menuAccent (+13 more)

### Community 66 - "import-fabrics.mjs"
Cohesion: 0.12
Nodes (13): @vitejs/plugin-react, collections, colour(), fabrics, folders, here, hex(), OUT_API (+5 more)

### Community 67 - "AdminBotService"
Cohesion: 0.18
Nodes (4): AdminBotService, sha(), atTehran(), tehran()

### Community 68 - "CustomerShell.tsx"
Cohesion: 0.07
Nodes (55): Quick Facts, ۲. مسیر مشتری (چهار مرحله), ۲.۲ مرحلهٔ ۲: `/taste` (اندازه و حال‌وهوا), ۲.۵ حساب و ثبت‌نام (در سراسر مسیر), ۲.۶ چت مشتری (در همهٔ صفحه‌ها), ۲.۷ پیش‌فاکتور عمومی (`/q/:token`), 2026-10-22: Customer journey redesign and richer sign-up (v1.18.0), 2026-10-25: Bug and quality pass before the room studio (v1.19.0) (+47 more)

### Community 69 - "compilerOptions"
Cohesion: 0.10
Nodes (20): compilerOptions, allowArbitraryExtensions, allowImportingTsExtensions, erasableSyntaxOnly, jsx, lib, module, moduleDetection (+12 more)

### Community 70 - "SettingsService"
Cohesion: 0.09
Nodes (16): Checking it live, Errors and what happens, How the connection is used, Models (Oct 2026, from OpenRouter's live list), OpenRouter: the only AI connection, Settings and old data, Structure (`yaprak-api/src/openrouter/`), Time budget and retries (Iranian server) (+8 more)

### Community 71 - "customers.ts"
Cohesion: 0.07
Nodes (54): availableSlots(), instantOf(), isFree(), minuteOf(), pad(), SlotDay, timeText(), BookingStatus (+46 more)

### Community 72 - "2026-11-04: Speed, installable app (PWA), visual fixes (v1.26.3)"
Cohesion: 0.50
Nodes (4): 2026-11-04: Speed, installable app (PWA), visual fixes (v1.26.3), Installable app (PWA), Tests, Visual fixes

### Community 73 - "api"
Cohesion: 0.12
Nodes (17): build, env_file, environment, restart, volumes, context, dockerfile, CORS_ORIGIN (+9 more)

### Community 74 - "catalogHttp.ts"
Cohesion: 0.16
Nodes (18): isServerFile(), publicCatalog, readAdminCategory(), readCollection(), readFabric(), readProduct(), readShopCategory(), showUrl() (+10 more)

### Community 75 - "compilerOptions"
Cohesion: 0.12
Nodes (16): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, lib, module, moduleDetection, noEmit, noFallthroughCasesInSwitch (+8 more)

### Community 76 - "۴. مدیر یاپراک: «هر کاری در ۳۰ ثانیه»"
Cohesion: 0.50
Nodes (4): ۴. مدیر یاپراک: «هر کاری در ۳۰ ثانیه», ۴.۱ تصویر کاربر, ۴.۲ کارهای پرتکرار، وضع فعلی و هدف, ۴.۳ آنچه مدیر لازم دارد و نداریم

### Community 77 - "compilerOptions"
Cohesion: 0.12
Nodes (15): compilerOptions, esModuleInterop, lib, module, moduleResolution, noEmit, noFallthroughCasesInSwitch, noUnusedLocals (+7 more)

### Community 78 - "lib/jalali.ts"
Cohesion: 0.20
Nodes (22): BREAKS, d2g(), d2j(), div(), formatJalali(), fromJalali(), g2d(), isJalaliLeap() (+14 more)

### Community 79 - "chart.tsx"
Cohesion: 0.18
Nodes (14): recharts, recharts@^3.8.0, ChartConfig, ChartContainer(), ChartContext, ChartContextProps, ChartLegendContent(), ChartStyle() (+6 more)

### Community 80 - "messaging.service.ts"
Cohesion: 0.14
Nodes (12): BotLinkCard(), BotLinkCardProps, Qr(), useBotLink(), BotIdentity, BotLink, BotStatus, EMPTY (+4 more)

### Community 81 - "zarinpal.ts"
Cohesion: 0.21
Nodes (6): Fetch, MESSAGES, PayError, PaymentRequest, PaymentVerified, ZarinpalGateway

### Community 82 - "compilerOptions"
Cohesion: 0.14
Nodes (13): compilerOptions, esModuleInterop, lib, module, moduleResolution, noEmit, noUnusedLocals, noUnusedParameters (+5 more)

### Community 83 - "step-trial.ts"
Cohesion: 0.08
Nodes (24): sharp, at, client, config, args, body, CLIENT, config (+16 more)

### Community 84 - "adminAudit.service.ts"
Cohesion: 0.17
Nodes (6): AuditRow, http, IAdminAuditService, offline, PermissionMatrix, PromptVersionRow

### Community 85 - "adminMessaging.service.ts"
Cohesion: 0.17
Nodes (6): adminMessagingService, ChannelPatch, ChannelView, http, IAdminMessagingService, offline

### Community 86 - "adminSettings.service.ts"
Cohesion: 0.07
Nodes (19): AssistantConfig, AssistantView, AuthSettings, ChatModelOption, ConnectivityReport, http, IAdminSettingsService, ImageModelLive (+11 more)

### Community 87 - "ConversationService"
Cohesion: 0.18
Nodes (6): Conversations, assistant and inbox (v0.5.0), ConversationService, iso(), AssistantMemory, ChatMessageRecord, Conversation

### Community 88 - "IAdminTeamService"
Cohesion: 0.10
Nodes (9): Props, Props, http, IAdminTeamService, NewMember, offline, TeamAccount, AuthState (+1 more)

### Community 91 - "whatsapp.service.ts"
Cohesion: 0.13
Nodes (5): http, IWhatsAppService, offline, WaGatewayStatus, WaStatus

### Community 92 - "tokens.ts"
Cohesion: 0.22
Nodes (8): colors, glass, motion, radii, responsive, shadows, spacing, typography

### Community 93 - "yaprak.sh"
Cohesion: 0.68
Nodes (7): backup(), dc(), deploy(), healthy(), latest_tag(), log(), yaprak.sh script

### Community 95 - ".oxlintrc.json"
Cohesion: 0.33
Nodes (5): plugins, rules, react/only-export-components, react/rules-of-hooks, $schema

### Community 96 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, dev, lint, preview, test

### Community 97 - "sw.js"
Cohesion: 0.47
Nodes (4): cacheFirst(), KEEP, staleWhileRevalidate(), trim()

### Community 98 - "yaprak-studio/tsconfig.json"
Cohesion: 0.40
Nodes (4): compilerOptions, paths, files, references

### Community 99 - "setup.sh"
Cohesion: 0.67
Nodes (3): DEBIAN_FRONTEND, say(), setup.sh script

### Community 100 - "LoginPage.tsx"
Cohesion: 0.14
Nodes (15): ۳.۱ ورود و دسترسی, @testing-library/react, RequireAuth(), Alert(), AlertAction(), AlertDescription(), AlertTitle(), alertVariants (+7 more)

### Community 103 - "BotApi"
Cohesion: 0.14
Nodes (7): BotApi, BotApiError, BotMessage, Button, DEFAULT_BASE, keyboard(), Reply

### Community 104 - "YAPRAK AI Studio — Project Context for Claude"
Cohesion: 0.09
Nodes (21): 1. Service-Based Contracts, 2. Mock-First, Type-Safe, 3. Component Discipline, 4. RTL-First, Not Mirrored, 5. Design System Enforcement, Add a New Feature, Add a New Page, Architecture Principles (+13 more)

### Community 105 - ".handle"
Cohesion: 0.37
Nodes (4): BotChannel, BotUpdate, chunks(), iso()

### Community 107 - "یاپراک گالری: فلوی کامل اپ (نسخهٔ فعلی برانچ، بعد از v1.26.4)"
Cohesion: 0.12
Nodes (16): سرور (`yaprak-api/src`), مسیر مشتری, مشترک, نقشهٔ مسیرها, پنل مدیر, یاپراک گالری: فلوی کامل اپ (نسخهٔ فعلی برانچ، بعد از v1.26.4), ۱. نقشهٔ کلی, ۴. فلوی هوش مصنوعی (از ساخت تا عکس) (+8 more)

### Community 108 - "یاپراک استودیو ۲ — ممیزی و نقشهٔ راه بازطراحی (موبایل‌اول، بعد دسکتاپ)"
Cohesion: 0.12
Nodes (15): پیوست الف: قدم‌های فوری قبل از شروع V2, پیوست ب: روش بازتولید این ممیزی, یاپراک استودیو ۲ — ممیزی و نقشهٔ راه بازطراحی (موبایل‌اول، بعد دسکتاپ), ۰. خلاصهٔ مدیریتی, ۱۰. ریسک‌ها, ۱۱. تصمیم‌هایی که از شما لازم است, ۳. مخاطب: نسل Z ایرانی (۱۸ تا ۲۸ سال), ۳.۱ تصویر مخاطب (+7 more)

### Community 109 - "ChatPanel.tsx"
Cohesion: 0.12
Nodes (21): ButtonProps, Size, SIZE, Variant, VARIANT, Body(), BodyLg(), Caption() (+13 more)

### Community 111 - "upload.service.ts"
Cohesion: 0.18
Nodes (9): ACCEPTED_TYPES, httpUploadService, IUploadService, MAX_UPLOAD_BYTES, mockUploadService, UploadedImage, UploadError, UploadOptions (+1 more)

### Community 112 - "YAPRAK AI Studio — Phase 1A Status"
Cohesion: 0.17
Nodes (11): Checkpoint 1A-1: Project Init, Checkpoint 1A-2: Font System & Design Tokens (Partial), Checkpoint 1A-3: Folder Structure, ✅ Completed, 🎯 Definition of Done for Phase 1A, 📝 Design System Validation Checklist, 💾 Files Ready to Create, 🚀 Next Immediate Steps (Order of Priority) (+3 more)

### Community 113 - "ops.service.ts"
Cohesion: 0.19
Nodes (9): http, IOpsService, sample, CatalogHealth, HealthIssue, OpsInbox, OpsItem, OpsKind (+1 more)

### Community 114 - "Image Generation: Architecture, API, Prompts"
Cohesion: 0.14
Nodes (13): 1. Pipeline, 2. Job lifecycle, 3. HTTP API (v1), 4. Providers, 5. Prompt design (`src/generation/prompts.ts`, `PROMPT_VERSION = "v1.0.0"`), 6. Safety, privacy, cost, 7. Evaluation checklist for prompt changes, 8. Files (+5 more)

### Community 116 - "برنامهٔ اصلاح بر پایهٔ ممیزی مسیر کاربر و پنل ادمین (۲۳ مهر ۱۴۰۵)"
Cohesion: 0.17
Nodes (11): آنچه فقط از دست شما برمی‌آید, برنامهٔ اصلاح بر پایهٔ ممیزی مسیر کاربر و پنل ادمین (۲۳ مهر ۱۴۰۵), موج ۰ — انجام شد, موج ۱ — تثبیت (۳ تا ۵ روز), موج ۲ — تبدیل‌پذیری (۱ تا ۲ هفته), موج ۳ — تجاری کامل (۲ تا ۴ هفته), ۱. نتیجهٔ راستی‌آزمایی, ۲. ترتیب کار (+3 more)

### Community 118 - "CatalogBrowser.tsx"
Cohesion: 0.08
Nodes (66): ۲.۳ مرحلهٔ ۳: `/studio` (انتخاب و ساخت), ۲.۴ مرحلهٔ ۴: `/result` (نتیجه), Customer accounts, edit flow, chat + voice (done), Body(), CatalogBrowser(), CatalogBrowserProps, Look, FabricsList() (+58 more)

### Community 119 - "فهرست کار (به ترتیب اولویت)"
Cohesion: 0.18
Nodes (10): الف. سیستم طراحی «برگ» (اول این), ب. موبایل مشتری, بریف فیگما برای عرفان — یاپراک گالری V2, ت. دسکتاپ (بعد از موبایل), ث. دارایی‌های برند و اشتراک, خروجی, فهرست کار (به ترتیب اولویت), قواعد ثابت (برای همهٔ فریم‌ها) (+2 more)

### Community 122 - "۶. سیستم طراحی V2 («برگ»): مشخصات"
Cohesion: 0.50
Nodes (4): ۶. سیستم طراحی V2 («برگ»): مشخصات, ۶.۱ معماری توکن (یک منبع حقیقت), ۶.۲ مقیاس‌ها, ۶.۵ ابزار

### Community 123 - "۸. نقشهٔ راه (۱۰ تا ۱۲ هفته)"
Cohesion: 0.25
Nodes (8): جدول زمانی خلاصه, فاز ۰: کشف و تصمیم (هفتهٔ ۱), فاز ۱: بنیاد سیستم طراحی «برگ» (هفته‌های ۲ و ۳), فاز ۲: موبایل مشتری (هفته‌های ۴ تا ۶), فاز ۳: موبایل مدیر (هفته‌های ۶ تا ۸), فاز ۴: دسکتاپ (هفته‌های ۸ تا ۱۰), فاز ۵: کیفیت، آزمون و عرضه (هفته‌های ۱۰ تا ۱۲), ۸. نقشهٔ راه (۱۰ تا ۱۲ هفته)

### Community 124 - "blockDocx"
Cohesion: 0.25
Nodes (11): allB(), blockDocx(), border(), callout(), cell(), gap(), item(), para() (+3 more)

### Community 125 - "fa"
Cohesion: 0.57
Nodes (7): blockHtml(), diagramSvg(), esc(), fa(), htmlDoc(), inl(), tokenize()

### Community 126 - "2026-10-28: Manager assistant: memory, reminders, morning report, notices, WhatsApp, cheaper models (v1.23.0)"
Cohesion: 0.29
Nodes (7): 2026-10-28: Manager assistant: memory, reminders, morning report, notices, WhatsApp, cheaper models (v1.23.0), Daily report and notices, Memory and reminders, Models, New tools, Panel, Tests

### Community 127 - "RoomSizer.tsx"
Cohesion: 0.16
Nodes (14): JalaliDateField(), Place, Select(), FloorPlan(), RoomSizer(), IRAN_PROVINCES, JALALI_MONTHS, comfortableSofa() (+6 more)

### Community 128 - "2026-11-02: Three-step journey, UI audit fixes, invoices, team-started chats (v1.25.0)"
Cohesion: 0.29
Nodes (7): 2026-11-02: Three-step journey, UI audit fixes, invoices, team-started chats (v1.25.0), Audit of the customer side (Playwright, six viewport sizes from 360 to 1920), Conversations, Customer journey, Left out on purpose, Quotes and invoices, Tests

### Community 130 - "Deploying YAPRAK AI Studio"
Cohesion: 0.33
Nodes (5): Bale bot (Admin > Settings > Bots), Deploying YAPRAK AI Studio, Option A: one container (Runflare and other Dockerfile-based hosts), Option B: two containers with docker compose, Option C: ArvanCloud Abrak (one Ubuntu server, self-updating)

### Community 131 - "staffPreview.service.ts"
Cohesion: 0.22
Nodes (4): http, IStaffPreviewService, StaffPreviewJob, staffPreviewService

### Community 132 - "2026-10-28: Manager's AI assistant on Telegram and Bale (v1.22.0)"
Cohesion: 0.40
Nodes (5): 2026-10-28: Manager's AI assistant on Telegram and Bale (v1.22.0), How it works, Open, Tests, What it is

### Community 134 - "LegalPage.tsx"
Cohesion: 0.19
Nodes (8): PageHeading(), PageHeadingProps, Body(), Legal, LegalPage(), PrivacyPage(), TermsPage(), IAiSystemService

### Community 135 - "numberWords.ts"
Cohesion: 0.28
Nodes (7): below1000(), HUNDREDS, numberToWords(), ONES, SCALES, TEENS, TENS

### Community 136 - "۳. پنل مدیریت"
Cohesion: 0.25
Nodes (8): ۳. پنل مدیریت, ۳.۱۰ دستیار هوشمند مدیر (`/admin/assistant`), ۳.۱۱ تنظیمات (`/admin/settings`), ۳.۱۲ سلامت، حساب و لاگ, ۳.۲ داشبورد (`/admin`), ۳.۶ رزرو مشاوره (`/admin/bookings`), ۳.۸ پروژه‌های طراحی (`/admin/projects`), ۳.۹ استودیوی چیدمان (`/admin/studio`، `/admin/studio/:id`)

### Community 137 - "withRetry"
Cohesion: 0.29
Nodes (6): 2026-10-30: Unstable AI on the Arvan server: relay, retries, lighter requests, connection test (v1.24.0), Changes, Tests, failureText(), withRetry(), fn()

### Community 139 - "yaprak-wa — درگاه واتس‌اپ"
Cohesion: 0.40
Nodes (4): yaprak-wa — درگاه واتس‌اپ, راه‌اندازی, قواعد ارسال (در سرور اعمال می‌شود، نه اینجا), نکته

### Community 141 - "React + TypeScript + Vite"
Cohesion: 0.50
Nodes (3): Expanding the Oxlint configuration, React Compiler, React + TypeScript + Vite

### Community 147 - "پیش‌فاکتور یاپراک"
Cohesion: 0.40
Nodes (4): برای توسعه‌دهنده, برای تیم فروش, نقش‌ها, پیش‌فاکتور یاپراک

### Community 148 - "Quotes (پیش‌فاکتور) — work checkpoint"
Cohesion: 0.40
Nodes (4): Decisions (defaults), Quotes (پیش‌فاکتور) — work checkpoint, Rules, Status

## Knowledge Gaps
- **2 isolated node(s):** `DEBIAN_FRONTEND`, `RFC-4180`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1242 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **8 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `cn` to `LegalPage.tsx`, `Button`, `App Routing`, `QuoteEditor.tsx`, `motion.ts`, `toFa`, `StudioEditorPage.tsx`, `ProfileRefine.tsx`, `Input`, `ProductSheet.tsx`, `command.tsx`, `sidebar.tsx`, `Build Tooling`, `types/models.ts`, `Frontend Libraries`, `Product`, `quote.ts`, `api.ts`, `Input`, `ChoiceChips.tsx`, `StudioCanvas.tsx`, `ThreadView.tsx`, `FabricsTab.tsx`, `CustomerShell.tsx`, `chart.tsx`, `messaging.service.ts`, `whatsapp.service.ts`, `LoginPage.tsx`, `ChatPanel.tsx`, `CatalogBrowser.tsx`, `RoomSizer.tsx`?**
  _High betweenness centrality (0.080) - this node is a cross-community bridge._
- **What connects `DEBIAN_FRONTEND`, `RFC-4180` to the rest of the system?**
  _2 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `cn` be split into smaller, more focused modules?**
  _Cohesion score 0.048750194069243906 - nodes in this community are weakly interconnected._
- **Why does `cn()` connect `cn` to `Button`, `motion.ts`, `toFa`, `ProfileRefine.tsx`, `Input`, `ProductSheet.tsx`, `command.tsx`, `sidebar.tsx`, `Product`, `quote.ts`, `Input`, `ChoiceChips.tsx`, `ThreadView.tsx`, `FabricsTab.tsx`, `CustomerShell.tsx`, `chart.tsx`, `messaging.service.ts`, `LoginPage.tsx`, `YAPRAK AI Studio — Project Context for Claude`, `ChatPanel.tsx`, `CatalogBrowser.tsx`, `RoomSizer.tsx`?**
  _High betweenness centrality (0.067) - this node is a cross-community bridge._
- **Should `API Config & DB` be split into smaller, more focused modules?**
  _Cohesion score 0.04677623261694058 - nodes in this community are weakly interconnected._
- **Why does `۶. سیستم طراحی V2 («برگ»): مشخصات` connect `۶. سیستم طراحی V2 («برگ»): مشخصات` to `blockDocx`, `یاپراک استودیو ۲ — ممیزی و نقشهٔ راه بازطراحی (موبایل‌اول، بعد دسکتاپ)`, `Input`?**
  _High betweenness centrality (0.039) - this node is a cross-community bridge._
- **Should `server.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06270996640537514 - nodes in this community are weakly interconnected._