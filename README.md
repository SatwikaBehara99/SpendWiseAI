# SpendWise AI — Personal & Family Finance Platform (Web + Android)

SpendWise AI is a full-stack personal and shared family finance management platform built with **Next.js 16 (App Router)** for the web, **React Native + Expo SDK 54 (Expo Router)** for Android, and **Supabase Cloud (PostgreSQL + Row-Level Security + Auth + Storage)** as a single shared backend, featuring server-side **Google Gemini** spending insights and Indian Rupee (`INR / ₹`, `en-IN`) formatting across both platforms.

---

## Architecture Overview

```text
┌─────────────────────────────┐      ┌──────────────────────────────────┐
│     Next.js 16 Web App      │      │   React Native + Expo Android    │
│  src/app/(auth) & (app)     │      │   mobile/app/(auth) & (tabs)     │
│  SSR + Recharts + Tailwind  │      │   Expo Router + RN SVG + Camera  │
└──────────────┬──────────────┘      └───────────┬──────────────┬───────┘
               │ SSR Cookies (@supabase/ssr)     │ Direct RLS   │ Bearer JWT
               │                                 │ Queries      │ (/api/ai/insights,
               │                                 ▼              │  /api/export/csv)
               ├─────────────────────────────────┼──────────────┘
               ▼                                 ▼
┌──────────────────────────────────────────────────────────────────────┐
│                   Next.js Backend API & Proxy Layer                  │
│  • src/proxy.ts (Next 16 session refresh & route guard)              │
│  • src/lib/supabase/api-auth.ts (Cookie OR Bearer JWT auth resolver) │
│  • POST /api/ai/insights  -> Server-only Google Gemini (@google/genai)│
│  • GET  /api/export/csv   -> RFC-4180 + Formula-Safe CSV export      │
└──────────────────────────────────┬───────────────────────────────────┘
                                   │
                                   ▼
┌──────────────────────────────────────────────────────────────────────┐
│                Shared Supabase Cloud PostgreSQL Backend              │
│  • Auth: PKCE email confirmation, password reset, deep linking       │
│  • PostgreSQL (9 tables) + RLS policies (`is_workspace_member`,      │
│    `has_workspace_role`, `accept_workspace_invitation` RPC)           │
│  • Storage: Private `receipts` bucket (<workspace_id>/<user_id>/...) │
└──────────────────────────────────────────────────────────────────────┘
```

### Shared Business Logic (No Duplication)

Pure TypeScript modules inside `src/` (database types, Zod schemas, dashboard/analytics/budget/bill math, receipt path validation, and CSV escaping) have zero Next.js or DOM dependencies and are imported directly by both the Web app (`@/...`) and the Expo Android app (`@shared/...` via `mobile/metro.config.js` and `mobile/tsconfig.json`).

---

## Verified Technology Stack

- **Web**: Next.js `16.5.1` (App Router, Turbopack, `cacheComponents`, `proxy.ts`), React `19.3.1`, TypeScript, Tailwind CSS v4, shadcn/ui (`@base-ui/react`), Recharts `3.11.3`, Lucide React
- **Mobile (Android)**: Expo SDK `54` (`expo ~54.0.38`), React Native `0.81.5`, Expo Router `~6.0.24`, TypeScript, `expo-secure-store` (chunked Keystore adapter), `react-native-svg`, `expo-image-picker`, `expo-notifications`, `expo-file-system`, `expo-sharing`, `expo-web-browser`
- **Backend & Data**: Supabase Cloud (`@supabase/supabase-js`, `@supabase/ssr`), PostgreSQL with Row-Level Security, Supabase Storage (`receipts` bucket)
- **AI & Validation**: `@google/genai` (server-side only in `src/lib/gemini/insights.ts`), Zod `^4.6.7`
- **Deployment Targets**: Vercel (Web + `/api/*`), Expo EAS (`mobile/eas.json` preview APK / production AAB)

---

## Core Features (Web & Android)

1. **Authentication & Security**: Email sign-up/sign-in, PKCE confirmation callback (`/auth/callback` on Web, `spendwise://auth/callback` deep link on Android), confirmation resend, forgot/reset password, and encrypted Android session persistence (`ChunkedSecureStoreAdapter` handling keys > 2 KB in `expo-secure-store`).
2. **Financial Dashboard**: Live RLS-scoped KPI cards (`INR ₹`), 6-month income vs. expenses chart, category spending breakdown, and recent transactions with empty states and loading skeletons.
3. **Transactions & Receipts**: Full income/expense CRUD, Zod validation (including transaction-type/category matching), search & multi-filter queries, pagination, camera/gallery receipt upload to the private `receipts` Storage bucket (`<= 5 MB` JPEG/PNG/WebP/PDF), and short-lived signed URL previews.
4. **Categories**: 18 system categories plus custom workspace income/expense categories with color presets and owner/admin delete enforcement.
5. **Monthly Budgets**: Overall monthly cap and per-category limits with real-time utilization bars, remaining rupee calculation, and threshold alert badges (`healthy`, `warning`, `exceeded`).
6. **Bills & Subscriptions**: Due-date tracking, monthly recurring equivalent calculations, **Mark Paid** (logs expense transaction + advances `next_due_date` with month-end clamping), pause/resume, and local Android notification reminders (`expo-notifications`).
7. **Analytics & CSV Export**: `3m` / `6m` / `12m` / `all` period cashflow trends, payment-method breakdown, and formula-injection-safe RFC-4180 CSV downloads (`/api/export/csv`).
8. **AI Spending Insights**: Server-side Google Gemini analysis (`POST /api/ai/insights`) reading only aggregated metrics under RLS and storing structured recommendations in `ai_insights`. Fails gracefully (`503`) if `GEMINI_API_KEY` is unconfigured.
9. **Personal & Family Workspaces**: Automatic Personal workspace creation on signup (`on_auth_user_created` DB trigger), workspace switcher, family workspace creation, email invitations (`accept_workspace_invitation` RPC), and role-based access (`owner`, `admin`, `member`, `viewer`).
10. **Theme & Accessibility**: Light and Dark themes on both Web and Android (plus System preference on Android), responsive desktop/mobile drawers, scrollable modals, and consistent `en-IN` (`₹`) formatting.

---

## Database & Security Architecture

PostgreSQL schema and RLS definitions live in `supabase/migrations/`:
- `0001_initial_schema.sql`: 9 tables (`profiles`, `workspaces`, `workspace_members`, `workspace_invitations`, `categories`, `transactions`, `budgets`, `bills_subscriptions`, `ai_insights`) + signup profile/workspace trigger.
- `0002_rls_policies.sql`: Strict workspace membership & role RLS policies (`is_workspace_member`, `has_workspace_role`, `accept_workspace_invitation`) with `search_path = public` and minimal function grants.
- `0003_storage_receipts.sql`: Private `receipts` bucket enforcing `<workspace_id>/<user_id>/<filename>` object paths, 5 MB limit, and allowed MIME types.
- `0004_ai_usage_events.sql`: Append-only `ai_usage_events` ledger + atomic `SECURITY DEFINER` RPCs (`reserve_ai_insight_quota`, `finalize_ai_usage_event`) with transaction-scoped advisory locks enforcing 30s cooldown, 5/hr failed-attempt cap, 5/hr per-user quota, and 10/24h per-workspace quota.
- `seed.sql`: Idempotent system income and expense categories (`ON CONFLICT DO NOTHING`).

Key security invariants:
- No `SUPABASE_SERVICE_ROLE_KEY` or `GEMINI_API_KEY` exists in browser bundles or the Android app.
- Android accesses AI insights and CSV exports through `/api/*` using short-lived `Authorization: Bearer <access_token>` verified by `resolveApiAuthContext`.
- Client-supplied workspace IDs and receipt paths are validated against RLS memberships and strict UUID path regexes.

---

## Performance Engineering Decisions

1. **Middleware Prefetch Short-Circuit**: `src/lib/supabase/middleware.ts` skips duplicate remote `supabase.auth.getUser()` calls on Next.js `<Link>` prefetch requests (`Next-Router-Prefetch: 1` / `Purpose: prefetch`) when an auth cookie exists, letting Server Components verify the user once on actual render.
2. **Next.js 16 Dynamic Connection Boundaries**: Added `await connection()` before auth/time-sensitive server checks in `src/app/(app)/layout.tsx`, `src/lib/auth/workspace.ts`, and `src/app/page.tsx` to satisfy `cacheComponents` and `partialPrefetching` without static-prerender `Date.now()` errors.
3. **Code-Split Charts**: Dynamically loaded heavy Recharts visualizations via `next/dynamic(..., { ssr: false })` in `src/components/charts/lazy-charts.tsx`, reducing the largest client JS chunk from `415 KB` to `354.5 KB`.
4. **Query Deduplication & Instant Skeletons**: Removed the extra `categories` count query from non-dashboard routes (moving it into `dashboard/page.tsx`'s `Promise.all`) and added `loading.tsx` streaming skeletons across all 8 authenticated app routes.
5. **Paginated Queries**: Both Web (`10/page`) and Android (`15/page` Load More) paginate transaction history via Supabase `.range()`.

---

## Local Setup

### Prerequisites
- Node.js 20 LTS (or Node 22+) and npm
- Supabase Cloud project with migrations `0001`–`0003` and `seed.sql` executed
- Optional: Google Gemini API key (`GEMINI_API_KEY`) for `/insights`

### 1. Web App (`D:\Projectss\SpendWiseAI`)
```bash
cp .env.local.example .env.local
# Fill NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, NEXT_PUBLIC_APP_URL, GEMINI_API_KEY
npm install
npm run dev
```

In **Supabase Dashboard -> Authentication -> URL Configuration**:
- Site URL: `http://localhost:3000`
- Redirect URLs: `http://localhost:3000/auth/callback`, `spendwise://auth/callback`
- Email OTP Expiry: `600` seconds (recommended minimum 10 minutes)

### 2. Android App (`mobile/`)
```bash
cd mobile
cp .env.example .env
# Fill EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY, and EXPO_PUBLIC_API_URL (http://10.0.2.2:3000 for Android emulator)
npm install
npm run typecheck
npx expo start --android
```

---

## Testing & Verification Commands

### Web
```bash
npm run lint
npx tsc --noEmit
npm run build
```

### Unit Tests (Web + Mobile Shared Logic)
```bash
npx tsc --noEmit false --rootDir . --module commonjs --moduleResolution node --target es2022 --esModuleInterop --strict --skipLibCheck --outDir .tmp-all-tests src/lib/auth/__tests__/auth.test.ts src/lib/finance/__tests__/summary.test.ts src/lib/validations/__tests__/transaction.test.ts src/lib/finance/__tests__/mvp-modules.test.ts mobile/__tests__/mobile.test.ts
node --test .tmp-all-tests/src/lib/auth/__tests__/auth.test.js .tmp-all-tests/src/lib/finance/__tests__/summary.test.js .tmp-all-tests/src/lib/validations/__tests__/transaction.test.js .tmp-all-tests/src/lib/finance/__tests__/mvp-modules.test.js .tmp-all-tests/mobile/__tests__/mobile.test.js
```

### Android Verification & APK Build
```bash
cd mobile
npx expo-doctor
npm run typecheck
npx expo export --platform android --output-dir dist-verify
```

To build an installable Android APK in the cloud using `mobile/eas.json`:
```bash
cd mobile
npx eas-cli login
npx eas-cli build -p android --profile preview
```
*(Building locally with Gradle instead requires Android Studio / Android SDK + `ANDROID_HOME` configured and `npx expo prebuild --platform android`.)*

---

## Web Deployment (Vercel)

1. Connect the GitHub repository to Vercel (root directory `.`).
2. Configure environment variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_APP_URL`, and `GEMINI_API_KEY`.
3. Add the production `https://<your-domain>/auth/callback` URL to Supabase Authentication Redirect URLs.

---

## Interview Architecture Highlights

- **Single Source of Truth Across Web & Mobile**: Reused pure TypeScript domain logic, Zod validators, and Supabase RLS rather than duplicating validation rules or maintaining a second backend server.
- **Defense-in-Depth Auth & RLS**: Middleware session refresh is paired with `React.cache`-scoped Server Component validation, private Storage object-path regexes, and zero trust in client workspace IDs.
- **Hybrid Mobile + Server Security**: Android talks directly to Supabase for low-latency RLS-protected reads/writes and delegates secret-bearing workloads (`GEMINI_API_KEY`, CSV streaming) to authenticated Next.js Route Handlers via Bearer JWTs.
- **Android Keystore Session Chunking**: Implemented `ChunkedSecureStoreAdapter` around `expo-secure-store` so encrypted JWT payloads larger than Android Keystore's ~2 KB entry limit persist reliably without reverting to unencrypted storage.

---

## Android APK Installation, Permissions & Security Architecture

### Installing the Preview APK
1. Download the `.apk` artifact directly from the EAS build link on your Android device (Android 8.0+ / API 26+).
2. When prompted by Android Settings, allow installs from your browser/file manager for this session, complete installation, and turn the permission back off afterward.
3. On Android 15/16 edge-to-edge devices, the bottom tab bar and standalone Stack screens automatically adapt to both **gesture navigation** and **3-button system navigation** via `react-native-safe-area-context`.

### Permissions Declared (`mobile/app.json`)
SpendWise AI uses strict least-privilege Android permissions:
- `INTERNET`: Required for Supabase Auth/PostgreSQL/Storage and Next.js `/api/*` HTTPS calls.
- `CAMERA`, `READ_MEDIA_IMAGES`, `READ_EXTERNAL_STORAGE`: Used only when capturing or picking receipt photos/PDFs to upload to the private `receipts` bucket.
- `POST_NOTIFICATIONS`: Used only when scheduling local due-date reminders for recurring bills (`expo-notifications`).
- **Explicitly Blocked:** `RECORD_AUDIO` and `SYSTEM_ALERT_WINDOW` are blocked via `android.blockedPermissions` (`tools:node="remove"`), `microphonePermission` is `false`, and `android:allowBackup` is `false`.

### Why Sideload Warnings Appear (Reputation vs. Application Security)
When installing an `.apk` outside Google Play, Android Chrome displays **"File might be harmful"** and Android/OEM installers (Play Protect or device security scanners) may display **"Possible risk detected"** or **"Security scan warning"**.
- **Why this happens:** Any `.apk` downloaded directly from the web and signed with a private EAS internal keystore lacks Google Play Store provenance and Play Protect reputation—unlike `.aab` releases signed via Google Play App Signing.
- **What is enforced inside the app:** Zero `GEMINI_API_KEY` or `SUPABASE_SERVICE_ROLE_KEY` secrets are bundled, `allowBackup` is disabled, sessions stay encrypted in Android Keystore (`expo-secure-store`), implicit `#access_token` deep links are rejected, HTTPS is enforced for production API calls, and all database/storage access is protected by PostgreSQL RLS.
- **Public distribution recommendation:** Use the `production` profile (`buildType: "app-bundle"`) in `mobile/eas.json` and distribute through Google Play Store / Internal Testing to remove sideload provenance warnings.

### GitHub Releases & APK Verification Workflow
A manual workflow at `.github/workflows/android-release.yml` automates verification and **Draft** GitHub Release creation without storing credentials in the repository:
1. Configure GitHub Repository Secret `EXPO_TOKEN` and Repository Variables `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, and `EXPO_PUBLIC_API_URL`.
2. Trigger **Android APK Release** (`workflow_dispatch`) with a release tag (e.g., `mobile-v1.0.0`) and `create_draft_release: true`.
3. The workflow runs shared web/mobile tests, `tsc --noEmit`, `expo install --check`, and `expo-doctor`, builds a signed EAS `preview` APK, verifies it with `node scripts/verify-apk.mjs <apk>`, generates `SHA256SUMS.txt`, and uploads both to a Draft GitHub Release for manual review.

Local standalone APK verification (requires no Android SDK installation):
```bash
node scripts/verify-apk.mjs path/to/SpendWiseAI.apk
```

### Mobile Dependency Security Posture
After applying compatible non-breaking updates and targeted overrides, `npm audit` in `mobile/` currently reports **21 remaining advisories** (**18 High**, **3 Moderate**, **0 Critical**) across five transitive dependency areas:
- **Build-time / CLI tooling (not bundled into the compiled Android APK):** `tar` (via `@expo/cli`), `image-size` (via Metro local asset bundling), and `plist` (via iOS `@expo/config-plugins` / `xcode`).
- **Runtime-bundled transitive dependencies:** `decode-uri-component` (via `expo-router` / `query-string`) and `css-what` (via `react-native-svg` / `css-select`).

Compatibility constraints with **Expo SDK 54** (including pure-ESM upstream patches, Node.js engine requirements, and major API changes) prevent safely applying certain upstream fixes without risking breakages in the supported dependency stack. These residual risks have been reviewed and documented—they have **not** been eliminated—and dependency updates will be reassessed during a future Expo SDK upgrade.

---

## Portfolio Screenshots & Demo Video Guide

Recommended screenshots (Light & Dark mode):
1. **Dashboard (Web + Android)**: Monthly Income, Expenses, Balance, Savings Rate, 6-month bar chart, and Category Breakdown in `₹ INR`.
2. **Transactions & Daily Grouping**: Search, type pills, Month/Exact-Date filters, daily `+₹`/`-₹` headers, and receipt preview modal.
3. **Monthly Budgets & Bills**: ₹60,000 budget utilization bar, threshold badges, and recurring bill **Mark Paid** action.
4. **Analytics & Month Comparison**: Current vs. Previous Month comparison card, daily cashflow totals, and CSV export.
5. **AI Insights & Family Workspace**: Server-side Gemini spending recommendations, atomic quota enforcement (`429` cooldown), and Family member role management.

Suggested 60–90s demo video scenes:
1. Sign up & email verification flow (`spendwise://auth/callback` deep link returning straight to Dashboard).
2. Adding ₹60,000 Income and an ₹800 Expense (showing live Balance, Savings, and Budget Remaining update consistently without double-counting).
3. Filtering previous months/dates in Transaction History & viewing Current vs. Previous Month comparison in Analytics.
4. Generating AI Spending Insights via Vercel + Gemini 3.5 Flash Lite and exporting formula-safe CSV.
