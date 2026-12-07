# MOMENTUM

**Your Life, Under Control.**

MOMENTUM is an Android-first personal life-management application (with future iOS parity) built as a modular TypeScript monorepo. Users capture tasks, reminders, notes, and documents via voice, text, images, and PDFs; backend AI services extract structured suggestions that users review and confirm before anything is saved or scheduled.

---

## Monorepo Layout

| Workspace | Package Name | Purpose |
| --- | --- | --- |
| `packages/shared` | `@momentum/shared` | Strict TypeScript contracts, Zod validation schemas, API error shapes, and design tokens |
| `apps/backend` | `@momentum/backend` | Node.js + Express + TypeScript API, Mongoose models, Firebase ID token verification |
| `apps/mobile` | `@momentum/mobile` | Expo + React Native + Expo Router + Zustand + TanStack Query Android/iOS client |
| `apps/admin` | `@momentum/admin` | React + Vite + TypeScript operational & support portal |
| `docs/` | — | [Architecture](docs/architecture.md), [Implementation Plan](docs/implementation-plan.md), [Setup Guide](docs/setup.md) |

---

## Milestone 1 Status

Implemented and verified:
- Monorepo workspaces (`npm` workspaces) + shared strict `tsconfig.base.json`
- `@momentum/shared` contracts, Zod schemas, and light/dark 8-point design tokens (`#F8F7F3` warm ivory, `#20211F` charcoal, `#85857E` muted grey, `#315D4B` forest green)
- Express backend with `helmet`, CORS, tiered rate limiting, `pino` structured logging, MongoDB/Mongoose connection & models (`User`, `Task`, `AuditLog`), Firebase Admin token verification boundary, `/api/v1/health`, `/api/v1/health/ready`, `/api/v1/auth/session`, `/api/v1/me`, `/api/v1/dashboard`, and `/api/v1/tasks`
- Expo mobile app with Inter & Manrope typography, Lucide icons, 3-step onboarding, Firebase Auth sign-in/sign-up/password-reset screens, Home Dashboard with real task & focus summary + offline cache fallback, Tasks list & Quick Task modal, and Settings (Light/Dark/System theme & account deletion)

---

## Quick Start

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Build shared contracts**
   ```bash
   npm run build --workspace=@momentum/shared
   ```

3. **Configure environment files**
   ```bash
   cp apps/backend/.env.example apps/backend/.env
   cp apps/mobile/.env.example apps/mobile/.env
   ```
   See [docs/setup.md](docs/setup.md) for Firebase, MongoDB Atlas, and Android setup details.

4. **Run checks & tests**
   ```bash
   npm run typecheck
   npm run lint
   npm test
   ```

5. **Start development servers**
   ```bash
   npm run dev:backend
   npm run dev:mobile
   ```

