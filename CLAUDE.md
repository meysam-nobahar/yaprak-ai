# YAPRAK AI Studio — Project Context for Claude

**Product:** YAPRAK — AI-powered interior furniture design platform  
**Status:** Phase 1 — Frontend MVP (React + Tailwind + Yekan Bakh)  
**Updated:** 2026-10-02

---

## Quick Facts

- **Language:** Persian (فارسی) — RTL-first  
- **Framework:** React 19 + TypeScript + Vite  
- **Styling:** Tailwind CSS v4 (CSS-first: tokens live in `@theme` in `src/index.css`, there is no tailwind.config.js) + Yekan Bakh font  
- **Spacing:** standard 4px Tailwind scale (`p-4` = 16px); design grid values are multiples of 4  
- **UI kit:** shadcn/ui (radix, RTL) in `src/components/ui/`, mapped to YAPRAK tokens via `:root` vars; `src/components/Common/` are thin wrappers  
- **Motion:** gestures use springs from `src/lib/spring.ts` (interruptible, keep velocity); CSS uses `--ease-spring` (default) and `--ease-bounce` (only after a gesture); everything pressable gets `.press`; GSAP via `src/lib/motion.ts` only for small entrances; always respects `prefers-reduced-motion`
- **Journey:** one continuous "live stage". The room photo carries `.room-stage` on every step and morphs between routes (View Transitions via `useFlowNavigate` from `src/lib/flowNav.ts`; only one `.room-stage` per page). Steps use `CustomerShell variant="flow"`. The furniture pin is `components/Flow/SpotLayer.tsx`. The journey is room photo (`/start`) → `/studio` → `/result`; `/taste` redirects to `/studio` and the room size is an optional fold on the last studio screen. `/studio` asks one question per screen: sofa → arrangement (modular sofas only) → fabric → place and build. A tap on an answer is the choice and goes forward, nothing is preselected (`productId` and `fabricId` start empty), and chips of earlier answers jump back. Its guide is one short `Coach` per screen (`studio-<step>`), opened by itself only on the last screen
- **Sheets:** `ui/dialog.tsx` is a draggable bottom sheet on phones and a centred dialog from `sm`; photos open in `Common/PhotoViewer.tsx`  
- **Guides:** `components/Flow/Coach.tsx` teaches each screen on the screen itself (spotlight on the real element marked `data-coach`, an animated finger, interactive steps that advance when done). Each screen's guide opens once; the header's help button replays it. A new screen or a moved control needs its steps checked
- **Old browsers:** `build/legacyGate.ts` tests the browser in `index.html`: Safari 16.4+, Chrome 111+ and Firefox 113+ get the modern files; anything older gets ES5 files (`@vitejs/plugin-legacy`), a flattened stylesheet without `@layer`, and the shims in `src/lib/legacyShims.ts`. A browser that still fails sees a Persian message, not a white page
- **PWA:** installable (`public/manifest.webmanifest`, `public/sw.js`, icons in `public/icons/`); install offer via `src/lib/pwa.ts` + `Common/InstallApp.tsx`; the service worker never touches `/api` or `/files`  
- **Responsive:** mobile-first; journey pages go two-column from `lg` (1024px, `useIsDesktop`); cards use container queries; the primary CTA sits in `ActionBar` (bar on phones, floating pill on tablets and small laptops, inline from `xl` 1280px); inside the journey the phone bottom menu is hidden  
- **State:** Zustand (lightweight)  
- **Routing:** React Router v7 (routes lazy-loaded)  
- **Validation:** Zod  
- **HTTP:** Axios (mock in phase 1)  
- **Design:** MASTER DESIGN SYSTEM (see ROADMAP.md, root of project)

---

## Architecture Principles

### 1. Service-Based Contracts
Every data source (API, mock, database) is accessed via a **service interface**:
```typescript
export interface IProductService {
  getAll(): Promise<Product[]>;
  getById(id: string): Promise<Product>;
  create(data): Promise<Product>;
  // ...
}
```
This makes **phase 2 backend integration trivial** — just swap the implementation.

### 2. Mock-First, Type-Safe
- All services currently return mock data from `src/data/`
- Every model is fully typed in `src/types/models.ts`
- Mock services are **never hardcoded in components** — always go through services
- No `TODO: connect to real API` scattered in JSX

### 3. Component Discipline
- **Primitives** (Button, Input, Card) are in `src/components/Common/`
- **Page-level** components in `src/components/Customer/` or `src/components/Admin/`
- **Layouts** (Header, Sidebar) in `src/components/Layout/`
- **No logic in presentational components** — use hooks for state/effects

### 4. RTL-First, Not Mirrored
- Use logical CSS: `padding-inline`, `margin-inline-start`, `inset-inline-end`
- Avoid `left`/`right` in component styles
- Persian text, phone numbers use `dir="rtl"`, English/SKU codes use `dir="ltr"` isolation (`<bdi>`)
- All forms default to RTL alignment

### 5. Design System Enforcement
Every page must follow **MASTER DESIGN SYSTEM** exactly:
- **Colors:** Use tokens, not hex strings
- **Typography:** Use `Typography.tsx` component, not `<p className="text-14">`
- **Spacing:** Grid system (4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96)
- **Radii:** 12, 14, 16, 20, 24, 999 only
- **Glass:** Only on overlays, not on all cards
- **Icons:** IconaMoon (via Lucide for now, swap later)

No **purple gradients, generic blue, high saturation, or SaaS aesthetic**.

---

## Folder Map

```
src/
├── components/
│   ├── Layout/              # Header, Sidebar, Footer
│   ├── Common/              # Button, Input, Card, Modal, etc.
│   ├── Customer/            # Customer-facing pages
│   └── Admin/               # Admin dashboard pages
├── pages/                   # Route page components (thin wrappers)
├── services/                # Data access layer (auth, product, customer, etc.)
├── store/                   # Zustand stores (auth, project)
├── hooks/                   # Custom React hooks
├── types/                   # TypeScript models & interfaces
├── styles/                  # Global CSS, tokens, fonts
├── data/                    # Mock data (products, customers, conversations, etc.)
└── utils/                   # Helpers (cn, formatters, constants)
```

---

## Key Files to Know

| File | Purpose |
|------|---------|
| `ROADMAP.md` | Full engineering roadmap (phases, checkpoints, timeline) |
| `src/types/models.ts` | All TypeScript interfaces (Product, Customer, etc.) |
| `src/services/*.service.ts` | Service interfaces + in-memory mocks (catalog, project, generation, assistant, crm, conversation, adminCatalog, adminOps, auth) |
| `src/components/Common/Button.tsx` | Reusable button with all variants |
| `src/styles/tokens.ts` | Design token exports (colors, radii, etc.) |
| `src/index.css` | Tailwind v4 `@theme` tokens + shadcn variable mapping (no tailwind.config.js) |
| `src/components/Admin/AdminLayout.tsx` | Admin shell: topbar, right sidebar, auth guard (`RequireAuth`) |
| `src/pages/admin/*` | Admin pages: login, dashboard, customers (CRM kanban), conversations, products+fabrics, projects, assistant, settings |
| `src/data/products.ts` | Mock product data (Milan, Luma, Arco, Nova) |
| `src/App.tsx` | Routes: customer `/start → /result`, admin `/admin/*` (all lazy) |

---

## Running Locally

```bash
# Install dependencies
npm install

# Start dev server (http://localhost:5173)
npm run dev

# Build for production
npm run build

# Type check
npm run type-check

# Lint
npm run lint
```

---

## MASTER DESIGN SYSTEM Summary

See full system at root `ROADMAP.md` — key points:

**Colors:**
- Luxury and minimal, Apple-inspired: graphite actions matching the near-black logo, white surfaces, a quiet bronze for the smallest highlights; colour comes from the photographs. The scales keep their old names: `olive-50..900` is graphite (`brand-green` = `olive-600` `#2C2C2E`, carries white text), `brass-50..700` is bronze. Behind a screen there is only a trace of the customer's room (`Flow/RoomAmbient.tsx`, a 90% veil; sheets are `room-sheet`): felt, not seen. The owner rejected cream, green washes, green+orange gradients and a stronger room tint, so keep it restrained. The logo stays `logo-ink` / `logo-sage` (`#9EA583`)
- Canvas: `#F5F5F7` (page background)
- Surface: `#FFFFFF` (cards)
- Text: `#1D1D1F` (primary), `#56565B` (muted)
- Logo: `Common/Logo.tsx` is an inline vector; default near-black on light surfaces, `tone="light"` sage on dark ones. Files in `public/images/` (`logo.svg`, `logo-sage.svg`, `.webp`, `.png`)

**Typography:**
- Font: **Yekan Bakh** (static cuts in `public/fonts/yekan-bakh/`: 400 reading text, 600 labels and buttons, 700 headings, 800 display; these four weights only; `font-medium` is not used). The package's variable file is not used: its weight axis is not CSS's (its Bold sits at 600). Never letter-space Persian. Licensed from fontiran.com
- Scale in `@theme`: `text-display` 28-44/800, `text-h1` 26-36/700, `text-h2` 22-28/700, `text-h3` 18-21/700
- `text-body-lg` 17/400, `text-body` 15/400, `text-btn` 15/600
- `text-label` 14/600, `text-caption` 13/400, `text-micro` 12/600; nothing smaller on screen (the A5 quote sheet has its own print sizes)

**Components:**
- All buttons are pills (`rounded-full`), 48px height
- Cards 16px radius, white surface, `shadow-raised`
- Inputs 48px height
- Glass: Only on modals, toolbars, overlays — `rgba(255,255,255,.66)` + `blur(18px)`

**Customer copy voice:** «شما», warm and respectful, short concrete sentences about home and furniture; «تصویر» for the generated picture; «پارچهٔ» never «پارچه‌ی», «سؤال» never «سوال»; buttons say what you get ("دیدن در اتاق من")

**Spacing:** 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96  
**Radii:** 12, 14, 16, 20, 24, 999. One role per size, as in Apple's interfaces: fields, selects and small controls 12 (`rounded-sm`); a frosted strip or an image inside a card 14 (`rounded-md`); menus 16 (`rounded-lg`); cards, tiles, rows and the photo card 20 (`rounded-xl`); sheets and the large panel 24 (`rounded-2xl`); buttons and chips `rounded-full`. An inner radius is the outer one minus the padding between them. Selection controls (`SearchField`, `FilterSelect`) are the same 48 px box as `ui/input`

---

## Common Tasks

### Add a New Page
1. Create component in `src/components/Customer/` or `src/components/Admin/`
2. Add route in `App.tsx`
3. Use existing services (no direct API calls)
4. Import Typography, Button, Card from Common/
5. Use Tailwind classes from design tokens

### Add a New Feature
1. Define model in `src/types/models.ts`
2. Create service interface in `src/services/`
3. Implement mock in service
4. Add mock data to `src/data/`
5. Build UI components using Common/ primitives
6. Wire up in a page component

### Style a Component
- Use Tailwind classes only
- Reference design tokens from `src/styles/tokens.ts`
- **Never** use inline `style={}` or hardcoded hex
- Prefer `className` over CSS modules (unless necessary)

### Debug a Style Issue
- Check if component is using `cn()` utility correctly
- Verify Yekan Bakh is loading (check browser DevTools > Fonts)
- Check Tailwind config for color/radius definition
- Ensure not using bare Tailwind classes without MASTER tokens

---

## Important Constraints

❌ **DO NOT:**
- Hardcode colors (use tokens)
- Use random icon libraries (icons system pending)
- Create nested cards (one card per level)
- Add glass to regular cards (glass only for overlays)
- Use purple/blue AI tropes
- Mix serif + sans-serif fonts (Yekan Bakh only, no fallbacks to system fonts for Persian text)
- Leave TODO: comments for backend (all services mocked)

✅ **DO:**
- All state via services + Zustand
- All validation via Zod schemas
- All text responsive (test at 375px and 1440px)
- All colors from tokens
- All spacing from grid system (4/8/12/16/20/24/32/40/48/64/80/96)
- Test keyboard navigation on every page
- Test mobile (portrait 375px) and desktop (1440px)

---

## Phase 1 Checkpoints

See `ROADMAP.md` for detailed breakdown. Quick list:

- **1A-1:** Project init (Vite, deps, git)
- **1A-2:** Font system + tokens + Tailwind config
- **1A-3:** Folder structure
- **1A-4:** Routing setup
- **1B-1 to 1B-3:** Component library (20+ components)
- **1C-1 to 1C-2:** Types + service contracts
- **1D-1 to 1D-2:** Mock data + service implementations
- **1E-1 to 1E-6:** Customer pages (StartProject → Profile)
- **1F-1 to 1F-6:** Admin pages (Dashboard → AI Assistant)
- **1G-1 to 1G-4:** Mobile, accessibility, performance, docs

---

## Next Step

👉 **Start with Phase 1A-1: Project Init**

```bash
npm create vite@latest yaprak-studio -- --template react-ts
cd yaprak-studio
git init
npm install react-router-dom tailwindcss postcss zustand zod axios lucide-react
```

Then proceed to checkpoint 1A-2 (fonts + tokens).

---

## Contact & Questions

If uncertain about:
- **Design:** Reference `ROADMAP.md` MASTER DESIGN SYSTEM section
- **Architecture:** Check service pattern in `src/services/` examples
- **Types:** Look at `src/types/models.ts`
- **Components:** Browse `src/components/Common/` for examples
- **Styling:** Use Tailwind + tokens, never hardcoded hex

---

**Last Updated:** 2026-10-02  
**Status:** Phase 1 Ready to Start  
**Owner:** YAPRAK Product Team

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
