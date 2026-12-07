# MOMENTUM — Phased Implementation Plan

## Milestone 1: Foundation, Auth, Design System & Home Dashboard (Completed)
- [x] Inspect workspace and local toolchain.
- [x] Configure npm workspaces monorepo (`packages/shared`, `apps/backend`, `apps/mobile`, `apps/admin`).
- [x] Implement `@momentum/shared`: strict TypeScript contracts, Zod schemas, error codes, and design tokens.
- [x] Implement `apps/backend`: Express server, Zod env validation, `pino` structured logging, `helmet`, CORS, rate limiting, MongoDB/Mongoose connection, Firebase + MongoDB JWT auth verification, `User`/`Task`/`AuditLog` models, `/health`, `/auth/*`, `/me`, `/dashboard`, `/tasks`.
- [x] Implement `apps/mobile`: Expo + Expo Router navigation, Inter/Manrope typography, Lucide icons, onboarding, sign-in/sign-up/forgot-password, Home Dashboard, Tasks list, Settings.
- [x] Scaffold `apps/admin`: React + Vite + TypeScript operational shell.

## Milestone 2: Smart Capture & Human-in-the-Loop AI Extraction (Completed)
- [x] Private S3 pre-signed upload/download service (`POST /api/v1/uploads/presign`) with MIME/size validation.
- [x] Smart Capture UI: voice recorder (`expo-audio`), text note, camera/gallery image picker (`expo-image-picker`), PDF document picker (`expo-document-picker`).
- [x] Gemini backend extraction service (`apps/backend/src/services/aiExtractor.ts`) with strict Zod output validation, prompt-injection hardening, explicit AI consent gate, and per-route rate limits.
- [x] Capture Review & Confirm modal: user edits/approves/rejects extracted tasks, priorities, and destination before saving.

## Milestone 3: Offline Sync, Tasks, Notes, Recurring Reminders & Timeline
- Local SQLite/AsyncStorage offline repository + outbox mutation queue with `syncVersion` conflict resolution UI.
- Calendar & daily timeline view, recurring reminder engine (`rrule`), timezone-aware local `expo-notifications` + FCM push dispatch, Android boot/reschedule reconciliation.

## Milestone 4: Shared Spaces, Collaboration & Weekly Analytics
- Shared spaces (`owner`, `editor`, `viewer`), invite links, backend role enforcement, collaborative task assignment and activity feed.
- Progress analytics engine and weekly summary cards (real computed completion & focus metrics).

## Milestone 5: Subscriptions, Google Play Billing, Privacy & Admin Portal
- Freemium entitlements middleware (`free` vs `pro` capture/space quotas).
- Google Play Billing integration boundary + server-side purchase verification webhook/endpoint.
- Full GDPR/Play Store data export (`JSON` archive) and permanent account deletion cascade job.
- Full `apps/admin` React portal: user/health metrics, audit log viewer, feature flags, and support lookup.

## Milestone 6: QA, E2E Testing & Google Play Store Release Hardening
- Detox / Maestro E2E flows on Android emulator/device.
- Accessibility audit (`accessibilityLabel`, dynamic font scaling, contrast verification).
- EAS Build (`production` AAB), ProGuard/R8, Play Store Data Safety manifest, privacy policy, and release checklist.

