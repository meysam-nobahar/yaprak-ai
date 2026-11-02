# YAPRAK AI Studio — Project Context for Claude

**Product:** YAPRAK — AI-powered interior furniture design platform  
**Status:** Phase 1 — Frontend MVP (React + Tailwind + Abar)  
**Updated:** 2026-10-02

---

## Quick Facts

- **Language:** Persian (فارسی) — RTL-first  
- **Framework:** React 19 + TypeScript + Vite  
- **Styling:** Tailwind CSS v4 (CSS-first: tokens live in `@theme` in `src/index.css`, there is no tailwind.config.js) + Abar font  
- **Spacing:** standard 4px Tailwind scale (`p-4` = 16px); design grid values are multiples of 4  
- **UI kit:** shadcn/ui (radix, RTL) in `src/components/ui/`, mapped to YAPRAK tokens via `:root` vars; `src/components/Common/` are thin wrappers  
- **Motion:** GSAP + `@gsap/react` via `src/lib/motion.ts` (`usePageEnter`, `popOnce`, `tweenWidth`); always respects `prefers-reduced-motion`  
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
- Brand green = the green of the logo (`#A2AA83`); its deep tone `#6B7650` carries white text (primary action), gradient `bg-brand-gradient` / `text-brand-gradient`; champagne `#C9A974` for seams and ornaments
- Canvas: `#FBFAF7` (page background)
- Surface: `#FFFFFF` (cards)
- Text: `#191C18` (primary), `#80857D` (muted)

**Typography:**
- Font: **Abar** (variable, one file `public/fonts/abar/Abar-VF.woff2`: weight 100-950, contrast axis CNTR 0-100). Low contrast (CNTR 0) everywhere; body weight 450 (never thinner), headings bold 700. Licensed from fontiran.com; the full package lives in `abar pro v2/` and is git-ignored
- H1: 32px / 700
- Body: 14px / 400
- Label: 13px / 600

**Components:**
- All buttons 48px height, 12px radius
- Cards 16px radius, white surface, subtle border
- Inputs 48px height
- Glass: Only on modals, toolbars, overlays — `rgba(255,255,255,.66)` + `blur(18px)`

**Spacing:** 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96  
**Radii:** 12, 14, 16, 20, 24, 999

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
- Verify Abar is loading (check browser DevTools > Fonts)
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
- Mix serif + sans-serif fonts (Abar only, no fallbacks to system fonts for Persian text)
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

Then proceed to checkpoint 1A-2 (Abar fonts + tokens).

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
