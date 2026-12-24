# SpendWise AI
### AI-Powered Personal Finance Management Platform

SpendWise AI is a full-stack personal and shared family finance management platform built with **Next.js 16 (App Router)** for the web, **React Native + Expo SDK 54** for Android, and a shared **Supabase Cloud** backend (`PostgreSQL`, Authentication, Row-Level Security, and Storage), featuring server-side **Google Gemini** spending insights and Indian Rupee (`INR / ₹`, `en-IN`) formatting across both platforms.

- 🌐 **Live Website:** [https://spend-wise-ai-2z5l.vercel.app](https://spend-wise-ai-2z5l.vercel.app)
- 📱 **Android APK (Direct Download):** [Android APK (Direct Download)](https://expo.dev/artifacts/eas/kbHhoWWXYLG5Ka42Ql2_7kuphTfIMOiOKd1bspgNqHk.apk) *(Earlier Preview Build v1.0.0 — see note below)*
- 💻 **GitHub Repository:** [https://github.com/SatwikaBehara99/SpendWiseAI](https://github.com/SatwikaBehara99/SpendWiseAI)

### Direct Android APK Download (`v1.0.0` — Earlier Preview Build)

Copy and paste the direct EAS artifact URL below to download the preview Android APK (`com.satwikabehara99.spendwiseai`):

```text
https://expo.dev/artifacts/eas/kbHhoWWXYLG5Ka42Ql2_7kuphTfIMOiOKd1bspgNqHk.apk
```

> **Build Version Note:** This APK (`v1.0.0`) was built from commit `4e84ded` as an earlier preview build. The latest `main` source code (`51f130a` / `cbb9691`) includes additional **Available Budget vs. Reserved Savings** financial model updates and **Android AI Insights (`GET /api/ai/insights`)** parity changes that are already live on the web app and await the next Android APK build.

---

## Project Overview

Personal finance tools frequently conflate total income with spendable monthly budget, lack consistent multi-device sync, or expose third-party API credentials on client devices. SpendWise AI addresses these problems with a unified architecture:

- **Shared Cloud Backend:** Web and Android read and write to the same Supabase PostgreSQL database and Storage bucket under strict Row-Level Security (RLS).
- **Clear Income vs. Budget Separation:** Treats the user's configured overall monthly spending budget as a spending cap rather than additional income, tracking **Available Budget** (`Monthly Budget - Total Monthly Expenses`) separately from **Reserved Savings** (`Total Monthly Income - Monthly Spending Budget`).
- **Category & Calendar Granularity:** Supports category-level limits without double-counting expenses against the overall budget, custom categories with safe archiving, and calendar-based transaction history normalized to `Asia/Kolkata` (IST).
- **Server-Side AI Insights:** Uses Google Gemini on the Next.js backend (`POST /api/ai/insights`) to generate natural-language spending summaries and savings recommendations from aggregated workspace metrics, without shipping API keys to the browser or Android APK.

---

## Implemented Features

### Financial Management & Budgeting
- **Income & Expense CRUD:** Create, edit, and delete income and expense entries with Zod schema validation (`src/lib/validations/transaction.ts`), search, type/category/date-range filters, pagination (`10/page` on Web, `15/page` Load More on Android), and receipt attachments (`<= 5 MB` JPEG/PNG/WebP/PDF) via Supabase Storage signed URLs.
- **Monthly Overall & Category Budgets:** Configure an overall monthly spending cap and per-category limits (`budgets`), with duplicate-budget prevention, inline edit mode, threshold alerts (`healthy`, `warning`, `exceeded`), and single-count expense aggregation (`src/lib/finance/budgets-math.ts`).
- **Available Budget & Reserved Savings Calculations:** Shared pure calculation engine (`computeMonthlyBudgetPlan` in `src/lib/finance/summary.ts`) powers Dashboard, Monthly Budgets, and Analytics on both platforms:
  - **Total Monthly Income** = sum of all income entries for the selected month.
  - **Monthly Spending Budget** = user-configured overall monthly cap (not increased automatically by added income).
  - **Total Monthly Expenses** = deduplicated sum of all expenses for the selected month.
  - **Available Budget** = `Monthly Budget - Total Monthly Expenses` (primary spendable balance, with negative over-budget warnings).
  - **Reserved Savings** = `Total Monthly Income - Monthly Spending Budget` (switches to a **Budget Shortfall** warning when the budget exceeds income).
- **Custom Categories & Safe Archiving:** 18 seeded system categories (`supabase/seed.sql`) plus workspace custom categories with icon presets and hex colors. Reference checks (`transactions`, `budgets`, `bills_subscriptions`) prevent unsafe deletion of in-use categories, while `is_archived` (`supabase/migrations/0005_categories_archive.sql`) supports Archive/Restore workflows.
- **Calendar-Based Transaction History:** Interactive monthly calendar grids on Web and Android (`mobile/src/components/MonthCalendarCard.tsx`) with per-day income/expense markers, day-tap filtering, Previous/Next day & Today (IST) navigation, and date pre-fill when adding entries.
- **Bills & Subscriptions:** Track recurring bills, monthly recurring equivalents (`src/lib/finance/bills-math.ts`), **Mark Paid** (logs an expense and advances `next_due_date` with month-end clamping), pause/resume states, and local Android due-date reminders (`expo-notifications`).

### Dashboards, Analytics & Workspaces
- **Dashboard & Analytics:** `Asia/Kolkata` (IST) cashflow summaries, 6-month income vs. expenses charts, category expense breakdowns, `3m` / `6m` / `12m` / `all` analytics windows, custom date ranges, current-vs-previous month comparisons, payment-method splits, and formula-injection-safe RFC-4180 CSV export (`/api/export/csv`).
- **Personal & Family Workspaces:** Database trigger (`on_auth_user_created`) provisions each verified user's Personal workspace on signup. Users can create Family workspaces, send email invitations (`accept_workspace_invitation` RPC), switch workspaces, and enforce role permissions (`owner`, `admin`, `member`, `viewer`).
- **Authentication & Themes:** PKCE email verification (`/auth/callback` on Web, `spendwise://auth/callback` deep link on Android), password reset, unverified-session guards, encrypted Android SecureStore session chunking (`ChunkedSecureStoreAdapter`), and Light/Dark themes across Web and Android.

---

## Generative AI Integration (Google Gemini)

AI Spending Insights runs strictly server-side inside Next.js Route Handlers (`src/app/api/ai/insights/route.ts`) using `@google/genai`:

1. **Authenticated Request Flow:**
   - **Web:** Authenticated via SSR Supabase cookies (`@supabase/ssr`).
   - **Android:** Authenticates via `Authorization: Bearer <access_token>` (refreshed within 60s of expiry via `supabase.auth.refreshSession()`) resolved in `src/lib/supabase/api-auth.ts`.
   - `GEMINI_API_KEY` exists exclusively in server environment variables (`src/lib/gemini/client.ts`) and is never bundled into browser JavaScript or the Android APK.
2. **Aggregated Financial Processing & Prompt Isolation:**
   - When the user triggers generation for `30`, `60`, or `90` days (`POST /api/ai/insights`), the server fetches workspace transactions in 1,000-row batches for that IST date window and active bills under RLS.
   - Instead of sending raw transaction logs, the backend computes aggregate metrics (`totalIncome`, `totalExpenses`, `netSavings`, `transactionCount`, top 6 expense categories with share percentages, and `monthlyRecurringBillsEstimate`), sanitizes workspace/category labels (`sanitizePromptLabel`), and wraps the JSON payload inside explicit `<workspace_snapshot_json>` delimiters (`src/lib/gemini/prompt.ts`).
3. **Atomic Quota Enforcement & Structured Output:**
   - Before calling Gemini, PostgreSQL RPC `reserve_ai_insight_quota` (`supabase/migrations/0004_ai_usage_events.sql`) uses transaction-scoped advisory locks to enforce a `30s` cooldown, `5/hour` per-user limit, `10/24h` per-workspace limit, and `5/hour` failed-attempt cap, returning HTTP `429` with `Retry-After` when exceeded.
   - Calls `gemini-3.5-flash-lite` (falling back to `gemini-flash-lite-latest` on model unavailability) with `responseMimeType: "application/json"`, validates the JSON output with Zod (`src/lib/gemini/insights.ts`), and finalizes usage via `finalize_ai_usage_event` (`succeeded` or `failed`).
4. **Persistence & Retrieval:**
   - Validated summaries and `1`–`5` structured recommendations (`title`, `detail`, `priority`, optional `potential_monthly_savings`) are stored in `public.ai_insights` under RLS and fetched by Web (`src/app/(app)/insights/page.tsx`) and Android (`GET /api/ai/insights`).

---

## Technology Stack

| Layer | Technologies Used |
| :--- | :--- |
| **Web Frontend** | Next.js `16.5.1` (App Router, Turbopack, `cacheComponents`, `proxy.ts`), React `19.3.1`, TypeScript `5`, Tailwind CSS v4, `@base-ui/react` (shadcn/ui), Recharts `3.11.3`, Lucide React |
| **Android Application** | React Native `0.81.5`, Expo SDK `54` (`expo ~54.0.38`), Expo Router `~6.0.24`, TypeScript `~5.9.2`, `react-native-svg`, `expo-secure-store`, `expo-image-picker`, `expo-notifications`, `expo-file-system`, `expo-sharing`, `expo-web-browser`, `@expo/vector-icons` |
| **Backend & API** | Next.js Route Handlers (`/api/ai/insights`, `/api/export/csv`, `/api/health`), Server Actions, Zod `^4.6.7`, shared pure TypeScript domain modules (`src/lib/finance/*` imported by Web & Mobile via `@shared/*`) |
| **Database & Storage** | Supabase Cloud PostgreSQL (10 tables across migrations `0001`–`0005` + `seed.sql`), Supabase Storage (`receipts` private bucket) |
| **Auth & Authorization** | Supabase Auth (PKCE flow, email verification, deep linking), PostgreSQL Row-Level Security (`is_workspace_member`, `has_workspace_role`, `accept_workspace_invitation`), Next.js `src/proxy.ts` |
| **Generative AI** | Google Gemini API via `@google/genai` (`^2.32.0`), `gemini-3.5-flash-lite` / `gemini-flash-lite-latest` |
| **Build & Deployment** | Vercel (Next.js Web + API Routes), Expo Application Services / EAS Build (`mobile/eas.json`), GitHub Actions (`.github/workflows/android-release.yml`) |

---

## System Architecture

```mermaid
flowchart TB
  web["Next.js 16 Web App (Vercel SSR & Client)"]
  android["Android App (React Native + Expo SDK 54)"]

  subgraph backend["Next.js Server-Side API Layer (Vercel)"]
    proxy["src/proxy.ts & api-auth.ts (Cookie / Bearer JWT)"]
    aiRoute["/api/ai/insights (GET, POST, DELETE)"]
    csvRoute["/api/export/csv & /api/health"]
  end

  subgraph supabase["Shared Supabase Cloud Backend"]
    auth["Supabase Auth (PKCE & JWT)"]
    pg["PostgreSQL + Row-Level Security (RLS)"]
    storage["Supabase Storage (Private receipts bucket)"]
  end

  gemini["Google Gemini API (GEMINI_API_KEY server-only)"]

  web -->|"SSR Cookies"| proxy
  web -->|"Server Components & Actions"| pg
  web -->|"Signed URLs"| storage

  android -->|"HTTPS + Bearer JWT"| proxy
  android -->|"Direct RLS Queries"| pg
  android -->|"PKCE Deep Link Auth"| auth
  android -->|"Receipt Uploads"| storage

  proxy --> aiRoute
  proxy --> csvRoute
  proxy -->|"Verify JWT"| auth
  aiRoute -->|"RLS Queries & Quota RPCs"| pg
  aiRoute -->|"Server-Side Prompt (GEMINI_API_KEY)"| gemini
```

---

## Installation and Local Setup

### Prerequisites
- **Node.js:** `20 LTS` (or `22+`) and `npm`
- **Supabase Cloud Project:** Free or paid project with Auth, PostgreSQL, and Storage enabled
- **Google Gemini API Key:** Required server-side for `/api/ai/insights` (optional if testing only core finance CRUD)

### 1. Clone the Repository
```bash
git clone https://github.com/SatwikaBehara99/SpendWiseAI.git
cd SpendWiseAI
```

### 2. Configure Supabase Database & Auth
Execute the SQL scripts in the Supabase Dashboard SQL Editor in order:
1. `supabase/migrations/0001_initial_schema.sql` (core 9 tables & signup trigger)
2. `supabase/migrations/0002_rls_policies.sql` (RLS policies & helper RPCs)
3. `supabase/migrations/0003_storage_receipts.sql` (`receipts` private bucket & storage policies)
4. `supabase/migrations/0004_ai_usage_events.sql` (append-only AI usage quota ledger & RPCs)
5. `supabase/migrations/0005_categories_archive.sql` (`is_archived` category archiving column & index)
6. `supabase/seed.sql` (18 default income & expense system categories)

In **Supabase Dashboard → Authentication → URL Configuration**:
- **Site URL:** `http://localhost:3000` (or your Vercel production URL in production)
- **Redirect URLs:**
  - `http://localhost:3000/auth/callback`
  - `spendwise://auth/callback`

### 3. Web Application Setup
```bash
cp .env.local.example .env.local
npm install
npm run dev
```

Update `.env.local` using placeholders (server-side `GEMINI_API_KEY` belongs only here or in Vercel server environment variables):
```env
NEXT_PUBLIC_SUPABASE_URL=YOUR_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
GEMINI_API_KEY=YOUR_GEMINI_API_KEY
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### 4. Android Application Setup (`mobile/`)
```bash
cd mobile
cp .env.example .env
npm install
npm run typecheck
npx expo start --android
```

Update `mobile/.env` using public client values only (**never** add `GEMINI_API_KEY` or `SUPABASE_SERVICE_ROLE_KEY` to `mobile/.env`):
```env
EXPO_PUBLIC_SUPABASE_URL=YOUR_SUPABASE_URL
EXPO_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
EXPO_PUBLIC_API_URL=http://10.0.2.2:3000
```
*(Use `http://10.0.2.2:3000` for an Android emulator targeting your local Next.js server, or `https://spend-wise-ai-2z5l.vercel.app` when targeting production over HTTPS.)*

### Verification Commands
```bash
# Root Web checks & unit/regression tests
npm run lint
npx tsc --noEmit
npm run build
npx tsx --test src/lib/auth/__tests__/auth.test.ts src/lib/finance/__tests__/mvp-modules.test.ts src/lib/finance/__tests__/summary.test.ts src/lib/gemini/__tests__/rate-limit.test.ts src/lib/security/__tests__/security.test.ts src/lib/validations/__tests__/transaction.test.ts mobile/__tests__/mobile.test.ts

# Mobile checks (inside mobile/)
cd mobile
npm run typecheck
npx expo install --check
npx expo-doctor
npx expo export --platform android
```

---

## Security

- **Supabase Authentication:** Enforces email verification (`isUserEmailVerified`), PKCE callback validation (`spendwise://auth/callback`, rejecting legacy `#access_token` fragments), and Android Keystore encrypted session persistence (`ChunkedSecureStoreAdapter` over `expo-secure-store`).
- **PostgreSQL Row-Level Security (RLS):** Every table enforces workspace isolation via `is_workspace_member(workspace_id)` and role checks (`has_workspace_role`), including cross-workspace `category_id` / `bill_id` foreign-key validation on inserts/updates and strict UUID path regexes on the private `receipts` bucket.
- **Server-Side AI & Quota Controls:** `GEMINI_API_KEY` resides exclusively in server-side Vercel/Node environment variables and is never exposed in client bundles or the APK. Atomic PostgreSQL RPCs (`reserve_ai_insight_quota`) prevent concurrent bursts from bypassing rate limits.
- **HTTP & Mobile Hardening:** `next.config.ts` sets `poweredByHeader: false` and security headers (`src/lib/security/headers.ts`); `mobile/app.json` sets `allowBackup: false`, blocks `RECORD_AUDIO` and `SYSTEM_ALERT_WINDOW`, and scopes production mobile API calls to HTTPS (`mobile/src/lib/api-config.ts`).
- **Known Dependency Posture Note:** `npm audit` in `mobile/` retains 21 transitive advisories (18 High, 3 Moderate, 0 Critical) across `tar`, `image-size`, `plist`, `decode-uri-component`, and `css-what` constrained by Expo SDK 54 compatibility and scheduled for reassessment during a future Expo SDK upgrade.

---

## Android APK Installation

To install the earlier preview APK (`v1.0.0`, built from `4e84ded`) on an Android device (`Android 8.0+`):

1. Open the direct APK link: [https://expo.dev/artifacts/eas/kbHhoWWXYLG5Ka42Ql2_7kuphTfIMOiOKd1bspgNqHk.apk](https://expo.dev/artifacts/eas/kbHhoWWXYLG5Ka42Ql2_7kuphTfIMOiOKd1bspgNqHk.apk)
2. Download the `.apk` file to your Android device.
3. Open the downloaded file from your browser or file manager.
4. If Android prompts you, grant the source-specific **"Install unknown apps"** permission for that app only (and optionally disable it again after installation).
5. Keep **Google Play Protect** enabled. *(Because internal EAS `.apk` builds are not distributed through Google Play App Signing, Chrome/Android may display standard sideload warnings.)*

> **Reminder:** This link points to an earlier preview build (`4e84ded`) and does not yet include the latest `main` mobile updates (`51f130a` / `cbb9691`).

---

## Resume-Ready Technical Summary

**SpendWise AI — Full-Stack & Generative AI Finance Platform (Next.js 16, React Native / Expo, Supabase, Google Gemini)**
- Architected a cross-platform Web and Android personal/family finance platform sharing a single Supabase PostgreSQL backend with Row-Level Security (RLS), PKCE authentication, deep-link callbacks, and private receipt storage across 10 database tables.
- Reused pure TypeScript domain logic (`src/lib/finance/*`) across Next.js App Router and Expo SDK 54 to compute `Asia/Kolkata`-normalized monthly budgets (`Available Budget` vs. `Reserved Savings`), category caps, recurring bill schedules, calendar history, and formula-safe CSV exports.
- Built a server-side Google Gemini (`@google/genai`, `gemini-3.5-flash-lite`) spending insights API (`/api/ai/insights`) featuring Bearer JWT / SSR cookie auth, prompt-delimiter sanitization, Zod schema validation, and PostgreSQL advisory-lock quota RPCs while keeping `GEMINI_API_KEY` isolated from client and APK bundles.
