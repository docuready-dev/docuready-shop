# DocuReady Workspace — Serverless Firebase + GitHub Pages Setup Guide

The `/workspace` internal CRM & Cold-Calling portal (`https://docuready.space/workspace`) runs 100% serverless on GitHub Pages backed by Cloud Firestore and Firebase Anonymous Auth (paired with Mobile Number + 6-digit SHA-256 PIN login).

> **Visibility & Crawler Hygiene:** No links or buttons point to `/workspace` anywhere on the public website or in `public/sitemap.xml`, `/workspace/*` injects `noindex, nofollow, noarchive` + `Cache-Control: no-store`, and `public/robots.txt` disallows `/workspace`. Access `/workspace` and `/workspace/admin` directly via URL/bookmark only.

---

## 1. Create Your Free Firebase Project (Spark Plan)

1. Open the [Firebase Console](https://console.firebase.google.com/) and click **Add project** (e.g., `docuready-workspace`). You can keep Google Analytics off.
2. In the left sidebar, open **Build → Firestore Database**, click **Create database**:
   - Choose **Standard edition** (or Native mode), select the closest region (e.g., `asia-south1 (Mumbai)` for lowest latency in India).
   - Start in **Production mode** (we will deploy the included `firestore.rules` immediately below).
3. In the left sidebar, open **Build → Authentication**, click **Get started**:
   - Go to **Sign-in method → Anonymous → Enable → Save**.
   - *(Why? Anonymous Auth gives every browser session a Firebase `request.auth.uid` token so `firestore.rules` never allows unauthenticated reads/writes, while actual staff login, RBAC, lockout, and PIN rotation still run cleanly over Mobile Number + 6-digit SHA-256 PIN.)*
4. Go to **Authentication → Settings → Authorized domains** and make sure:
   - `localhost` (for local development)
   - `docuready.space` (your GitHub Pages custom domain)
   are both listed.

---

## 2. Deploy Firestore Security Rules (`firestore.rules`)

Choose either **Console Paste** or **Firebase CLI**:

### Option A — Firebase Console (1-minute copy & paste)
1. Open `firestore.rules` in the root of this repository and copy its full contents.
2. In Firebase Console go to **Firestore Database → Rules**, paste the contents of `firestore.rules`, and click **Publish**.

### Option B — Firebase CLI (`npx`)
```powershell
npx -y firebase-tools@latest login
npx -y firebase-tools@latest use <YOUR_FIREBASE_PROJECT_ID>
npx -y firebase-tools@latest deploy --only firestore:rules
```

---

## 3. Connect Environment Variables (`.env`)

1. In Firebase Console open **Project settings (gear icon) → Your apps → Web (`</>`)**, register a Web app (e.g., `docuready-web`), and copy the `firebaseConfig` values.
2. Copy `.env.example` to `.env` in the repository root:
   ```env
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=...
   VITE_FIREBASE_PROJECT_ID=...
   VITE_FIREBASE_STORAGE_BUCKET=...
   VITE_FIREBASE_MESSAGING_SENDER_ID=...
   VITE_FIREBASE_APP_ID=...

   # Optional: Webhook URL (e.g., Web3Forms / Formspree / EmailJS endpoint forwarding Hot Lead alerts to desk@docuready.space)
   VITE_ALERT_WEBHOOK_URL=

   # Optional: Google OAuth Web Client ID to auto-upsert pool refill alerts in Google Calendar (ashleyghose28@gmail.com)
   VITE_GOOGLE_CALENDAR_CLIENT_ID=
   ```
   *(If `VITE_ALERT_WEBHOOK_URL` is left blank, routing a lead still saves immediately in Firestore and offers 1-tap `mailto:desk@docuready.space` + 1-tap `wa.me/91...` launch buttons.)*

> **Note on Vite Frontend Keys:** Firebase Web SDK keys (`apiKey`, `authDomain`, `projectId`, `appId`) are public client identifiers—not server secrets. Real data isolation and role enforcement happen in `firestore.rules`. Never commit private service-account JSON keys into this repo.

---

## 4. Seed Starter Data & First Sign-In

1. Run the app locally:
   ```powershell
   npm install
   npm run dev
   ```
2. Visit **`http://localhost:3000/workspace/login`**.
3. While the Firestore `users` / bootstrap metadata is empty, a **"Seed Starter Data"** button appears directly on `/workspace/login`. Click it once to initialize the clean zero-dummy-lead baseline:
   - **Initial Superadmin:** Mobile `9004804043` | PIN `103124`
   - **Test Caller (`BDE1`):** Mobile `1234567890` | PIN `000000` (`WEEKLY` payout)
   - **Master Pool:** Starts empty (`0` dummy leads; first lead added by Superadmin becomes `DR-1001`).
4. **Add Leads & Set 8:30 AM Auto-Drip Calendar Alerts (`/workspace/admin`):** Sign in as `9004804043` to add leads individually or via CSV into the Master Pool, add/edit/remove employees, monitor the working-day pool runway, and add/sync the pool refill reminder to `ashleyghose28@gmail.com` Google Calendar.

---

## 5. Automated Daily Workflows in Serverless Mode

- **8:30 AM IST Auto-Drip (Working Days):** Whenever any active caller or admin opens `/workspace/dialer` or `/workspace/admin` at or after **8:30 AM IST** on a Monday–Saturday working day (automatically skipping Sundays and the 2nd & 4th Saturdays of the month), `ensureDailyDripIST()` runs an idempotent Firestore transaction on `drip_run_logs/{YYYY-MM-DD}` assigning unique non-overlapping pool leads up to each active BDE's `daily_quota`. Superadmins can also use **"Run Manual Drip Now"** on `/workspace/admin`.
- **Reseed Note:** To re-seed from scratch in Firebase Console later, delete all docs inside `system_meta`, `users`, `mobile_to_uid`, `auth_lookup`, `login_guards`, `workspace_sessions`, `leads`, `lead_phone_index`, `payment_milestones`, `daily_attendance`, `drip_run_logs`, `payout_statements`, and `activity_logs`.

---

## 6. Build & Deploy to GitHub Pages (`docuready.space`)

1. Ensure `.env` exists locally (or pass the `VITE_FIREBASE_*` environment variables in your GitHub Actions workflow before `npm run build`).
2. Verify TypeScript & Vite bundle:
   ```powershell
   npm run build
   ```
3. Deploy static `dist/` (including `dist/.nojekyll` and `dist/404.html` SPA fallback) to GitHub Pages:
   ```powershell
   npm run deploy
   ```
4. Bookmark the unlisted entry URLs directly:
   - Team Login: `https://docuready.space/workspace/login`
   - Caller Dialer: `https://docuready.space/workspace/dialer`
   - Unlisted Superadmin Command Center: `https://docuready.space/workspace/admin`
