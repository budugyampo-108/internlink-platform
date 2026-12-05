# 3. UI/UX & 3D Landing Page Specification

## Design principles (HCI)

| Principle | Applied as |
|---|---|
| Visual hierarchy | One H1 per screen; primary action is the only filled indigo button; secondary = outline |
| Low cognitive load | Role-specific navigation grouped by task (Overview · Discover/Apply · Attachment/Monitoring · Communication & Account); one task per screen; progressive disclosure (evaluation opens only when attachment is *Completed*) |
| Recognition over recall | Status badges with text (never colour alone); labelled icons; field hints under inputs |
| Accessibility | Contrast ≥ 4.5:1 (tokens in `globals.css`); visible focus ring; skip link; semantic landmarks; `aria-live` for chat, voice preview and results; radio groups for scores; `prefers-reduced-motion` honoured |
| Touch targets | ≥ 44×44 px everywhere (`.btn`, score buttons, mic 48 px); mobile controls ≥ 48 px |
| Feedback | Inline field errors (same zod schemas as server), skeleton loaders, empty states with a next action, message delivery states *Sent / Delivered / Read* |
| Error prevention | Confirm dialogs for accept, reject, withdraw, complete and **final evaluation submit** (explains irreversibility); Submit disabled until the form is valid |
| Forgiveness | Failed sends keep the text; voice text lands in an editable box; upload errors name the rule that failed |

## Visual system
Indigo `#4338ca` (brand), teal `#0d9488` (students), amber `#d97706` (companies), night `#0b1020` (hero). System font stack (no font download on the critical path). Radius 14 px, soft shadow. Dark hero for 3D contrast; app screens light.

## 3D landing page
- **Concept:** a dotted globe ("where you are") with glowing arcs from teal student nodes to amber company nodes; small white packets travel along the arcs ("connection").
- **Layout:** headline + two CTAs on the left (solid dark background, white text — readable regardless of canvas); canvas on the right (stacked below on mobile, 340 px high). The canvas is `aria-hidden` with a text alternative on the wrapper.
- **Performance budget:** ~1,100 points + 4 line arcs + ~12 small meshes, no textures or models. `HeroVisual` waits for first paint + `requestIdleCallback`, then dynamic-imports three/R3F (code-split). `dpr` capped at 1.5, `powerPreference: low-power`, render loop paused when off-screen (IntersectionObserver) or tab hidden.
- **Fallbacks:** reduced motion → static frame; no WebGL or Save-Data → CSS gradient sphere.
- **Interaction:** slow auto-rotate, pointer parallax; never captures scroll (`touch-action: pan-y`).

## User flows

**Student**
1. Landing → *I'm a student* → register (name, email, password, institution, program, level, recovery phone) → `/student`.
2. Discover: *Use my current location* (permission prompt → on denial, message + place search + tap/drag pin) → results sorted by distance, filtered by radius/skills/text → marker preview → *View & apply*.
3. Apply: company overview, address + digital address, phone, socials, gallery; form shows only the requirements this vacancy configured; uploads intro letter (+ CV/ID if required) → confirm dialog → submit.
4. Application workspace: status badge, chat (type or dictate), evaluation panel.
5. Introductory letter: generate from `/student/intro-letter`, print it, and optionally upload the officially issued copy.
6. After HR marks **Completed**: upload evaluation form → *Send form to HR* → waits → sees the sealed, read-only result → uploads the sealed copy to university records.
7. During attachment: submit weekly progress reports, read attendance and HR remarks, message the organization, review the internship and print completion certificates. All updates arrive in `/student/notifications`.

**Company / HR**
1. Register (company + contact) → complete the organization profile (overview, sector, culture, photos, address, digital address, phone, map pin, socials) → add departments with exact slot counts and skills → create opportunities with applicant requirements → self-review and publish from `/company/review`.
2. Applications list → open application: read letter/CV, chat, move through statuses (confirm on accept/reject/complete).
3. Monitor interns: record attendance, review weekly reports, and respond to student reviews from `/company/interns`.
4. After completion: open the student's form, rate 5 criteria, remarks, recommendation, optional signed copy → *Review & submit…* → irreversible-action dialog → locked. Issue the completion certificate from `/company/interns`.
5. Track programme performance in `/company/analytics` and export applications as CSV.

**Implementation notes** — The company profile editor, department/vacancy editor, review/publish screen, applicant list and workspace, intern monitoring, attendance, weekly-report review and evaluation screens are all built. The student and HR dashboards share `components/workflows/*` for evaluations, reports and attendance so the same records render with role-appropriate actions.

## Google Maps UX
- Primary button *📍 Use my current location* → browser/OS permission → blue draggable pin.
- Denied/unavailable: inline info message that explains the alternatives; **place search** (Geocoding) and **tap-to-drop pin** always available.
- Radius select (10–200 km); server returns distance; amber markers for vacancies; clicking a marker or list card selects both and opens an info window (title, company, slots, distance, *View & apply*).
- Mobile: Map/List tabs (one pane at a time); desktop: list left, sticky map right.
- Missing API key: banner, list still works.

## Talk-to-text chat UX
```
┌─────────────────────────────────────────────┐
│ messages (role=log, aria-live=polite)       │
│            ┌──────────────┐                 │
│            │ Hi, I applied│ 10:02 · Read    │
│ ┌──────────┴─┐                              │
│ │ Welcome!   │                              │
│ └────────────┘                              │
├─────────────────────────────────────────────┤
│ 🎙 …and I can start on the fifth  (live)    │
│ [ textarea: editable text            ] 🎙 Send│
│ Enter to send · Shift+Enter new line        │
└─────────────────────────────────────────────┘
```
States: **idle** (🎙) → **requesting** (permission prompt, button disabled, status text) → **listening** (red pulsing ■, live interim preview) → finished phrases are appended to the textarea → user edits → Send. Errors map to plain language (blocked mic, no mic, no speech heard, offline). Unsupported browsers hide the mic and keep typing. Sending is never automatic.

## Sign-in & password recovery (MUI)

- Sign-in is role-agnostic: one form serves Students and Organization (HR). It shows email, password with Show/Hide, a Remember me checkbox and a **Forgot password?** link; it redirects to `/student` or `/company` from the token role. Unchecked *Remember me* keeps the refresh session only for the browser session (session cookie); checked persists it for 30 days.
- **Forgot password** (`/forgot-password`) is a 4-step flow: 1) choose **Email** or **Phone (SMS)** and enter the registered email/phone → 2) 6-digit code (10-min expiry, resend cooldown, "use the other option" switch) → 3) new password + confirmation → 4) success → back to sign-in. If email delivery fails, the email endpoint automatically tries the account's linked recovery phone when present.
- Backend endpoints: `POST /api/auth/forgot-password` (email; auto-falls back to SMS), `POST /api/auth/forgot-password/phone` (SMS), `POST /api/auth/forgot-password/verify`, `POST /api/auth/reset-password` (accepts either `email` or `phone`). Responses are intentionally generic for unknown identifiers (no account enumeration); SMS codes are only sent to a phone already linked to an account. OTPs are hashed, never returned or logged. In development without SMTP/SMS credentials, messages land in `apps/web/.mail-outbox/` / `apps/web/.sms-outbox/` (git-ignored) so the flow is testable.
- UI uses Material UI (`@mui/material`, Emotion) for the auth screens, with loading, error and success states; the rest of the portal keeps its existing design system.

## Screens inventory

### Authentication
Landing · Sign in (MUI, role-agnostic) · Forgot password (email/SMS → OTP → new password) · Register (role tabs).

### Student dashboard (`/student`)
| Route | Screen |
|---|---|
| `/student` | Dashboard: counts, pending documents, deadlines, recommendations, attendance summary |
| `/student/profile` | Profile editor (academic details, skills, photo, recovery phone) |
| `/student/opportunities` | Searchable internship opportunities |
| `/student/directory` | Published organization directory |
| `/student/map` | Map discover (OpenStreetMap/Leaflet) |
| `/student/applications` | My applications |
| `/student/applications/[id]` | Application workspace, status, chat and evaluation |
| `/student/apply/[id]` | Apply form |
| `/student/find-industries` | Industry discovery |
| `/student/intro-letter` | Generate/print introductory letter, history, issued-copy upload |
| `/student/evaluations` | Send institution form to HR, read sealed result, submit to university records |
| `/student/reports` | Submit weekly progress reports and read HR remarks |
| `/student/attendance` | Read-only attendance history and summary |
| `/student/notifications` | Notification centre |
| `/student/messages` | Unified application messaging inbox |
| `/student/reviews` | Rate internships, read HR feedback, print certificates |
| `/student/settings` | Account identity, password change, PWA install |

### Organization (HR) dashboard (`/company`)
| Route | Screen |
|---|---|
| `/company` | Dashboard: profile completeness, pipeline counts, recent applications, notifications, activity |
| `/company/analytics` | Analytics summary, application funnel, vacancy table, CSV export |
| `/company/profile` | Organization profile editor and map pin |
| `/company/review` | Profile completeness, self-review, publish/unpublish |
| `/company/vacancies` | Departments and internship opportunity editor |
| `/company/applications` | Manage applications |
| `/company/applications/[id]` | Application workspace, status, chat and evaluation |
| `/company/interns` | Accepted/completed interns, review responses, certificates |
| `/company/reports` | Review weekly reports (approve / request corrections) |
| `/company/attendance` | Record and manage intern attendance |
| `/company/evaluations` | Open intern forms and submit sealed evaluations |
| `/company/messages` | Unified application messaging inbox |
| `/company/notifications` | Notification centre |
| `/company/settings` | Account identity, password change, PWA install |

Shared client views: `ApplicationList`, `ApplicationWorkspace`, `ChatPanel`, `EvaluationPanel`, `MessagesInboxView`, `NotificationsView`, `SettingsView`, and the role-aware `workflows/EvaluationsView`, `workflows/ReportsView`, `workflows/AttendanceView`.
