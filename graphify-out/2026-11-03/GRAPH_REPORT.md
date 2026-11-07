# Graph Report - yaprak-ai  (2026-11-03)

## Corpus Check
- Large corpus: 752 files · ~690,850 words. Semantic extraction will be expensive (many Claude tokens). Consider running on a subfolder.

## Summary
- 3462 nodes · 13280 edges · 102 communities (95 shown, 7 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 93 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- UI Kit Primitives
- API Config & DB
- Fastify Server & Audit
- Bot Agent LLM
- Admin Bot Types
- Errors & Jalali Utils
- Admin Page & AI Settings
- Customer Dialogs & Previews
- App Routing
- Page Layout & Motion
- Auth Guard & Admin Data
- Assistant Bot Settings
- Search Palette & Alerts
- Image Relay & OpenRouter
- Bale Adapter
- Generation Providers
- API Client
- Journey Mock Data
- Assistant Catalog & Memory
- Generation Guidance
- Quotes Service
- Handoff Filters
- Reminders UI
- SMS Auth Settings
- Assistant Settings
- Catalog Browser Studio
- Generation Stages
- Admin Layout & Nav
- CRM Utils
- Build Tooling
- Agent Tools
- Catalog Quick Look
- Catalog Mock Data
- Frontend Libraries
- Funnel Logic
- Scheduling Slots
- Customer Quotes UI
- Defaults & Chat Models
- Docx Build Script
- Fastify Plugins
- Community 40
- Community 41
- Community 42
- Community 43
- Community 44
- Community 45
- Community 46
- Community 47
- Community 48
- Community 49
- Community 50
- Community 51
- Community 52
- Community 53
- Community 54
- Community 55
- Community 56
- Community 57
- Community 58
- Community 59
- Community 60
- Community 61
- Community 62
- Community 63
- Community 64
- Community 65
- Community 66
- Community 67
- Community 68
- Community 69
- Community 70
- Community 71
- Community 72
- Community 73
- Community 74
- Community 75
- Community 76
- Community 77
- Community 78
- Community 79
- Community 80
- Community 81
- Community 82
- Community 83
- Community 84
- Community 85
- Community 86
- Community 87
- Community 88
- Community 89
- Community 90
- Community 91
- Community 92
- Community 93
- Community 94
- Community 95
- Community 96
- Community 97
- Community 98
- Community 99

## God Nodes (most connected - your core abstractions)
1. `cn()` - 363 edges
2. `toFa()` - 199 edges
3. `Button()` - 186 edges
4. `react` - 165 edges
5. `lucide-react` - 132 edges
6. `Spinner()` - 99 edges
7. `Skeleton()` - 93 edges
8. `Input()` - 87 edges
9. `Field()` - 85 edges
10. `FieldLabel()` - 85 edges

## Surprising Connections (you probably didn't know these)
- `runReminders()` --indirect_call--> `maskMobile()`  [INFERRED]
  yaprak-api/src/quotes/schedule.ts → yaprak-api/src/sms/mobile.ts
- `StudioPromptInput` --references--> `StudioJobInfo`  [EXTRACTED]
  yaprak-api/src/studio/prompt.ts → yaprak-api/src/studio/types.ts
- `setup()` --calls--> `Gateway`  [EXTRACTED]
  yaprak-api/test/whatsapp-gateway.test.ts → yaprak-wa/src/gateway.ts
- `Props` --references--> `CrmCustomer`  [EXTRACTED]
  yaprak-studio/src/components/Admin/crm/SendSmsDialog.tsx → yaprak-studio/src/types/admin.ts
- `Props` --references--> `Stage`  [EXTRACTED]
  yaprak-studio/src/components/Admin/crm/StageStepper.tsx → yaprak-studio/src/types/admin.ts

## Import Cycles
- None detected.

## Communities (102 total, 7 thin omitted)

### Community 0 - "UI Kit Primitives"
Cohesion: 0.06
Nodes (62): class-variance-authority, lucide-react, radix-ui, react, sonner, Toggle(), errorText(), Toggle() (+54 more)

### Community 1 - "API Config & DB"
Cohesion: 0.05
Nodes (60): DEFAULT_ASSISTANT, loadConfig(), createDb(), empty(), DEFAULT_TEMPLATE, MockMessage, MockSms, adminHeaders() (+52 more)

### Community 2 - "Fastify Server & Audit"
Cohesion: 0.07
Nodes (77): fastify, auditHook(), describeChange(), isQuiet(), QUIET, recordAudit(), Rule, RULES (+69 more)

### Community 3 - "Bot Agent LLM"
Cohesion: 0.06
Nodes (38): AgentLlm, systemPrompt(), BotApi, BotApiError, BotApiOptions, BotChannel, BotMessage, BotUpdate (+30 more)

### Community 4 - "Admin Bot Types"
Cohesion: 0.05
Nodes (73): AdminBotCode, AdminBotLink, AdminBotMemory, AdminBotPending, AdminBotReminder, AdminBotThread, PromptInput, AuditEntry (+65 more)

### Community 5 - "Errors & Jalali Utils"
Cohesion: 0.07
Nodes (83): faMoment(), AppError, conflict(), forbidden(), formatJalali(), jalaliOf(), addManualPayment(), assertPayable() (+75 more)

### Community 6 - "Admin Page & AI Settings"
Cohesion: 0.11
Nodes (72): AdminPage(), AdminPageProps, AiSettings(), PROVIDER_LABEL, Row(), STATUS, AiStatsCard(), RANGES (+64 more)

### Community 7 - "Customer Dialogs & Previews"
Cohesion: 0.10
Nodes (65): NewCustomerDialog(), schema, SOURCES, Frame(), PreviewGallery(), STATUS, Props, SendSmsDialog() (+57 more)

### Community 8 - "App Routing"
Cohesion: 0.05
Nodes (51): AccountPage, AdminAccountPage, AdminStudioPage, App(), AssistantPage, BookingsPage, CollectionsPage, ConversationsPage (+43 more)

### Community 9 - "Page Layout & Motion"
Cohesion: 0.08
Nodes (42): gsap, Button(), PageHeading(), PageHeadingProps, CinemaHero(), LINES, SCENES, Eyebrow() (+34 more)

### Community 10 - "Auth Guard & Admin Data"
Cohesion: 0.05
Nodes (48): @testing-library/react, RequireAuth(), Props, Props, activities, adminNotifications, adminProjects, adminUsers (+40 more)

### Community 11 - "Assistant Bot Settings"
Cohesion: 0.10
Nodes (55): BotCard(), errorText(), FATHER, NAME, REPEAT_FA, when(), canon(), CategorySheet() (+47 more)

### Community 12 - "Search Palette & Alerts"
Cohesion: 0.06
Nodes (56): SearchPalette(), Alert(), AlertAction(), AlertTitle(), alertVariants, AlertDialogMedia(), AvatarBadge(), AvatarGroup() (+48 more)

### Community 13 - "Image Relay & OpenRouter"
Cohesion: 0.06
Nodes (36): sharp, at, client, config, RELAY_WORKER, ChatError, ChatRequest, KIND_TO_CODE (+28 more)

### Community 14 - "Bale Adapter"
Cohesion: 0.09
Nodes (11): BaleAdapter, markup(), iso(), MessagingService, sha(), BotUpdate, ChannelAdapter, ChannelId (+3 more)

### Community 15 - "Generation Providers"
Cohesion: 0.07
Nodes (30): ImageRole, MockProvider, sleep(), ImageProvider, ProviderError, ProviderErrorCode, ProviderImage, ProviderRequest (+22 more)

### Community 16 - "API Client"
Cohesion: 0.05
Nodes (35): ApiError, apiFetch(), apiUrl(), BASE, clientId(), FetchOptions, uuid(), AiJobRow (+27 more)

### Community 17 - "Journey Mock Data"
Cohesion: 0.06
Nodes (32): initialChat, mockRecentProjects, mockSampleRooms, afterBuild(), FALLBACK_ROOM, GenerateInput, assistantService, IAssistantService (+24 more)

### Community 18 - "Assistant Catalog & Memory"
Cohesion: 0.08
Nodes (37): catalogDigest(), collect(), Out, updateMemory(), buildAssistantPrompt(), bullets(), ChatContext, LENGTH (+29 more)

### Community 19 - "Generation Guidance"
Cohesion: 0.08
Nodes (44): effectiveDimensions(), fillCategoryText(), ResolvedGuidance, ResolvedPolicy, GenerationSnapshot, RoomProfileHint, analyzeRoom(), clean() (+36 more)

### Community 20 - "Quotes Service"
Cohesion: 0.07
Nodes (25): Props, http, IQuotesService, offline, PublicQuote, ScheduleInput, ScheduleSendResult, ShareChannel (+17 more)

### Community 21 - "Handoff Filters"
Cohesion: 0.13
Nodes (12): MarkerFilter, matchHandoffKeyword(), normalizeFa(), tehran, WEEKDAY, withinHours(), HANDOFF_MARKER, ConversationService (+4 more)

### Community 22 - "Reminders UI"
Cohesion: 0.12
Nodes (36): UserMenu(), errorText(), RemindersCard(), ReminderSettingsDialog(), TONE, InstallAppMenuItem(), AccountMenu(), AccountMenuProps (+28 more)

### Community 23 - "SMS Auth Settings"
Cohesion: 0.10
Nodes (39): ListEditor(), AuthSmsSettings(), errorText(), KIND, NumberField(), Result(), Toggle(), when (+31 more)

### Community 24 - "Assistant Settings"
Cohesion: 0.20
Nodes (34): AssistantSettings(), DAYS, errorText(), LENGTHS, same(), DiscardDialog(), FabricSheet(), Scale (+26 more)

### Community 25 - "Catalog Browser Studio"
Cohesion: 0.12
Nodes (33): CatalogBrowser(), StudioFabricPanel(), useCatalogBrowse(), CompareSlider(), GenerationOverlay(), RefineDialog(), RefineDraft, TABS (+25 more)

### Community 26 - "Generation Stages"
Cohesion: 0.08
Nodes (25): CreateGeneration, GenerationStage, RoomScene, FAILURE_MESSAGES, failureMessage(), allocateReferences(), BACKOFF_MS, JobService (+17 more)

### Community 27 - "Admin Layout & Nav"
Cohesion: 0.10
Nodes (38): AdminLayout(), AppSidebar(), BrandLink(), initials(), NAV, Topbar(), SidebarContent(), SidebarContext (+30 more)

### Community 28 - "CRM Utils"
Cohesion: 0.11
Nodes (32): date, dateFa(), dateTime, dateTimeFa(), TINTS, CustomerCard(), CustomerList(), CustomerPanel() (+24 more)

### Community 29 - "Build Tooling"
Cohesion: 0.07
Nodes (40): autoprefixer, jsdom, oxlint, postcss, shadcn, tailwindcss, @tailwindcss/postcss, @testing-library/jest-dom (+32 more)

### Community 30 - "Agent Tools"
Cohesion: 0.06
Nodes (23): AgentTurn, ProposedChange, runAgent(), asText(), BotLocal, customerName(), F, findFabric() (+15 more)

### Community 31 - "Catalog Quick Look"
Cohesion: 0.13
Nodes (33): Props, Body(), Look, FabricLookProps, FabricQuickLook(), Frame(), SofaLookProps, SofaQuickLook() (+25 more)

### Community 32 - "Catalog Mock Data"
Cohesion: 0.06
Nodes (34): catalogDb, mockCollections, mockFabrics, now, mockProducts, now, Row, DEFAULT_PROFILE (+26 more)

### Community 33 - "Frontend Libraries"
Cohesion: 0.05
Nodes (39): axios, clsx, cmdk, cn, @gsap/react, next-themes, qrcode-generator, react-dom (+31 more)

### Community 34 - "Funnel Logic"
Cohesion: 0.11
Nodes (34): AssistantSettings, FUNNEL_STEPS, funnelMembers(), FunnelStep, funnelSummary(), isFunnelStep(), dayIndex(), Hours (+26 more)

### Community 35 - "Scheduling Slots"
Cohesion: 0.11
Nodes (33): availableSlots(), instantOf(), isFree(), minuteOf(), pad(), SlotDay, timeText(), BookingStatus (+25 more)

### Community 36 - "Customer Quotes UI"
Cohesion: 0.16
Nodes (30): FitSheet(), QuoteList(), printQuote(), QuotePrintCopy(), QuoteSheet(), Fact(), Parties(), Row() (+22 more)

### Community 37 - "Defaults & Chat Models"
Cohesion: 0.09
Nodes (33): DEFAULT_PRIVACY, DEFAULT_TERMS, CHAT_MODEL_IDS, CHAT_MODELS, ChatModelEntry, DEFAULT_ANALYSIS_MODEL, DEFAULT_CHAT_FALLBACK, DEFAULT_CHAT_MODEL (+25 more)

### Community 38 - "Docx Build Script"
Cohesion: 0.11
Nodes (30): allB(), blockDocx(), blockHtml(), border(), CALL, callout(), calloutIcon, cell() (+22 more)

### Community 39 - "Fastify Plugins"
Cohesion: 0.07
Nodes (34): @fastify/cors, @fastify/jwt, @fastify/rate-limit, @fastify/static, dependencies, fastify@^5.12.5, @fastify/cors@^11.3.0, @fastify/jwt@^10.2.2 (+26 more)

### Community 40 - "Community 40"
Cohesion: 0.06
Nodes (33): build, env_file, environment, healthcheck, image, logging, restart, volumes (+25 more)

### Community 41 - "Community 41"
Cohesion: 0.11
Nodes (26): ageOf(), AuthBody(), CodeBoxes(), Errors, FALLBACK, FieldKey, Mode, JalaliDateField() (+18 more)

### Community 42 - "Community 42"
Cohesion: 0.07
Nodes (21): ROLE, ERRORS, readSpeak(), Recognition, RecognitionCtor, recognitionCtor(), RecognitionEvent, RecognitionResult (+13 more)

### Community 43 - "Community 43"
Cohesion: 0.08
Nodes (26): CategoryAi, CategoryAiSchema, CategoryInput, CategoryInputSchema, CategorySchema, EXISTING_POLICIES, ExistingPolicy, guessCategoryId() (+18 more)

### Community 44 - "Community 44"
Cohesion: 0.15
Nodes (28): NotificationsPopover(), avatarTint(), clock(), dayFmt, dayKey(), dayLabel(), displayName(), minutesText() (+20 more)

### Community 45 - "Community 45"
Cohesion: 0.12
Nodes (17): @fastify/multipart, AdminBotDeps, Config, schema, config, storage, MAX_UPLOAD_BYTES, AdapterFactory (+9 more)

### Community 46 - "Community 46"
Cohesion: 0.08
Nodes (17): AdminBooking, BookingPatch, BookingStatus, http, IBookingsService, MyBooking, offline, SlotDay (+9 more)

### Community 47 - "Community 47"
Cohesion: 0.09
Nodes (15): Row, CategorySheetProps, Props, Props, PlacedItem, ItemsProps, FabricTileProps, RefineDialogProps (+7 more)

### Community 48 - "Community 48"
Cohesion: 0.12
Nodes (24): Block, footprint(), Part, proxyBlocks(), seat(), sizeOf(), turnToCamera(), TYPICAL (+16 more)

### Community 49 - "Community 49"
Cohesion: 0.11
Nodes (15): zustand, Props, CustomerCardProps, Props, crmService, db, http, ICrmService (+7 more)

### Community 50 - "Community 50"
Cohesion: 0.11
Nodes (9): DynamicSms, OtpDeps, ApiBody, SmsIrOptions, SmsIrProvider, BulkResult, SmsError, SmsErrorCode (+1 more)

### Community 51 - "Community 51"
Cohesion: 0.12
Nodes (13): Props, Props, Props, conversationService, http, IConversationService, offline, AssistantMemoryView (+5 more)

### Community 52 - "Community 52"
Cohesion: 0.16
Nodes (25): FabricsFilters(), FabricsList(), ListProps, Shared, thumbOf(), FabricTile(), originOf(), channel() (+17 more)

### Community 53 - "Community 53"
Cohesion: 0.10
Nodes (17): guessCategoryId(), OFFLINE_CATEGORIES, pickableCategories(), productsInCategory(), subtreeIds(), LIGHT_LEVELS, ROOM_TYPES, STYLES (+9 more)

### Community 54 - "Community 54"
Cohesion: 0.10
Nodes (23): RFC-4180, autoSku(), ALIASES, CATEGORY, ImportField, ImportRow, norm(), parseProductCsv() (+15 more)

### Community 55 - "Community 55"
Cohesion: 0.08
Nodes (25): runs-on, steps, jobs, build, name, on, push, workflow_dispatch (+17 more)

### Community 56 - "Community 56"
Cohesion: 0.13
Nodes (9): setup(), createOpenWaClient(), DeliverError, Gateway, GatewayDeps, GatewayState, Outgoing, WaClient (+1 more)

### Community 57 - "Community 57"
Cohesion: 0.22
Nodes (20): react-router-dom, CrmStats(), ChatDock(), DockPanel(), Sheet(), SheetContent(), SheetDescription(), SheetHeader() (+12 more)

### Community 58 - "Community 58"
Cohesion: 0.12
Nodes (9): DEFAULT_WA_CONFIG(), GatewayState, GatewayStatus, MAX_ATTEMPTS, sha(), WaKind, WaStatus, WhatsAppService (+1 more)

### Community 59 - "Community 59"
Cohesion: 0.12
Nodes (21): ButtonProps, Size, SIZE, Variant, VARIANT, Body(), BodyLg(), Caption() (+13 more)

### Community 60 - "Community 60"
Cohesion: 0.10
Nodes (22): Props, CameraProps, RenderProps, DEFAULT_CAMERA, GuideMethod, http, MASK_COLORS, MAX_ITEMS (+14 more)

### Community 61 - "Community 61"
Cohesion: 0.14
Nodes (21): ChoiceChips(), Block(), BUDGETS, COLOR_PREFS, DISLIKES, ProfileRefine(), ProfileRefineProps, REPLACES (+13 more)

### Community 62 - "Community 62"
Cohesion: 0.13
Nodes (19): AdminRole, AREAS, canAccess(), permissionMatrix(), ROLE_LABEL, Rule, RULES, WRITE (+11 more)

### Community 63 - "Community 63"
Cohesion: 0.19
Nodes (20): nameFromFile(), PhotoItem, ProductImportDialog(), wrapDeg(), CameraPanel(), Row(), Tabs(), TabsContent() (+12 more)

### Community 64 - "Community 64"
Cohesion: 0.14
Nodes (20): CatalogBrowserProps, ProfileArg, FabricProps, Row(), SofaProps, StudioSofaPanel(), Summary(), BrowseTab (+12 more)

### Community 65 - "Community 65"
Cohesion: 0.09
Nodes (21): aliases, components, hooks, lib, ui, utils, iconLibrary, menuAccent (+13 more)

### Community 66 - "Community 66"
Cohesion: 0.12
Nodes (20): @open-wa/wa-automate, dependencies, @open-wa/wa-automate@^4.76.0, devDependencies, tsx@^4.23.15, @types/node@^26.6.4, typescript@^7.0.2, vitest@^5.0.3 (+12 more)

### Community 67 - "Community 67"
Cohesion: 0.23
Nodes (15): Logo(), AuthDialog(), useUnreadChat(), ChatButton(), CustomerShell(), CustomerShellProps, QuotaPill(), JOURNEY_STEPS (+7 more)

### Community 68 - "Community 68"
Cohesion: 0.11
Nodes (12): AuthConfig, AuthResult, CodeRequest, CodeSent, http, ICustomerAuthService, offline, ProfilePatch (+4 more)

### Community 69 - "Community 69"
Cohesion: 0.10
Nodes (20): compilerOptions, allowArbitraryExtensions, allowImportingTsExtensions, erasableSyntaxOnly, jsx, lib, module, moduleDetection (+12 more)

### Community 70 - "Community 70"
Cohesion: 0.19
Nodes (4): promptVersionFor(), DynamicChat, mask(), SettingsService

### Community 71 - "Community 71"
Cohesion: 0.25
Nodes (16): BREAKS, d2g(), d2j(), div(), fromJalali(), g2d(), isJalaliLeap(), j2d() (+8 more)

### Community 72 - "Community 72"
Cohesion: 0.22
Nodes (17): blankLine(), EditorFabric, EditorLine, emptyFabric(), fromQuote(), newKey(), qtyOf(), QuoteEditor() (+9 more)

### Community 73 - "Community 73"
Cohesion: 0.12
Nodes (17): build, env_file, environment, restart, volumes, context, dockerfile, CORS_ORIGIN (+9 more)

### Community 74 - "Community 74"
Cohesion: 0.18
Nodes (17): isServerFile(), publicCatalog, readAdminCategory(), readCollection(), readFabric(), readProduct(), readShopCategory(), showUrl() (+9 more)

### Community 75 - "Community 75"
Cohesion: 0.12
Nodes (16): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, lib, module, moduleDetection, noEmit, noFallthroughCasesInSwitch (+8 more)

### Community 76 - "Community 76"
Cohesion: 0.13
Nodes (11): collections, colour(), fabrics, folders, here, hex(), OUT_API, OUT_IMG (+3 more)

### Community 77 - "Community 77"
Cohesion: 0.12
Nodes (15): compilerOptions, esModuleInterop, lib, module, moduleResolution, noEmit, noFallthroughCasesInSwitch, noUnusedLocals (+7 more)

### Community 78 - "Community 78"
Cohesion: 0.30
Nodes (15): BREAKS, d2g(), d2j(), div(), fromJalali(), g2d(), isJalaliLeap(), j2d() (+7 more)

### Community 79 - "Community 79"
Cohesion: 0.18
Nodes (14): recharts, recharts@^3.8.0, ChartConfig, ChartContainer(), ChartContext, ChartContextProps, ChartLegendContent(), ChartStyle() (+6 more)

### Community 80 - "Community 80"
Cohesion: 0.16
Nodes (9): useBotLink(), BotIdentity, BotLink, BotStatus, EMPTY, http, IMessagingService, messagingService (+1 more)

### Community 81 - "Community 81"
Cohesion: 0.21
Nodes (6): Fetch, MESSAGES, PayError, PaymentRequest, PaymentVerified, ZarinpalGateway

### Community 82 - "Community 82"
Cohesion: 0.14
Nodes (13): compilerOptions, esModuleInterop, lib, module, moduleResolution, noEmit, noUnusedLocals, noUnusedParameters (+5 more)

### Community 83 - "Community 83"
Cohesion: 0.23
Nodes (10): errorText(), ROLES, AdminRole, RESTRICTED, ROLE_HINT, ROLE_LABEL, errorText(), passwordSchema (+2 more)

### Community 84 - "Community 84"
Cohesion: 0.17
Nodes (6): AuditRow, http, IAdminAuditService, offline, PermissionMatrix, PromptVersionRow

### Community 85 - "Community 85"
Cohesion: 0.17
Nodes (6): adminMessagingService, ChannelPatch, ChannelView, http, IAdminMessagingService, offline

### Community 90 - "Community 90"
Cohesion: 0.28
Nodes (7): below1000(), HUNDREDS, numberToWords(), ONES, SCALES, TEENS, TENS

### Community 92 - "Community 92"
Cohesion: 0.22
Nodes (8): colors, glass, motion, radii, responsive, shadows, spacing, typography

### Community 93 - "Community 93"
Cohesion: 0.68
Nodes (7): backup(), dc(), deploy(), healthy(), latest_tag(), log(), yaprak.sh script

### Community 94 - "Community 94"
Cohesion: 0.38
Nodes (6): BaseProps, ChoiceOption, GRID, MultiProps, SegmentedProps, SingleProps

### Community 95 - "Community 95"
Cohesion: 0.33
Nodes (5): plugins, rules, react/only-export-components, react/rules-of-hooks, $schema

### Community 96 - "Community 96"
Cohesion: 0.33
Nodes (6): scripts, build, dev, lint, preview, test

### Community 97 - "Community 97"
Cohesion: 0.47
Nodes (4): cacheFirst(), KEEP, staleWhileRevalidate(), trim()

### Community 98 - "Community 98"
Cohesion: 0.40
Nodes (4): compilerOptions, paths, files, references

### Community 99 - "Community 99"
Cohesion: 0.67
Nodes (3): DEBIAN_FRONTEND, say(), setup.sh script

## Knowledge Gaps
- **2 isolated node(s):** `DEBIAN_FRONTEND`, `RFC-4180`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1003 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **7 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `UI Kit Primitives` to `Admin Page & AI Settings`, `Customer Dialogs & Previews`, `App Routing`, `Page Layout & Motion`, `Assistant Bot Settings`, `Search Palette & Alerts`, `Journey Mock Data`, `Reminders UI`, `SMS Auth Settings`, `Assistant Settings`, `Catalog Browser Studio`, `Admin Layout & Nav`, `CRM Utils`, `Build Tooling`, `Catalog Quick Look`, `Catalog Mock Data`, `Frontend Libraries`, `Customer Quotes UI`, `Community 41`, `Community 42`, `Community 44`, `Community 48`, `Community 52`, `Community 53`, `Community 57`, `Community 59`, `Community 61`, `Community 63`, `Community 64`, `Community 67`, `Community 72`, `Community 79`, `Community 80`, `Community 83`, `Community 94`?**
  _High betweenness centrality (0.082) - this node is a cross-community bridge._
- **What connects `DEBIAN_FRONTEND`, `RFC-4180` to the rest of the system?**
  _2 weakly-connected nodes found - possible missing edges._
- **Should `UI Kit Primitives` be split into smaller, more focused modules?**
  _Cohesion score 0.058823529411764705 - nodes in this community are weakly interconnected._
- **Why does `cn()` connect `Search Palette & Alerts` to `UI Kit Primitives`, `Admin Page & AI Settings`, `Customer Dialogs & Previews`, `Page Layout & Motion`, `Assistant Bot Settings`, `Reminders UI`, `SMS Auth Settings`, `Assistant Settings`, `Catalog Browser Studio`, `Admin Layout & Nav`, `CRM Utils`, `Catalog Quick Look`, `Customer Quotes UI`, `Community 41`, `Community 44`, `Community 52`, `Community 53`, `Community 57`, `Community 59`, `Community 61`, `Community 63`, `Community 67`, `Community 79`, `Community 94`?**
  _High betweenness centrality (0.070) - this node is a cross-community bridge._
- **Should `API Config & DB` be split into smaller, more focused modules?**
  _Cohesion score 0.050669772859638904 - nodes in this community are weakly interconnected._
- **Why does `lucide-react` connect `UI Kit Primitives` to `Admin Page & AI Settings`, `Customer Dialogs & Previews`, `App Routing`, `Page Layout & Motion`, `Assistant Bot Settings`, `Search Palette & Alerts`, `Reminders UI`, `SMS Auth Settings`, `Assistant Settings`, `Catalog Browser Studio`, `Admin Layout & Nav`, `CRM Utils`, `Build Tooling`, `Catalog Quick Look`, `Frontend Libraries`, `Customer Quotes UI`, `Community 41`, `Community 44`, `Community 49`, `Community 52`, `Community 53`, `Community 57`, `Community 59`, `Community 61`, `Community 63`, `Community 64`, `Community 67`, `Community 72`, `Community 83`?**
  _High betweenness centrality (0.034) - this node is a cross-community bridge._
- **Should `Fastify Server & Audit` be split into smaller, more focused modules?**
  _Cohesion score 0.06732589943193773 - nodes in this community are weakly interconnected._