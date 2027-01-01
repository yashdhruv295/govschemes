# Gov Scheme Finder (सरकारी योजना खोजक)

A website + installable app that tells people which government schemes they and their family qualify for, why, which documents they need, and how to apply. Works in English, Hindi and Marathi on PC, Mac, Android and iPhone.

**Tech stack:** Next.js 15 (React) · Tailwind CSS · Firebase (Auth + Firestore) · Gemini API (AI chat) · Bhashini API (translation) · Leaflet + OpenStreetMap (map) · PWA

---

## 1. Features

| Feature | Where in code |
|---|---|
| Login with mobile OTP or Google | `src/app/login/page.js` |
| 5-step eligibility form (no Aadhaar/bank/PAN asked) | `src/components/ProfileForm.js` |
| **Rule-based eligibility engine** (main logic) | `src/lib/eligibility.js` |
| Dashboard: stats, recommended schemes, deadlines, documents, family | `src/app/(app)/dashboard/page.js` |
| All schemes: search, category filter, voice search, "only eligible" | `src/app/(app)/schemes/page.js` |
| Scheme details: why you qualify, documents, steps, official link | `src/app/(app)/schemes/[id]/page.js` |
| Family profiles (check schemes for everyone) | `src/app/(app)/family/page.js` |
| Saved schemes, Application tracker | `saved/`, `applications/` |
| Combined document checklist + "How to get it" guide | `src/app/(app)/documents/page.js`, `data/documents.json` |
| Help centre map (free, no key) | `src/app/(app)/help-centres/page.js` |
| Scheme Mitra AI chat (type or speak) | `src/app/(app)/chat/page.js`, `src/app/api/chat/route.js` |
| Hindi / Marathi interface | `src/lib/i18n.js` |
| Auto-translation of scheme text (Bhashini) | `src/app/api/translate/route.js` |
| Voice input + read aloud (browser, free) | `src/lib/speech.js` |
| Deadline reminders, fraud warning, simple mode (big text) | dashboard, `ui.js` |
| Installable app + offline (PWA) | `public/manifest.json`, `public/sw.js` |
| Admin login + admin panel: add/edit schemes (form), duplicate warning, help centres | `src/app/login/page.js`, `src/app/admin/`, `src/components/admin/` |
| 22 real schemes (central + Maharashtra) with rules | `data/schemes.json` |

---

## 2. Run it on your computer

Install **Node.js 20 or newer** from https://nodejs.org, then in this folder:

```bash
npm install
cp .env.example .env.local      # on Windows: copy .env.example .env.local
# fill in the keys (step 3), then:
npm run dev
```

Open http://localhost:3000

`npm run dev` uses **Turbopack**, so each page compiles in about a second the first time you open it. To see the real (production) speed, where every page opens instantly, run:

```bash
npm run preview
```

Test the eligibility engine (good for your report's testing chapter):

```bash
npm run test:eligibility
```

---

## 3. API keys: where to get them, where to put them

**All keys go in ONE file: `.env.local` in the project's main folder** (next to `package.json`). Restart `npm run dev` after changing it. Never upload `.env.local` to GitHub (it's already in `.gitignore`).

### A. Firebase (required)
1. Go to https://console.firebase.google.com → **Create a project**.
2. Click the **Web icon `</>`** → register app → copy the `firebaseConfig` values into `.env.local`:
   ```
   NEXT_PUBLIC_FIREBASE_API_KEY=...
   NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
   NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
   NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=...
   NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
   NEXT_PUBLIC_FIREBASE_APP_ID=...
   ```
   These are public by design. Your data is protected by `firestore.rules`.
3. **Authentication** → Get started → Sign-in method → enable **Google** and **Phone**.
   - Real SMS OTP may need the **Blaze (pay-as-you-go)** plan. For your demo, add **test phone numbers** (Phone → "Phone numbers for testing", e.g. `+91 9999999999` with code `123456`). These are free.
4. **Firestore Database** → Create database → location **asia-south1 (Mumbai)** → Production mode.
5. Firestore → **Rules** tab → paste everything from `firestore.rules` → **Publish**.
6. After you deploy, add your website domain in Authentication → Settings → **Authorized domains**.

### B. Gemini API (for the AI chat)
1. Go to https://aistudio.google.com/apikey → **Create API key**.
2. In `.env.local`:
   ```
   GEMINI_API_KEY=your-key
   GEMINI_MODEL=gemini-3.5-flash-lite
   ```
   Check https://ai.google.dev/gemini-api/docs/models and the rate-limit page in AI Studio, and pick a Flash or Flash-Lite model that your free tier allows.
   **No `NEXT_PUBLIC_` prefix** = the key stays on the server and is never sent to the browser.

### C. Translation of scheme text (Hindi / Marathi)
Menus and buttons are already written in 3 languages (`src/lib/i18n.js`). Scheme text from the database is translated by **Gemini** using the same `GEMINI_API_KEY` — nothing extra to set up.

Optional: to use the Government's **Bhashini** API instead, register at https://bhashini.gov.in/ulca/user/register, log in → **My Profile** → copy **User ID** and create an **API Key**, then add:
```
BHASHINI_USER_ID=...
BHASHINI_API_KEY=...
```
When these are filled, Bhashini is used; when empty, Gemini is used.

### Keys you DON'T need
- **Map:** Leaflet + OpenStreetMap is free, no key.
- **Voice input and read-aloud:** built into Chrome/Edge/Safari, no key.
- **WhatsApp share:** uses a wa.me link, no key.

---

## 4. Create the admin account and add schemes

The login page has an **"Admin login"** box at the bottom (email + password). Set it up once:

1. Firebase Console → **Authentication → Sign-in method → Email/Password → Enable → Save**.
2. Authentication → **Users → Add user** → type the admin email and a strong password → **Add user**.
3. Copy that user's **User UID** from the Users list.
4. Firestore → **Start collection** `admins` → Document ID = that UID → add a field `role` = `admin` → Save.
5. Open the website → Login → **Admin login** → enter the email and password → you land on **/admin**.

In the admin panel:
- **All schemes in one list**: the 22 built-in schemes from `data/schemes.json` and every scheme the admin adds. Users always see both together — no import step needed.
- **Built-in schemes** can be **edited** (your changes are saved in Firestore and replace the built-in version), **hidden** (users stop seeing them) and shown again, or **Undo edits** to go back to the original.
- **Add new scheme**: a form with every field (name, ministry, level, state, category, link, last date, benefits, description, how to apply, also check, documents as checkboxes, and **eligibility rules as boxes and checkboxes** — no JSON needed). **Fill with AI** can fill it from pasted official text.
- **Duplicate warning**: if a scheme with the same ID or name already exists, saving is blocked with *"This scheme is already present!"* and a button to edit the existing one. A very similar name shows a warning with *"It's different – save anyway"*.
- **New schemes show to users instantly**: users' dashboards listen to the database live. A scheme added in the last 30 days appears under **"New schemes added"** with a **New** badge, and users who qualify get a bell notification for 7 days.
- **Help centres** tab: add CSC / Aaple Sarkar Seva Kendra locations (right-click a place in Google Maps to copy latitude and longitude). Same name in the same district is blocked as a duplicate.
- Set **last dates** for schemes that have them (e.g. scholarships) so deadline reminders work.

How schemes are combined (`src/lib/scheme-source.js`): built-in schemes + Firestore schemes. A Firestore scheme with the same ID replaces the built-in one; one with `isActive: false` hides it.

> Scheme information was written from official sources in Dec 2026. Rules and amounts change, so check each scheme's official link and update it in the admin panel before your demo.

---

## 4b. Finding schemes that are NOT in the database (AI search)

There is no free official API with every government scheme, and myScheme's terms don't allow copying its pages with bots. So the site works in two layers:

1. **Our database** (verified schemes): fast, free, exact eligibility.
2. **"Search all government schemes with AI"** (on the All Schemes page): Gemini uses **Google Search** to find matching schemes on official websites, turns each one into our scheme format, and the **same rule engine** shows Eligible / Not eligible / Check details with the reasons. Results are marked **AI** and link to the official site and sources.
   - Admins see **Add to database** on AI results. Saved AI schemes show an "AI – check" tag in the admin list until an admin opens and saves them.
   - Google Search grounding needs **billing turned on** for the Gemini API key (Google AI Studio → your project → set up billing). Google gives some free searches each month; check the current limits on https://ai.google.dev/gemini-api/docs/pricing. Without billing, the AI search box shows a message and everything else keeps working.

**Admin shortcut to grow the database:** Admin → Add scheme → paste the text of the scheme's official page → **Fill with AI** → check the fields → Save. This works on the free tier.

## 4c. Returning users

After login, a user who already has a profile sees a **Welcome back** screen (`src/app/welcome/page.js`) with their saved details and two choices: **Continue with saved details** (go to the dashboard) or **Update my profile**. They never have to fill the form again.

Note: Firebase treats each login method as a separate account. If someone first logs in with Google and later with their mobile number, that is a new account with no profile. Ask users to always use the same login method.

## 4d. Design

- Fonts: Poppins (headings) and Noto Sans / Noto Sans Devanagari (text), from Google Fonts.
- Colours, shadows and animations: `src/app/globals.css` (change `--color-brand` to recolour the whole site).
- Illustrations in `public/images/` (`hero.svg`, `login.svg`, `welcome.svg`, `family.svg`, `empty.svg`) are original artwork made for this project, free to use in your report.
- Animations turn off automatically for users who choose "reduce motion" on their device.

## 5. Firestore database structure

```
schemes/{schemeId}       name, ministry, level, category, benefits, description, documents[],
                         howToApply[], checkAlso[], officialLink, deadline, isActive, lastVerified,
                         rules { minAge, maxAge, genders[], states[], maxIncome, occupations[], anyOf[] ... }
users/{uid}              name, age, gender, state, district, area, category, incomeRange, rationCard,
                         occupation, ..., docsReady[], language
  family/{memberId}      personal fields (household fields come from users/{uid})
  saved/{schemeId}       savedAt
  applications/{id}      schemeId, schemeName, memberName, appliedOn, status, notes
helpCenters/{id}         name, type, address, district, lat, lng, phone, timings
admins/{uid}             (exists = admin)
```

---

## 6. How eligibility works (for your viva)

1. Each scheme has a `rules` object, e.g. `{ "occupations": ["farmer"], "ownsLand": true, "excludeTaxPayer": true }`.
2. `matchScheme(scheme, person)` in `src/lib/eligibility.js` checks every rule:
   - **pass** → adds a reason ("You are a Farmer")
   - **fail** → the scheme is **Not eligible**
   - **missing data** → the scheme is **Check details** (asks the user to fill that field)
3. `anyOf` means "at least one group must match" (e.g. Stand-Up India: SC/ST **or** woman).
4. Income uses ranges. If the range crosses the limit, the result is "Check details" instead of a wrong yes/no.
5. AI (Gemini) **never decides eligibility**. It only explains, using the engine's results.

---

## 7. Deploy (free) and install on phones

1. Push the code to GitHub (without `.env.local`).
2. Go to https://vercel.com → **Import project** → add the same variables from `.env.local` under **Environment Variables** → Deploy.
3. Add the Vercel domain to Firebase → Authentication → Authorized domains.
4. Install as an app:
   - **Android / Windows / Mac (Chrome, Edge):** "Install app" button in the menu
   - **iPhone / iPad:** Safari → Share → **Add to Home Screen**

---

## 8. Future scope (for your report)
- Background push notifications with Firebase Cloud Messaging + Cloud Functions (now reminders show when the app is opened)
- Bhashini speech-to-text for languages the browser doesn't support
- More states and auto-alerts when the admin adds a new scheme
- Play Store / App Store app with Capacitor

## AI scheme bot (human-in-the-loop)

Once a day the bot looks for **new or changed government schemes** and saves them as **pending suggestions**.
Nothing goes live until an admin presses **Approve** in *Admin panel → AI suggestions*.

How it works
1. **Vercel Cron** calls `/api/cron/scheme-bot` once a day at 08:00 IST (`vercel.json`). The Hobby plan allows one run per day, which is enough.
2. **Finding schemes** (`BOT_SOURCE`):
   - `feeds` (default, **free**): reads the official **PIB press-release RSS feed**, keeps posts from the last 7 days whose titles mention a scheme, asks Gemini which ones announce a new or changed scheme, opens those official pages and fills the scheme form from them. Each post is checked only once (`botSeenLinks`).
   - `search` (needs billing): Gemini + Google Search over `.gov.in` / `.nic.in` sites for central and `BOT_STATES` schemes.
3. Each answer is cleaned into our scheme format (same code as **Fill with AI**: `src/lib/server/gemini-scheme.js`).
4. **Duplicate check** (same as the admin form): schemes already on the site, or already approved or rejected, are skipped.
5. New ones are saved in Firestore **`schemeSuggestions`** with `status: "pending"`, and a run report is saved in **`botRuns`**.
6. The admin sees **AI suggestions (n)** with the source links, then clicks **Approve**, **Edit** or **Reject**. An approved scheme goes live at once with a **New** badge.

**Missing schemes:** the bot also finds schemes that are **already running but not on our website**. Gemini only names a scheme and its official `.gov.in` / `.nic.in` website. The bot then reads that page and fills every detail from it, so nothing comes from the AI's memory.

**How official pages are read (v7, `src/lib/server/read-page.js`):**
1. **Gemini URL context tool** first: Google opens the page for Gemini. This works for pages built with JavaScript and for **PDF guidelines**, which our server could not read before.
2. If that fails, **our server opens the page itself**: HTML becomes plain text, and a PDF is sent to Gemini as a file.
3. If both fail, the scheme is **not thrown away**. It is saved as an **idea** (name, link and the reason it could not be read). The admin can press **Read details**, paste a better link, upload the PDF, fill it by hand, or reject it.

**Add from official link or PDF** (admin panel): the most reliable way. The admin pastes an official page or uploads a guidelines PDF (under 4 MB), and AI fills every field. **Fill with AI** in the scheme form also accepts just an official link now.

Set `BOT_URL_CONTEXT=off` only if your Gemini key refuses the URL context tool. The bot then uses only its own page reading.

The daily cron alternates between the two: **new announcements** on even days, and **missing schemes** on odd days (one category at a time: central first, then each state in `BOT_STATES`).
The admin can also run either one by hand (*Find new announcements* / *Find missing schemes* with a category and level), for example for a demo.

Setup
- Firebase Console → Project settings → Service accounts → **Generate new private key**. Convert the file to base64 and set it as `FIREBASE_SERVICE_ACCOUNT_BASE64`, then delete the `.json` file.
- Set `CRON_SECRET` to any long random text.
- Set `BOT_SOURCE=feeds` (free). Use `search` only if billing is on for the Gemini key.
- Add the same three variables in **Vercel → Settings → Environment Variables**, then redeploy.
- Publish the new `firestore.rules`.
- `feeds` mode uses about 4 Gemini requests per run, so it fits in the free tier. If a limit is hit, the run report in the admin panel says so.

Files: `src/lib/server/scheme-bot.js`, `src/lib/server/read-page.js`, `src/lib/server/firebase-admin.js`, `src/app/api/scheme-bot/read/route.js`, `src/app/api/cron/scheme-bot/route.js`, `src/app/api/scheme-bot/run/route.js`, `src/components/admin/AiSuggestions.js`.

## When many people use the AI at once

All Gemini calls (chat, translate, Fill with AI, the bot) go through `callGemini` in `src/lib/server/gemini-scheme.js`:
- **Retries**: if Google answers "busy" (503) or "too many requests" (429), it waits 1 s, then 2.5 s, and tries again.
- **Backup model**: if the main model keeps failing or its daily limit is used up, it tries `GEMINI_FALLBACK_MODELS`.
- **Time limits**: every request stops after about 20 s, so pages never hang and Vercel's 60 s limit is never hit.
- **Clear message**: if everything is busy, users see "The AI is busy, try again" with a **Try again** button, instead of a crash. The chat also retries once by itself.
- **Bot**: reads official pages in parallel, stops at about 50 s, and lists the reason for every skipped scheme in the admin panel. It never reads myscheme.gov.in, because its Terms of Use do not allow bots.
