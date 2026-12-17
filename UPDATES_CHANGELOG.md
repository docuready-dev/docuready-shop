# DocuReady Shop - Updates Changelog (Dec 15 - Dec 17, 2026)

All files in this `updates/` folder mirror the exact relative directory structure of `docuready-shop`. You can copy everything inside `updates/` directly into the root of your `docuready-shop` folder on the other device (or simply run `git pull origin main` + copy `.env` and the `PDFs/` playbooks).

## Summary of All Updates (Big & Small)

### 1. Unlisted BDE Application & Screening Page (`/apply`)
- **`src/pages/ApplyPage.tsx`**:
  - Built the unlisted 3-section BDE application page (`docuready.space/apply`) matching the site's monochromatic design system (not linked in public header/footer).
  - Added **English / Hinglish (Day-to-Day)** language selector dropdown at the top right (preserves typed answers when switching).
  - Added real-time **"Your Potential Earning"** slider calculator in Section 1 (Single Day's Target Sale min ₹10,000, Working Days/Month min 20, live Monthly Sales + 20% Commission + Total Monthly Earning).
  - Fixed Section 2 -> Section 3 `Continue` button `key` so it never triggers an accidental immediate submit.
  - Updated section navigation (`Continue`, `Back`, completed section tabs) to smoothly scroll to the form's top-most question (`formRef` with `scroll-mt-24`) instead of the very top of the page.
- **`src/services/bdeApplicationService.ts`**:
  - Computes `fit_flag` (`STRONG_FIT` vs `FLAGGED_MISMATCH`) from Q5, Q6, and Q7.
  - Submits applications to **Formspree** (`VITE_FORMSPREE_URL`, currently `https://formspree.io/f/xvkrqknl`) via AJAX (`Accept: application/json`, staying on `/apply` without redirecting to `/thanks`) AND saves to Firebase Firestore (`bde_applications` with `localStorage` fallback).

### 2. Unlisted BDE Practical Scenario Assessment (`/test`)
- **`src/pages/BdeTestPage.tsx`** & **`src/services/bdeTestService.ts`**:
  - Built the unlisted 8-scenario practical BDE assessment (`docuready.space/test`) with **English / Hinglish (Day-to-Day)** dropdown switching.
  - Includes 6 realistic situational MCQs (weighted `5-10` closeness scale) + 2 "your own words" cold-call/WhatsApp prompts.
  - Calculates a lenient, encouraging **₹5,000 to ₹10,000 base salary bracket** (`₹5,000 - ₹6,500`, `₹6,500 - ₹8,500`, or `₹8,500 - ₹10,000` + 20% commission).
  - Includes dual-sided **AI & Authenticity Check** (paste detection, rapid completion check, AI phrasing pattern check) shown gently to the candidate and sent to you (`AI_Integrity_Check`) via Formspree & Firestore (`bde_assessments`).

### 3. Routing, Admin Review & Firestore Security Rules
- **`src/App.tsx`**: Registered unlisted `/apply` and `/test` routes.
- **`src/workspace/components/BdeApplicationsPanel.tsx`** & **`src/workspace/pages/AdminCommandPage.tsx`**: Added the **Applications** tab inside `/workspace/admin` (`SUPERADMIN` only) to search, filter by status/fit flag, inspect all 19 answers, open WhatsApp, and mark applicants as `SHORTLISTED`, `INTERVIEWED`, or `REJECTED`.
- **`firestore.rules`**: Added rules for `bde_applications` (public `create` with `status == 'NEW'`, `SUPERADMIN` read/update/delete) and `bde_assessments` (public `create`, `SUPERADMIN` read/update/delete).
- **`.env` & `.env.example`**: Added `VITE_FORMSPREE_URL=https://formspree.io/f/xvkrqknl`.

### 4. Company & Founder PDFs (`PDFs/`)
- **`PDFs/About-DocuReady-BDE-Guide.html`** & **`.pdf`**: Single-page A4 "About DocuReady" BDE onboarding PDF with proper logo placements (`logo-black.png`, `logo.png`, `icon.png`).
- **`PDFs/Founder-BDE-Interview-and-Objection-Playbook.html`** & **`.pdf`**: Founder's 15-minute screening call script, `/apply` filter rubric, and word-for-word responses to 7 anticipated candidate questions (English).
- **`PDFs/Founder-BDE-Interview-and-Objection-Playbook-Hinglish.html`** & **`.pdf`**: Day-to-day casual Hinglish version of the Founder's Interview & Candidate Q&A Playbook.

## Note When Copying to the Other Device
1. If you use Git on the other device, you can also just run `git pull origin main` (everything except `.env` and the two `Founder-BDE-Interview-and-Objection-Playbook*` PDFs/HTMLs is already on `main`), and copy `.env` + `PDFs/` from `updates/`.
2. Remember to deploy `firestore.rules` to your `docuready-workspace` Firebase project if you haven't already (`firebase deploy --only firestore:rules`), so `bde_assessments` and `bde_applications` stay in sync with your rules file.
