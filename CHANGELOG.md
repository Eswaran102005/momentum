# Changelog

All notable changes to **MOMENTUM** are documented in this file.

## [0.2.0] - 2026-12-03 — Milestone 2: Smart Capture, S3 Uploads & Human-in-the-Loop AI

### Added
- **MongoDB-Backed Local Auth**: Added `scrypt` password hashing, `HS256` JWT issuance/verification (`CompositeTokenVerifier`), `/api/v1/auth/register`, `/api/v1/auth/login`, `/api/v1/auth/forgot-password`, and `expo-secure-store` token persistence on mobile.
- **Shared Capture Contracts (`@momentum/shared`)**: Added Zod schemas for S3 pre-signed uploads (`PresignUploadRequestSchema`), AI extraction output (`AiExtractionOutputSchema`), capture items (`CaptureItemSchema`), human-in-the-loop confirmation (`ConfirmCaptureRequestSchema`), and explicit AI consent (`aiConsentAcceptedAt`).
- **Backend Smart Capture & Storage (`@momentum/backend`)**:
  - Private S3 pre-signed upload/download service (`S3StorageService` via `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`) with strict MIME allowlist, 15 MB size cap, and user-scoped `captures/<ownerId>/` ownership checks.
  - Gemini AI extraction service (`GeminiAiExtractor` via `@google/genai`) with prompt-injection delimiters, multimodal support (text, audio, image, PDF), and strict Zod response normalization (`validateAndNormalizeAiOutput`).
  - Endpoints `/api/v1/uploads/presign`, `/api/v1/captures`, `/api/v1/captures/:id`, `/api/v1/captures/:id/attachment-url`, `/api/v1/captures/:id/confirm`, `/api/v1/captures/:id/discard` gated by explicit `AI_CONSENT_REQUIRED` check and AI rate limiting.
- **Mobile Smart Capture (`@momentum/mobile`)**: Implemented Smart Capture screen (`expo-audio` voice memo recording, `expo-image-picker` camera/gallery with Android Photo Picker, `expo-document-picker` PDF intake, and text capture), explicit `AiConsentModal`, interactive `CaptureReviewModal` with inline edit/select/discard, and manual-task fallback when external keys are unconfigured.

## [0.1.0] - 2026-12-03 — Milestone 1: Foundation, Auth & Home Dashboard

### Added
- **Monorepo**: Configured npm workspaces with `packages/shared`, `apps/backend`, `apps/mobile`, and `apps/admin`, plus shared `tsconfig.base.json`.
- **Shared Contracts (`@momentum/shared`)**: Added strict TypeScript types, Zod schemas (auth session, profile, tasks, dashboard, API errors), and design system tokens (warm ivory `#F8F7F3`, charcoal `#20211F`, muted grey `#85857E`, forest green `#315D4B`, 8-point spacing, light/dark themes).
- **Backend (`@momentum/backend`)**: Implemented Express + TypeScript API with `helmet`, CORS, rate limiting, `pino` structured logging, Mongoose models (`User`, `Task`, `AuditLog`), pluggable Firebase Admin ID token verification, `/api/v1/health`, `/api/v1/health/ready`, `/api/v1/auth/session`, `/api/v1/me`, `/api/v1/dashboard`, and `/api/v1/tasks`.
- **Mobile (`@momentum/mobile`)**: Implemented Expo Router app with Inter/Manrope fonts, Lucide icons, theme provider (light/dark/system), 3-step onboarding flow, Firebase Auth sign-in/sign-up/forgot-password screens, Zustand + TanStack Query state/caching, Home Dashboard with real task & focus state, Tasks tab with quick-add modal, and Settings tab.
- **Admin (`@momentum/admin`)**: Initialized React + Vite + TypeScript operational dashboard shell.
- **Documentation & Tests**: Added architecture docs, phased implementation plan, `.env.example` templates, setup guide, and Vitest unit/integration tests.

