# LendLoop

**Borrow what you need. Lend what you don’t.**

A neighbourhood tool-lending board: neighbours list tools they are
willing to lend, request to borrow from each other, and receive
automated notifications and overdue reminders via n8n.

Built with **Next.js (App Router) + Clerk + Convex + n8n + TypeScript**.

> **Disclosure:** LLM assistance was used to write this code (the
> assignment explicitly allows this). Architecture, security decisions
> and trade-offs are documented below so they can be walked through
> and defended in review.

## What it does

- **Public page** (`/`): LendLoop name + tagline, a read-only list of
  available tools (**name and category only — no owner details**),
  pulled from Convex, and a “Sign in to lend or borrow” button wired
  to Clerk.
- **Authenticated dashboard** (`/dashboard`):
  - List a tool (name, category, condition, short description).
  - Browse all tools with availability status, filterable by category.
  - Request to borrow a tool for a date range.
  - Approve/decline requests on your own tools; cancel your own
    pending requests; mark loans returned.
  - Views: **All tools**, **My listings** (edit/delete), **My
    requests**, **Incoming requests**.
  - Loans show their last automation activity (e.g. “Reminder sent
    2026-12-19”).
- **Roles**:
  - `admin` — remove any listing, view all loans, mark a lender as
    **Trusted Lender**.
  - `user` — create/edit/delete only their own listings; act only on
    requests involving their own tools or their own borrowing.
  - **RBAC is enforced inside Convex functions** (`convex/lib/auth.ts`
    + checks in every mutation), not just by hiding UI buttons.
- **Automation (n8n)** — three exported workflows in [`n8n/`](./n8n):
  1. **Request notification**: Convex calls an n8n webhook whenever a
     borrow request is created or changes status; the workflow
     verifies the signature, dedupes, and notifies the relevant user
     (mock/logged notification — swap in Email/Slack/Discord with n8n
     credentials).
  2. **Overdue reminders**: a daily scheduled workflow fetches overdue
     loans from a signed Convex HTTP endpoint, reminds each borrower
     (mock), and writes the reminder status back to Convex.
  3. **Error handler**: an error-trigger workflow so automation
     failures are visible, never silent.

## Architecture

```
Browser ── Clerk (auth, JWT template "convex")
   │
   ▼
Next.js App Router ── Convex React client (authenticated queries/mutations)
   │
   ▼
Convex
  ├─ schema: users / tools / borrowRequests / automationEvents
  ├─ queries & mutations with server-side RBAC + input validation
  ├─ scheduler -> internal action -> HMAC-signed webhook -> n8n
  └─ HTTP actions (/overdue-loans, /reminder-status) <- signed calls <- n8n
```

- `convex/schema.ts` — tables and indexes. `users` stores only the
  Clerk subject id, role and trusted-lender flag — **no email or name**
  (identity stays in Clerk).
- `convex/tools.ts`, `convex/requests.ts`, `convex/users.ts` — public
  API. Every mutation validates input (`convex/lib/validation.ts`)
  and authorisation before touching data.
- `convex/webhooks.ts` — outbound notifications: data-minimised
  payload (ids/type/status only), HMAC-signed, bounded retries with
  backoff, failures recorded in `automationEvents`.
- `convex/http.ts` + `convex/automation.ts` — inbound signed HTTP
  endpoints for the overdue workflow; internal functions only, so the
  HMAC-verified HTTP layer is the sole entry point.
- `convex/lib/security.ts` — HMAC-SHA256 sign/verify with timestamp
  freshness (5-minute window) and constant-time comparison.
- `app/`, `components/` — minimal UI. Without Clerk/Convex keys the
  app renders in a clearly-labelled **setup mode** instead of
  crashing, which keeps fresh clones and CI buildable.

## Security & data-minimisation decisions

- **Public data is minimal**: the landing-page query returns tool
  name + category only. Owner ids, descriptions and borrower data
  never reach unauthenticated browsers.
- **No PII in Convex**: no emails/names stored; webhook payloads carry
  internal ids, event type and status only. A real notification
  channel would resolve `recipientUserId` to contact details inside
  n8n’s credential store, not via the payload.
- **Server-side RBAC everywhere**: ownership/role checks live in the
  Convex functions themselves; the client cannot talk its way around
  them. Admin bootstrap is via the `ADMIN_CLERK_IDS` deployment env
  var (comma-separated Clerk user ids), so no database surgery is
  needed to create the first admin.
- **Signed automation both directions**: every Convex↔n8n call is
  HMAC-SHA256 signed over `timestamp.payload` and verified with a
  freshness window (tamper- and replay-resistant). The shared secret
  lives only in environment variables / n8n credentials — it is not
  in code and not in the exported workflow JSON (workflows read
  `$env.LENDLOOP_WEBHOOK_SECRET`).
- **Idempotency**: notification events have stable ids
  (`requestId:eventType:updatedAt`) deduped in n8n; reminder
  write-backs carry `reminder:<requestId>:<date>` keys deduped in
  Convex via `automationEvents`. Retries never double-notify or
  double-record.
- **Failure visibility**: outbound webhooks retry 3× with backoff and
  record final failures; n8n HTTP nodes retry on failure; both
  workflows should be pointed at the error-handler workflow.
- **Input validation**: category/condition allow-lists, length caps,
  strict `YYYY-MM-DD` date ranges (≤60 days), no borrowing your own
  tool, no duplicate pending requests, no deleting a tool mid-loan.

## Setup

Prerequisites: Node 20+, a Clerk account, a Convex account, Docker
(for local n8n) or n8n Cloud.

### 1. Install

```bash
npm install
cp .env.example .env.local
```

### 2. Clerk

1. Create a Clerk application; copy the publishable + secret keys into
   `.env.local`.
2. In Clerk, create a **JWT template named `convex`** (Clerk dashboard
   → JWT templates → New → Convex preset).
3. Note your Clerk Frontend API URL (e.g.
   `https://your-app.clerk.accounts.dev`) for step 3.

### 3. Convex

```bash
npx convex dev        # creates/links a deployment, writes NEXT_PUBLIC_CONVEX_URL,
                      # and regenerates convex/_generated/*
npx convex env set CLERK_JWT_ISSUER_DOMAIN https://your-app.clerk.accounts.dev
npx convex env set ADMIN_CLERK_IDS user_your_clerk_id   # optional, comma-separated
npx convex env set N8N_WEBHOOK_SECRET "$(openssl rand -hex 32)"
# after n8n is running (step 4):
npx convex env set N8N_REQUEST_WEBHOOK_URL https://your-n8n.example/webhook/lendloop-request
```

> The committed `convex/_generated/*` files are minimal placeholders
> so the repo typechecks before first setup; `npx convex dev`
> replaces them with real generated types.

### 4. n8n

```bash
cp .env.example .env   # set LENDLOOP_WEBHOOK_SECRET (same value as Convex)
                       # and CONVEX_HTTP_URL=https://<deployment>.convex.site
docker compose up -d
```

Open http://localhost:5678, create the owner account, then import the
three workflows from `n8n/` (**Workflows → Import from file**). In
each of the first two workflows’ **Settings**, set **Error Workflow**
to *LendLoop - Error Handler*, then activate them.

Notes:

- Convex (cloud) cannot call `localhost`. For local development,
  expose n8n with a tunnel (ngrok/cloudflared), set `WEBHOOK_URL` in
  `.env` to the tunnel URL, restart compose, and use the tunnel URL
  for Convex’s `N8N_REQUEST_WEBHOOK_URL`. n8n Cloud avoids this.
- Code nodes use `require('crypto')` and `$env.*`; the compose file
  sets `NODE_FUNCTION_ALLOW_BUILTIN=crypto` and
  `N8N_BLOCK_ENV_ACCESS_IN_NODE=false` accordingly.
- To use a real notification channel, replace the mock Code nodes
  with Email/Slack/Discord nodes and store credentials in n8n —
  never in the exported JSON.

### 5. Run the app

```bash
npm run dev           # http://localhost:3000
```

Sign up, list a tool, then sign up as a second user (incognito
window) to request it and watch the notification workflow fire. To
see overdue reminders, approve a loan with an end date in the past
(or temporarily edit the schedule) and run the overdue workflow
manually once.

## Environment variables

| Variable | Where | Purpose |
|---|---|---|
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | `.env.local` | Clerk browser key |
| `CLERK_SECRET_KEY` | `.env.local` | Clerk server key (middleware) |
| `NEXT_PUBLIC_CONVEX_URL` | `.env.local` | Convex deployment URL (`.convex.cloud`) |
| `CLERK_JWT_ISSUER_DOMAIN` | Convex env | Clerk Frontend API URL for JWT verification |
| `ADMIN_CLERK_IDS` | Convex env | Comma-separated Clerk ids granted `admin` |
| `N8N_REQUEST_WEBHOOK_URL` | Convex env | n8n request-notification webhook URL |
| `N8N_WEBHOOK_SECRET` | Convex env | Shared HMAC secret |
| `LENDLOOP_WEBHOOK_SECRET` | n8n `.env` | Same secret, n8n side |
| `CONVEX_HTTP_URL` | n8n `.env` | Convex HTTP actions URL (`.convex.site`) |
| `WEBHOOK_URL` | n8n `.env` | Public base URL for n8n webhook URLs |

## Verification

```bash
npm run typecheck
npm run lint
npm run build
```

These pass **without** real Clerk/Convex credentials (setup mode).
Live behaviour — Clerk sign-in, Convex queries/mutations, webhook
delivery, n8n executions — requires the accounts/keys above and was
not exercised against real services during development. The n8n
workflow JSON is import-ready but likewise needs a live n8n +
Convex pair to execute end-to-end.

## What I would change for production

- **Real notifications**: replace mock notifiers with email/push via
  n8n credentials; resolve recipient contact details server-side;
  add per-user notification preferences and quiet hours.
- **Contact exchange**: borrowers/lenders currently cannot see each
  other’s details. Add a deliberate, consent-based reveal (e.g. only
  after approval, only to the two parties) rather than exposing PII
  in listings.
- **Availability model**: move from a boolean to date-range
  reservations with overlap checks across approved loans, plus
  waitlists. Add indexes/pagination before catalogue growth hurts.
- **Trust & safety**: ratings after completed loans, report/block,
  admin audit log for removals/trust changes, rate limiting on
  mutations and webhook endpoints.
- **Secrets & ops**: rotate the webhook secret on a schedule (support
  two active secrets during rotation), move n8n to a hosted instance
  with backups, alert on `automationEvents` failures, add Sentry /
  structured logging and uptime checks on the HTTP endpoints.
- **Data lifecycle**: retention policy for automation events and
  completed loans, account deletion flow (Clerk + Convex), and a
  privacy notice covering what is stored and why.
- **Testing**: Convex function tests for every RBAC rule, contract
  tests for the signed webhook payloads, and an end-to-end happy
  path (list → request → approve → overdue reminder → return).
