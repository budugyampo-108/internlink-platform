# 1. System Architecture & Tech Stack

## Overview

```mermaid
flowchart LR
  subgraph Clients
    W[Web app<br/>Next.js + React]
    M[Mobile app<br/>Expo / React Native]
  end
  subgraph Vercel
    API[Route handlers /api/*<br/>RBAC · zod · rate limit · audit]
    MW[Middleware<br/>page guards · CSRF origin check]
  end
  DB[(Postgres<br/>Neon / Supabase<br/>triggers + CHECKs)]
  BL[(Vercel Blob<br/>documents)]
  RL[(Upstash Redis<br/>rate limits)]
  GM[Google Maps JS / Maps SDK<br/>Geocoding]
  STT[Speech-to-text<br/>Web Speech API / OS recogniser]

  W --> MW --> API
  M -->|Bearer token| API
  API --> DB
  API --> BL
  API --> RL
  W --> GM
  M --> GM
  W --> STT
  M --> STT
```

## Stack and rationale

| Concern | Choice | Why |
|---|---|---|
| Web + API | **Next.js 15 (App Router)** on Vercel | One deployable for UI and backend; route handlers become serverless functions; shared TypeScript types |
| Mobile | **Expo (React Native) + expo-router** | One codebase for iOS/Android; native maps, secure storage, speech recognition |
| Shared contracts | `packages/shared` (**zod**) | Same validation in browser, server and mobile reference; status state-machine defined once |
| Database | **PostgreSQL** (Neon, Supabase or Vercel Postgres) + **Prisma** | Relational integrity, **triggers/CHECKs** for the evaluation lock, array columns for skills |
| Auth | Own JWT: 15-min access token + rotating 30-day refresh token (SHA-256 hashed in DB) | Web: httpOnly cookies. Mobile: Bearer tokens in SecureStore. Refresh-reuse detection revokes the session family |
| Passwords | bcrypt, 12 rounds, lockout after 5 failures | |
| RBAC | `STUDENT` / `COMPANY` role in the token; resource ownership re-checked on every request (`lib/access.ts`) | Token claims are never trusted for ownership |
| Maps | **Google Maps** — `@vis.gl/react-google-maps` (web), `react-native-maps` with Google provider (mobile); Geocoding for manual place search | Proximity filtering is done server-side (Haversine in parameterised SQL) |
| Talk-to-text | Web: **Web Speech API** (`useSpeechToText`). Mobile: `expo-speech-recognition` | Zero server cost; live interim text; editable before send. Chrome sends audio to Google — disclose it, or move to server-side Whisper later |
| Realtime chat | Short polling (3 s) | Vercel functions cannot hold sockets. Replace with Ably / Pusher / Supabase Realtime without changing the REST contract |
| Files | Vercel Blob | Simple; 4 MB request limit on Vercel functions (use client uploads for bigger files) |
| Rate limiting | Upstash Redis sliding window | Needed on serverless; in-memory fallback only for dev |
| 3D hero | `three` + `@react-three/fiber`, lazy-loaded | ~1k points + 4 arcs, no textures; loads after idle; paused off-screen; static fallback |

## Request lifecycle (protected API call)

1. Middleware: for cookie-authenticated mutations, reject cross-origin (`Origin`/`Sec-Fetch-Site`).
2. `route()` wrapper → `requireSession` / `requireRole` (verifies JWT signature, issuer, audience, expiry).
3. `readJson(req, schema)` — size cap + strict zod parse (unknown keys rejected).
4. `rateLimit(...)` where relevant.
5. Resource check (`loadParticipantApplication`) → **404** when caller is not a participant.
6. Transaction: business write + `audit()` row commit atomically.
7. Database triggers/CHECKs are the last line of defence.
8. **Transient DB failures:** `withDbRetry()` retries connection/timeout errors (Neon wake-up, dropped sockets) with backoff; if the database is still unreachable the API returns `503 DB_UNAVAILABLE` + `Retry-After` instead of a generic 500. Interactive transactions use extended `maxWait`/`timeout` (`lib/db.ts`) so a cold start cannot abort a password-reset commit.

## Password recovery channels

`POST /api/auth/forgot-password` issues a hashed 6-digit code and tries email first; when email delivery reports failure it falls back to the account's linked `User.phone` (if present). `POST /api/auth/forgot-password/phone` issues the same code and delivers it by SMS. SMS is sent by `lib/sms.ts` through Twilio or Africa's Talking, or written to a git-ignored `.sms-outbox/` in development when no provider is configured. The verify and reset endpoints accept either `email` or `phone`; the code is always bound to an existing account, so a phone number cannot be used to hijack another user's account.

## Dashboard surface

Both dashboards share one `AppShell` (role-aware sidebar, unread badge, install prompt) and a common component library:

- **Student:** `/student` dashboard, profile, opportunities, directory, map, applications + workspace, introductory letter, evaluations (form request + university submission), weekly reports, attendance, notifications, messages, reviews/certificates, settings.
- **Company (HR):** `/company` dashboard, analytics/CSV export, profile + review/publish, vacancies/departments, applications + workspace, interns/certificates, weekly-report review, attendance management, evaluations, notifications, messages, settings.
- **Role-aware workflow views** live in `components/workflows/` (`EvaluationsView`, `ReportsView`, `AttendanceView`) so student and HR see the same records with role-appropriate actions. `EvaluationPanel` remains the single locked-evaluation UI; the API and DB trigger enforce the lock.

## PWA & caching strategy

`public/sw.js` powers the installable PWA and the `/offline` fallback. It never caches `/api/*`, auth flows or document downloads. Navigations and `/_next/static/*` assets use **network-first** with a cache fallback only when offline. This matters because `next dev` reuses stable chunk URLs whose contents change on every edit; a cache-first worker would serve stale JS and crash hydration with `Cannot read properties of undefined (reading 'call')`. The service worker is disabled entirely in development (`PwaManager` unregisters any existing worker and clears caches), and in production it registers `/sw.js?v=2` with `updateViaCache: 'none'` and reloads once when a new worker takes control.

## Mobile ↔ backend boundary

- One backend: the deployed Vercel URL. `EXPO_PUBLIC_API_URL` selects it (LAN IP locally, `https://…vercel.app` or custom domain in production).
- Mobile sends `x-client: mobile`; server returns tokens in JSON (no cookies) and the app stores them in the OS keychain.
- Native apps are not subject to browser CORS, so no CORS config is required. If you later add a separate web origin, add explicit CORS for that origin only.
- Same DB, same users: an account created on web signs in on mobile.
