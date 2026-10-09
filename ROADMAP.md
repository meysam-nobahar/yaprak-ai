# YAPRAK AI Studio — Engineering Roadmap

**Version:** 1.0 MVP  
**Status:** Phase 1 — Frontend Architecture & Setup  
**Date Started:** 2026-10-02  
**Target Delivery:** Phase 1 Ready for Backend Integration  

---

## 🎯 Mission Statement

Build a **production-grade, design-system-first React frontend** for YAPRAK AI Studio that:

- ✅ Implements MASTER DESIGN SYSTEM completely (Lahzeh, colors, glass, spacing, icons)
- ✅ Covers all customer journeys (onboarding → generate → result → profile)
- ✅ Covers all admin workflows (dashboard → products → fabrics → CRM → conversations → AI assistant)
- ✅ Is fully mock-ready (no backend calls until phase 2)
- ✅ Uses typed services & contracts (easy to swap mocks for real APIs)
- ✅ Responsive (desktop, tablet, mobile)
- ✅ RTL-first, Persian-first (dir="rtl", logical CSS, Lahzeh font)
- ✅ Zero generic SaaS feel — **premium interior design studio experience**

---

## 📋 PHASE 1 BREAKDOWN: Engineering Milestones

### **PHASE 1A: Foundation & Setup** (Day 1 — 2 hours)

**Goal:** Repo ready, Tailwind + Lahzeh + Color System + Folder Structure + Routing

#### Checkpoint 1A-1: Project Init
- [ ] `npm create vite@latest yaprak-studio -- --template react-ts`
- [ ] Install core deps: `react-router-dom`, `tailwindcss`, `postcss`, `zustand` (state), `zod` (validation), `axios` (HTTP)
- [ ] Install UI/icons: `lucide-react` (temporary, swap to IconaMoon later)
- [ ] Git init + `.gitignore` + `.claude/settings.json` + `CLAUDE.md`

**Deliverable:** ✅ Buildable project, no errors

---

#### Checkpoint 1A-2: Font System & Design Tokens
- [ ] Copy `/lahzeh` folder → `public/fonts/`
- [ ] Create `src/styles/fonts.css` with `@font-face` for all Lahzeh weights
- [ ] Create `src/styles/tokens.ts` exporting all MASTER colors, radii, spacing, shadows
- [ ] Update `tailwind.config.js`:
  - Custom colors (brand green, canvas, surface, text shades)
  - Font stack: Lahzeh first
  - Radii: 12, 14, 16, 20, 24, 999
  - Extend spacing: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96
- [ ] Create `src/components/Typography.tsx` (H1, H2, H3, Body, Label, Caption)

**Deliverable:** ✅ Lahzeh renders, all colors available, typography component library

---

#### Checkpoint 1A-3: Folder Structure
```
src/
├── components/
│   ├── Layout/
│   │   ├── Header.tsx
│   │   ├── Sidebar.tsx (for admin)
│   │   └── Footer.tsx
│   ├── Common/
│   │   ├── Button.tsx
│   │   ├── Input.tsx
│   │   ├── Card.tsx
│   │   ├── Chip.tsx
│   │   ├── Modal.tsx
│   │   └── Loader.tsx
│   ├── Customer/
│   │   ├── StartProject.tsx
│   │   ├── Questionnaire.tsx
│   │   ├── Recommendations.tsx
│   │   ├── Studio.tsx
│   │   └── Result.tsx
│   └── Admin/
│       ├── Dashboard.tsx
│       ├── Products/
│       ├── Fabrics/
│       ├── CRM/
│       ├── Conversations/
│       └── AiAssistant.tsx
├── pages/
│   ├── customer/
│   └── admin/
├── services/
│   ├── auth.service.ts
│   ├── product.service.ts
│   ├── fabric.service.ts
│   ├── customer.service.ts
│   ├── conversation.service.ts
│   ├── generation.service.ts
│   └── admin-ai.service.ts
├── hooks/
│   ├── useAuth.ts
│   ├── useProject.ts
│   └── useCustomer.ts
├── store/
│   ├── authStore.ts
│   └── projectStore.ts
├── types/
│   ├── models.ts (all interfaces)
│   ├── api.ts (request/response shapes)
│   └── enums.ts
├── styles/
│   ├── fonts.css
│   ├── tokens.ts
│   ├── globals.css
│   └── glass.css (liquid glass utilities)
├── utils/
│   ├── cn.ts (classname merger)
│   ├── constants.ts
│   └── formatters.ts (Persian numbers, etc)
└── App.tsx (routing)
```

**Deliverable:** ✅ Clean, scalable structure; no circular imports

---

#### Checkpoint 1A-4: Routing Setup
- [ ] Create `src/App.tsx` with React Router
- [ ] Define routes tree:

```
/                    → StartProject (customer flow start)
/auth/login          → Login (OTP)
/auth/register       → Register
/studio/onboarding   → Questionnaire
/studio/discover     → Recommendations
/studio/configure    → Studio (interactive)
/studio/result/:id   → Result
/profile             → Profile
/profile/projects    → Projects list

/admin               → Dashboard
/admin/products      → Products list + drawer
/admin/fabrics       → Fabrics grid
/admin/customers     → CRM pipeline
/admin/conversations → Conversation manager
/admin/ai-assistant  → AI helper + settings
```

- [ ] Protected route wrapper (simple mock for now)
- [ ] 404 fallback

**Deliverable:** ✅ Navigation works, all routes accessible (mock auth)

---

### **PHASE 1B: Design System Components** (Day 1 — 3 hours)

**Goal:** Reusable component library matching MASTER DESIGN SYSTEM exactly

#### Checkpoint 1B-1: Primitives
- [ ] `Button.tsx` (Primary, Secondary, Ghost, sizes)
- [ ] `Input.tsx` (text, email, tel, with error state)
- [ ] `Select.tsx` (dropdown)
- [ ] `Checkbox.tsx` & `Radio.tsx`
- [ ] `Card.tsx` (white surface, subtle border, spacing, optional glass)
- [ ] `Chip.tsx` (selectable, dismissible)
- [ ] `Badge.tsx` (status, warning, success)
- [ ] `Loader.tsx` (spinner, skeleton cards)

**Styles:** All using Tailwind + tokens, no inline styles

**Deliverable:** ✅ Storybook-ready components; consistent across app

---

#### Checkpoint 1B-2: Layouts
- [ ] `Header.tsx` (nav bar, step indicators, profile)
- [ ] `Sidebar.tsx` (admin navigation)
- [ ] `Modal.tsx` (glass backdrop, smooth animation)
- [ ] `DrawerSheet.tsx` (bottom sheet on mobile, side panel on desktop)
- [ ] `PageContainer.tsx` (padding, max-width, RTL aware)

**Deliverable:** ✅ Consistent page structure; glass effects working

---

#### Checkpoint 1B-3: Specialized Components
- [ ] `ProductCard.tsx` (image-heavy, 60% is photo)
- [ ] `FabricSwatch.tsx` (color circle + interactive)
- [ ] `BeforeAfterSlider.tsx` (image comparison)
- [ ] `ChatBubble.tsx` (user vs assistant, RTL)
- [ ] `CRMStage.tsx` (kanban-like card)
- [ ] `ProgressBar.tsx` (form steps, linear progress)

**Deliverable:** ✅ All domain-specific UI built

---

### **PHASE 1C: Type System & Data Models** (Day 1 — 1.5 hours)

**Goal:** Fully typed models; easy for phase 2 to swap mock → real API

#### Checkpoint 1C-1: Core Models
```typescript
// src/types/models.ts

interface Product {
  id: string;
  name: string;
  sku: string;
  category: 'sofa' | 'chair' | 'table' | 'storage';
  collection: string;
  dimensions: { width: number; height: number; depth: number };
  compatibleFabrics: string[]; // fabric IDs
  tags: string[];
  status: 'active' | 'draft' | 'archived';
}

interface Fabric {
  id: string;
  name: string;
  code: string;
  hex: string;
  collectionId: string;
  texture?: string;
  properties: {
    antiStain?: boolean;
    petFriendly?: boolean;
    waterResistant?: boolean;
    durability: 1 | 2 | 3 | 4 | 5;
    lightness: 1 | 2 | 3 | 4 | 5;
  };
}

interface RoomProfile {
  type: 'living-room' | 'bedroom' | 'office' | 'dining';
  dimensions: { length: number; width: number };
  windows: number;
  naturalLight: 'low' | 'medium' | 'high';
  hasElevator: boolean;
  elevatorDims?: { width: number; depth: number; height: number };
  fastDeliveryNeeded: boolean;
  sofa_uses: string[];
  hasPet: boolean;
  hasChild: boolean;
  colorPreferences: string[];
  dislikedColors: string[];
  stylePreference: 'minimal' | 'modern' | 'classic' | 'scandinavian';
}

interface DesignProject {
  id: string;
  customerId: string;
  roomProfile: RoomProfile;
  selectedProductId: string;
  selectedFabricId: string;
  uploadedImageUrl?: string;
  generatedVersions: GeneratedVersion[];
  chatHistory: Message[];
  status: 'draft' | 'in-progress' | 'completed';
  createdAt: Date;
  updatedAt: Date;
}

interface GeneratedVersion {
  id: string;
  imageUrl: string;
  prompt: string;
  createdAt: Date;
  isFavorite: boolean;
}

interface Conversation {
  id: string;
  customerId: string;
  projectId: string;
  messages: Message[];
  status: 'ai_active' | 'handoff_suggested' | 'human_assigned' | 'closed';
  assignedAdminId?: string;
  internalNotes: string;
  suggestedAiReplies: string[]; // drafts only
  updatedAt: Date;
}

interface Message {
  id: string;
  sender: 'customer' | 'ai' | 'admin';
  text: string;
  timestamp: Date;
  type: 'text' | 'voice';
}

interface Customer {
  id: string;
  phone: string;
  name: string;
  stage: 'new' | 'interested' | 'consultation' | 'quotation' | 'purchase' | 'follow-up';
  assignedAdminId?: string;
  projects: DesignProject[];
  uploadedImages: string[];
  preferences: RoomProfile;
  tags: string[];
  internalNotes: string;
  createdAt: Date;
}
```

**Deliverable:** ✅ All models typed; compile without errors

---

#### Checkpoint 1C-2: Service Contracts
```typescript
// src/services/product.service.ts (interface + mock)

export interface IProductService {
  getAll(): Promise<Product[]>;
  getById(id: string): Promise<Product | null>;
  create(data: CreateProductInput): Promise<Product>;
  update(id: string, data: Partial<Product>): Promise<Product>;
  delete(id: string): Promise<void>;
}

export const productService: IProductService = {
  async getAll() { /* mock data */ },
  // ... etc
};
```

Same for: `auth`, `fabric`, `customer`, `conversation`, `generation`, `admin-ai`

**Deliverable:** ✅ Easy to swap mock → real API in phase 2

---

### **PHASE 1D: Mock Data & Services** (Day 2 — 2 hours)

**Goal:** Realistic mock data; all services working

#### Checkpoint 1D-1: Mock Data Files
- [ ] `src/data/products.ts` — 4 sofas (Milano, Luma, Arco, Nova)
- [ ] `src/data/fabrics.ts` — 12 fabrics with properties
- [ ] `src/data/customers.ts` — 6 sample customers
- [ ] `src/data/conversations.ts` — 5 sample convos
- [ ] `src/data/rooms.ts` — 3 sample room profiles
- [ ] `src/data/projects.ts` — 3 sample design projects

**Deliverable:** ✅ Realistic data; no lorem ipsum

---

#### Checkpoint 1D-2: Service Implementations (Mock)
- [ ] `AuthService` (login, register, logout; mock JWT in localStorage)
- [ ] `ProductService` (query, filter, CRUD)
- [ ] `FabricService` (getByProduct, search)
- [ ] `CustomerService` (list, detail, update, delete, CRM stage)
- [ ] `ConversationService` (list, detail, add message, assign)
- [ ] `GenerationService` (Gemini contract; return mock image URL)
- [ ] `AdminAiService` (analyze data, suggest actions, draft messages)

**Deliverable:** ✅ All services returning mock data

---

### **PHASE 1E: Key Pages — Customer Flow** (Day 2 — 4 hours)

**Goal:** Customer journey end-to-end; interactive, beautiful, fully styled

#### Checkpoint 1E-1: Start Project
- [ ] Image upload or demo room picker
- [ ] Progress indicator (4 steps)
- [ ] Recent projects sidebar
- [ ] Privacy notice
- [ ] Fully responsive (mobile: full-width, desktop: sidebar)

**Deliverable:** ✅ Navigates to Questionnaire

---

#### Checkpoint 1E-2: Questionnaire (Interactive)
- [ ] 12 questions form (room type, size, windows, light, elevator, style, pet, child, colors)
- [ ] Form validation (error on empty width)
- [ ] Progress bar
- [ ] Summary sidebar (updates in real-time)
- [ ] RTL form layout

**Deliverable:** ✅ Can proceed to Recommendations

---

#### Checkpoint 1E-3: Recommendations
- [ ] 3 products recommended
- [ ] Selectable product cards (highlight on click)
- [ ] 3 fabric suggestions per product (sidebar)
- [ ] Responsive (desktop: 3-column, mobile: 1-column)

**Deliverable:** ✅ Navigates to Studio

---

#### Checkpoint 1E-4: Studio (Interactive)
- [ ] Left panel: Product + Fabric selector (with swatches)
- [ ] Center: Large room canvas (SVG, no Gemini yet)
- [ ] Right panel: Version strip, before/after slider prep
- [ ] "Generate" button (disabled, showing "Gemini not connected")
- [ ] All state changes work (switch product, switch fabric)
- [ ] Fully interactive on desktop + mobile bottom-sheet

**Deliverable:** ✅ Studio is fully interactive

---

#### Checkpoint 1E-5: Result
- [ ] Before/After slider (interactive, draggable)
- [ ] Version comparison strip (mock 2 versions)
- [ ] Chat area (mock messages)
- [ ] Suggested actions (drafts only, no auto-send)
- [ ] Save/download buttons (mock)
- [ ] Consultation request button

**Deliverable:** ✅ Result page complete

---

#### Checkpoint 1E-6: Profile
- [ ] User info card
- [ ] Daily generation quota
- [ ] Projects list
- [ ] Uploaded images gallery
- [ ] Preferences display
- [ ] Settings link

**Deliverable:** ✅ Profile page complete

---

### **PHASE 1F: Key Pages — Admin Dashboard** (Day 2 — 5 hours)

**Goal:** Admin can manage everything; actionable, dense, fast

#### Checkpoint 1F-1: Dashboard
- [ ] KPI cards (new users, hot leads, handoff needed, active jobs)
- [ ] Recent activities list
- [ ] Suggested actions (drafts)
- [ ] Job status monitor
- [ ] Navigation sidebar (all admin sections)

**Deliverable:** ✅ Dashboard shows all actionable data

---

#### Checkpoint 1F-2: Products Manager
- [ ] Table: name, SKU, category, status
- [ ] Search + filter
- [ ] Create/edit drawer
- [ ] Upload mock (no actual upload)
- [ ] Form validation

**Deliverable:** ✅ CRUD operations work

---

#### Checkpoint 1F-3: Fabrics Manager
- [ ] Swatch grid (color circles)
- [ ] Click to edit panel (right sidebar)
- [ ] Color picker + properties
- [ ] Durability/lightness/warmth sliders
- [ ] Add/delete

**Deliverable:** ✅ Swatch grid interactive

---

#### Checkpoint 1F-4: CRM Customers
- [ ] 5-stage pipeline (kanban-like)
- [ ] Drag-and-drop (optional; can be static)
- [ ] Click card → customer detail panel
- [ ] Assign to self, add tags, change stage
- [ ] Notes textarea

**Deliverable:** ✅ CRM pipeline fully functional

---

#### Checkpoint 1F-5: Conversations Manager
- [ ] List: customer name, status, last message
- [ ] Click → detail with full chat
- [ ] Internal notes (separate from chat)
- [ ] AI-drafted suggestions (clearly marked "draft")
- [ ] Assign to admin, mark as closed

**Deliverable:** ✅ Conversation workflow complete

---

#### Checkpoint 1F-6: AI Assistant
- [ ] Text input for questions
- [ ] Suggested quick questions
- [ ] Response area (mock AI)
- [ ] Settings panel: rate limits, connection status placeholders
- [ ] Role/permission mock display

**Deliverable:** ✅ AI assistant UI complete

---

### **PHASE 1G: Final Polish & QA** (Day 3 — 2 hours)

#### Checkpoint 1G-1: Mobile Responsiveness
- [ ] Test all pages on mobile (375px viewport)
- [ ] Bottom sheets, drawer behavior
- [ ] Touch-friendly buttons (44px min)
- [ ] No horizontal scroll

**Deliverable:** ✅ Passes mobile audit

---

#### Checkpoint 1G-2: Accessibility & Polish
- [ ] Keyboard navigation (Tab works)
- [ ] Semantic HTML (button, input, labels)
- [ ] Focus states visible
- [ ] Color contrast ≥ 4.5:1
- [ ] Alt text on images

**Deliverable:** ✅ WCAG AA compliance

---

#### Checkpoint 1G-3: Performance
- [ ] No console errors/warnings
- [ ] Fast initial load
- [ ] Smooth transitions (Tailwind + CSS)
- [ ] No layout shifts

**Deliverable:** ✅ LightHouse > 90

---

#### Checkpoint 1G-4: Documentation
- [ ] README.md (setup, run, deploy)
- [ ] ARCHITECTURE.md (folder structure, service pattern, RTL notes)
- [ ] COMPONENTS.md (component library catalog)
- [ ] MOCK_DATA.md (how to use, swap for real API)
- [ ] CLAUDE.md (project context for future AI work)

**Deliverable:** ✅ Docs complete; easy for next developer

---

## 🚀 PHASE 2 (Future — Backend Integration)

Once Phase 1 frontend is signed off:

- [ ] Connect to real Gemini API (GenerationService)
- [ ] Connect to real database (ProductService, CustomerService, etc.)
- [ ] Real authentication (OAuth / JWT)
- [ ] Real SMS provider (SMS service)
- [ ] Real voice API (Whisper/Twilio)
- [ ] Live chat backend
- [ ] Admin email notifications
- [ ] Analytics

---

## 🛋️ NEXT (planned): Accessories & decor (YAPRAK's own differentiator)
- Catalog categories beyond sofas: cushions, throws, rugs, side tables, lamps, curtains, wall art (admin-managed like products, with photos and `aiNotes`).
- After a sofa is chosen: "matching cushions and throw for this sofa" with one-tap add to the preview (the image model edits them into the same room photo).
- Package view: sofa + accessories as one project with a combined summary for the designer.
- Branches: "see the real sample" with the nearest branch and a fabric-sample request (feeds the ticket the team sees in the inbox).
- Needs from the team: accessory list with photos, branch list (names, cities, addresses, phones).

## 🤖 NEXT (planned): Yaprak Bot — an opt-in messenger channel (Telegram, Bale, Rubika)
**Idea.** While a preview is being built, offer "get the full-quality picture (and news) in your messenger". A one-time link token binds the customer's messenger chat to their CRM record; from then on the bot can reach them lawfully. Phone numbers alone never make someone reachable.

**Facts checked (Oct 2026).** Telegram: a bot can only message users who started it; link `t.me/<bot>?start=<token>`; bulk about 30 messages/s, about 1/s per chat, 50 MB files (official FAQ). Bale and Rubika: bot APIs exist and look Telegram-like, but their official docs were NOT verified yet (docs.bale.ai; Rubika bot docs) — milestone M0 must do it before any adapter is written. No personal-account (userbot) automation, ever.

**Architecture (extensible by design).** `yaprak-api/src/messaging/`: a `ChannelAdapter` interface (capabilities, setWebhook, parseUpdate, sendText/Photo/Album, health, normalised errors) with one adapter per platform; a channel-neutral **bot core** that routes updates to **modules** (each module = id, enabled flag, settings schema, handlers: start/link, my results, continue project, talk to a person, newsletter on/off, branches/contact). New abilities later = new module, no change to adapters. Data (existing JSON tables): channelIdentities (customerId, channel, chatId, status, consent{newsletter, at, wording}), linkTokens (hashed, expiring, tied to device/generation), posts, broadcasts, deliveries (provider message id, status, error). Secrets (bot tokens, webhook secret) encrypted at rest; webhook verified by secret token; dry-run mode default in development.

**Admin (`/admin/messaging`).** Channels (token, webhook status, health, test message, bot name/description/commands), Bot settings (welcome text, menu buttons and order, module toggles and texts, consent wording, default newsletter state, working hours and hand-off), Posts and broadcasts (composer with images and link, per-channel preview, audience by CRM stage/tags/channel/consent, schedule, test send), Reports.

**Milestones.**
- M0 (prep): verify Bale/Rubika docs; create the bots and tokens; HTTPS webhook domain; write the consent wording.
- M1 Foundation + Telegram: adapter interface, tables, webhook route, link-token binding, identities and consent, admin Channels page, test message, tests with a fake adapter.
- M2 In-app flow: card in the generation overlay (QR on desktop, button on phones, live "connected" state); after linking the bot sends the full-quality file and a welcome menu; "my connections" and newsletter toggle on the account page. ("High quality" must be a real difference, for example the original-resolution lossless file; no 4K promise without an upscaler.)
- M3 Bot modules v1 with admin-editable texts and toggles; "talk to a person" lands in the same admin inbox as a channel conversation (AI assistant included).
- M4 Posts and broadcasts: queue with per-channel rate limits, retry with backoff, idempotency, pause/cancel, blocked-user handling (mark inactive), /stop suppression, tracked short links, reports (accepted / failed / blocked / clicks; never "read"), CRM timeline entries.
- M5 Bale, then Rubika adapters, only for what their docs support, behind capability flags.
- M6 Later: order status, catalog browsing, discount codes, referrals, polls, accessories module.

**Needs from the team.** Bot tokens and names, the consent text, a public HTTPS domain for webhooks, an encryption key (env), decisions on newsletter default and what "full quality" means.

## 📊 Success Criteria

✅ **Frontend is complete, beautiful, responsive**  
✅ **All MASTER DESIGN SYSTEM rules followed**  
✅ **Every route accessible; no 404 errors**  
✅ **Interactive forms with validation**  
✅ **Mock services fully working**  
✅ **Zero hardcoded UI data (all comes from services)**  
✅ **Easy to swap mock → real API**  
✅ **Mobile-first, RTL-first**  
✅ **Lahzeh font rendered correctly**  
✅ **No console errors**  
✅ **Code is clean, typed, documented**  

---

## ⏱️ Timeline Estimate

| Phase | Hours | Days | Cumulative |
|-------|-------|------|-----------|
| 1A: Setup | 2 | Day 1 | 2h |
| 1B: Components | 3 | Day 1 | 5h |
| 1C: Types | 1.5 | Day 1 | 6.5h |
| 1D: Mock Data | 2 | Day 2 | 8.5h |
| 1E: Customer Pages | 4 | Day 2 | 12.5h |
| 1F: Admin Pages | 5 | Day 2-3 | 17.5h |
| 1G: Polish & QA | 2 | Day 3 | 19.5h |
| **Total Phase 1** | **~20h** | **2.5 days** | |

---

## 📁 Deliverables at End of Phase 1

```
yaprak-studio/
├── public/
│   └── fonts/
│       └── lahzeh/ (all weights)
├── src/
│   ├── components/ (30+ components)
│   ├── pages/ (10+ pages)
│   ├── services/ (7 fully mocked)
│   ├── types/ (all models)
│   ├── store/ (Zustand)
│   ├── styles/ (Lahzeh + tokens)
│   ├── data/ (mock db)
│   ├── utils/
│   ├── hooks/
│   └── App.tsx
├── package.json (all deps)
├── tailwind.config.js (MASTER colors)
├── tsconfig.json
├── README.md
├── ARCHITECTURE.md
├── ROADMAP.md (this file)
└── .claude/ (project context for next work)
```

---

## 🎬 How to Start

1. **Run Phase 1A** (Setup) first
2. **After each checkpoint**, test & commit
3. **Checkpoint 1B-1** can start in parallel with 1A-3
4. **Each page (1E-1 through 1E-6) is independent** — can parallelize
5. **1G only after all pages are feature-complete**

---

**Generated:** 2026-10-02  
**Status:** Ready to execute  
**Owner:** YAPRAK Product Team  
**Next:** Start Phase 1A-1 (Project Init)
