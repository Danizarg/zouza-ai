@AGENTS.md

# Zouza — Permanent Development Context

**This file is the entry point for any Claude session picking up Zouza.**
It is the durable product + architecture context. `CONTEXT.md` is the
older, chronological build journal (§1–§18) — still valuable for the
"why" behind specific bugs and decisions, but where the two disagree,
**this file wins**.

- Repo: https://github.com/Danizarg/zouza-ai
- Local path: `C:\Users\husky\Documents\GitHub\zouza-ai`
  (CONTEXT.md §2 says `C:\Users\husky\Documents\Mamawebseite` — that is
  stale, the project moved.)
- Domain: **zouza.ai** (Vercel)
- Last verified: 2026-11-24 — `tsc --noEmit`, `npm run lint`,
  `npm run build` all clean, 29/29 routes (proxy active).

---

## 1. Product vision

**Zouza is an AI-first real estate platform, Spain-first.** The interface
is a conversation, not a search form.

**The assistant is called Zouza, like the platform** (owner decision 2026-12-28; before that she
was "Suzi" on the website and "Suza" in the app). No user-facing text may use the old names.
They remain on purpose in file names, component names, API paths (`/api/suzi/*`, `/api/suza/*`),
stored roles and env variables: don't rename those. Older sections below still say Suzi.

**The differentiator:** Zouza must not become another property portal
with a chatbot bolted on. Suzi is intended to be the *intelligence layer*
connecting **properties + buyers + sellers + agents + market data** —
helping people *understand and decide*, not just browse listings.

**Brand rule (enforced throughout the codebase):** never label the AI
"AI Assistant", "Bot", or "Chat" as its primary label. Always
"Zouza" / "Talk to Zouza" / "Ask Zouza" / "List with Zouza".

### Hard business boundaries (do not violate in code or copy)

Zouza is a **pure intermediary**. It does **not** provide, and the UI must
never imply: payment processing, rent collection, escrow, deposit
handling, rent guarantees, or legal/tax/financial advice.
`getSuziResponse` in `lib/ai/suzi-assistant.ts` intercepts
advice-seeking phrasing *before* any other routing, and the Suzi panel
always shows a one-line disclaimer footer. Preserve both.

---

## 2. Users

Four groups. Only the first two are represented in the current data
model; the last two are **not yet modelled at all** (see §6).

| Group | What they do | Status in code |
|---|---|---|
| **Private buyers / seekers** | Discover, compare, decide, save, enquire | Modelled (`profiles.role = 'seeker'`) |
| **Private sellers / owners** | List a property with Suzi's help, manage enquiries | Modelled (`profiles.role = 'owner'`) |
| **Agents** | Professional listing + client + lead workflows | **Not modelled** |
| **Agencies** | Teams, shared inventory, shared leads, billing | **Not modelled** |

Zouza is explicitly **not** trying to eliminate agents. Agents are a
core customer group; the product gives them professional tools that make
them more productive.

---

## 3. Business model

Zouza is a multi-sided marketplace with several revenue streams.
**Recurring subscriptions matter most** — the business should build
predictable recurring revenue rather than depend on transactions or ads.

### 3.1 Private buyers / seekers — free → **Zouza / Suzi Premium**

Entry stays **free**, and the free tier must remain genuinely useful:
Zouza needs adoption, so **do not paywall basic functionality**
(searching, browsing, talking to Suzi at a basic level, saving homes).

Premium unlocks depth, not access. Candidate premium surface:
advanced Suzi capability, deeper property analysis, advanced
comparisons, personalised property intelligence, saved-search
intelligence, alerts, advanced recommendations, decision-support tools,
premium AI workflows.

### 3.2 Private sellers / owners — **free at launch** (€20/month postponed)

**Owner decision 2026-11-21, applied to the website 2026-12-12:** listing is free at launch and the
app and website say so. No billing exists. The €20/month text below is the earlier plan, kept for when a
paid tier is revisited; do not put it back into copy without a new decision.

#### Earlier plan (not current)

**Decided 2026-10-08 by the owner, replacing the earlier "basic listing is
free forever" stance.** An owner pays a flat **€20/month** to keep a
listing live. Creating and previewing the listing is free; the
subscription starts at publish. Cancel any month, no contract.

**Zouza takes no transaction fees of any kind.** No commission on rent or
sale price, no booking fee, nothing added at move-in. The old
`platform_fee_percent` (0–3% of first month's rent, paid by the tenant)
was removed from the data model, the move-in maths, the price breakdown,
the AI prompts and all copy on 2026-10-08. `totalMoveIn()` is now
rent + utilities + deposit, every euro of which goes to the owner or back
to the tenant. **Do not reintroduce a per-transaction fee anywhere** — the
"no fees, one subscription" message is the pricing theme.

The listing experience itself is unchanged: owner supplies photos + facts,
AI produces the listing (`/list-with-ai`). Zouza still needs inventory, so
the €20 must feel obviously worth it — this is the lever to watch.

Optional paid seller functionality later: premium visibility, featured
listings, enhanced AI presentation, listing optimisation, performance
analytics, buyer-interest insights, extra media/presentation, seller
tools.

### 3.3 Agents & agencies — **Professional / Agency monthly subscriptions**

The main B2B revenue line. Four capability pillars:

- **AI** — listing creation, descriptions, translation, property
  analysis, client-communication assistance, intelligent matching
- **Automation** — lead follow-up, inquiry management, automated
  responses, client workflows, property alerts, admin tasks
- **Lead management** — buyer + seller leads, qualification, history,
  client/property matching, follow-up tracking
- **Property management** — listing management, analytics, portfolio,
  status, team workflows

Agency tier adds: multiple agent accounts, roles/permissions, shared
inventory, shared leads, agency dashboards, performance analytics, team
management, centralised billing.

**Do not build all of this at once.** Design so it can arrive
incrementally (see §6 and §9).

### 3.4 Future revenue

- **Premium placement** — featured/promoted listings, higher visibility,
  premium search placement.
  **Non-negotiable trust rule:** paid placement must be *visibly
  distinguished* from organic results, and **payment must never
  secretly influence Suzi's recommendations or property evaluations.**
  If Suzi surfaces a promoted property, she says so.
- **Partner services** — mortgages/financing, insurance, legal,
  inspections, renovation, moving, utilities, interior design.
  Future possibility only. Keep the architecture from making these
  hard, but **do not overengineer for them now.**

---

## 4. Architecture

### Stack

- **Next.js 16.2.10** — App Router, Turbopack. ⚠ See `AGENTS.md`: this
  is *not* the Next.js in your training data. Read
  `node_modules/next/dist/docs/` before writing framework-level code.
- **React 19.2.4**, **TypeScript 5**
- **Tailwind CSS v4** — the design system *is* the `@theme` block in
  `app/globals.css`. There is no `tailwind.config.js`.
- **Framer Motion 12** — reveals, wizard progress, motion primitives
- **Supabase** (`@supabase/ssr`, `@supabase/supabase-js`) — auth, DB,
  storage. **Entirely optional** (see mock mode below).
- **Zod 4** (server-action validation) + **React Hook Form** (available,
  lightly used — most forms are hand-rolled controlled inputs)
- **lucide-react** icons; fonts **Fraunces** (display) + **Inter** (body)
  via `next/font/google`
- **No test framework installed.** No `test` script in `package.json`.

### The mock-mode contract (central architectural decision — preserve it)

Every data/AI path checks whether it is configured and **falls back to
realistic local behaviour** if not:

- `isSupabaseConfigured()` (`lib/supabase/config.ts`) — true only when
  `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY` are set.
  Otherwise `lib/mock-data.ts` (12 realistic Spain listings) and
  `localStorage` back the whole product.
- `isAiEnabled()` (`lib/ai/provider.ts`, server-only) — true when
  `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` is set. Otherwise every AI
  surface answers from the deterministic layer. `hasAiProvider()` in
  `lib/ai/service.ts` mirrors it for client-safe callers.

**Result: `git clone && npm install && npm run dev` gives a fully
clickable product with zero configuration.** This is a deliberate
property worth keeping — never make a feature *require* config to be
demonstrable. Add real backends *behind* the existing fallbacks.

### Server / client boundary (a real bug source here)

`lib/listings.ts` is **server-only** (imports `next/headers` through the
Supabase server client). Client-safe filter/sort logic lives separately
in `lib/listing-filters.ts` *specifically* so client components don't
drag `next/headers` into the browser bundle. If you add server-only data
access, keep it out of any module a client component imports.

### Directory map

```
app/
  actions.ts              Server actions: generateListingAction,
                          submitContact, joinWaitlist
  page.tsx                AI-first homepage (see §5)
  ai-search/              Natural-language search
  explore/                Classic browsing (All/Rent/Buy toggle)
  list-with-ai/           The 7-step AI listing wizard
  property/[id]/          Property detail (server component)
  dashboard/              dashboard, /listings, /messages
  auth/                   sign-in, sign-up, forgot-password
  about|trust|pricing|contact|how-it-works|legal/*
  sitemap.ts, robots.ts
components/
  ui/                     button, field, badge — design primitives
  brand/                  z-mark — the Z brand mark + ZPulse state mark
  home/                   landing (full-viewport statement + tide),
                          doors, nl-search-demo, suzi-prompt-input
  suzi/                   Global floating Suzi avatar assistant
                          (suzi-widget lazy-loads the panel chunk)
  wizard/                 7-step listing creation
  listing/                Detail page parts incl. agent-chat
  search/                 filter-panel, search-results
  dashboard/, messages/, auth/, motion/
lib/
  types.ts                All domain types (mirrors schema.sql)
  mock-data.ts            12 Spain listings + chat examples (no
                          testimonials — fabricated proof was removed)
  listings.ts             SERVER-ONLY data access
  listing-filters.ts      CLIENT-SAFE filter/sort
  local-listings.ts       localStorage listing store (mock mode)
  ai/service.ts           generateListingContent, answerAgentQuestion,
                          chatRespond, interpretSearchQuery, hasAiProvider
  ai/suzi-assistant.ts    Global Suzi widget brain (page/property aware)
  supabase/               config, client (browser), server (SSR)
  suzi-events.ts          Cross-component "open Suzi" event bus
  use-client-snapshot.ts  useSyncExternalStore wrapper (see §8)
  use-speech-recognition.ts
supabase/schema.sql       Full Postgres schema + RLS + storage bucket
```

### Design system

**v3 (coral, orange, red) since 2026-12-28**, same token names as v2 below: brand-500 `#D73817`
and darker carry white text; brand-400 is the coral accent and takes ink text; `accent` orange takes
ink text; `danger` is a crimson and always comes with an icon or words.

**v2 (violet) since 2026-10-16.** `app/globals.css` `@theme`, mirrored
hex-for-hex in `design/tokens.json` for the mobile app. Brand scale
`brand-50…950` (primary `brand-500` #7255F0, dark bands `brand-900`);
neutrals `paper`/`paper-2`/`surface`, `border`/`border-strong`,
`ink`/`ink-2`/`muted`/`muted-2`/`faint`; semantic `success`/`danger`.
The old navy/gold/terra/ivory/parchment/sand/olive tokens are **gone,
with no aliases** — a stale class renders unstyled, on purpose.
Utilities `.container-page`, `.eyebrow` (muted), `.glow-cta` (reserved
for the primary "Talk to Suzi" CTA). Shadows `shadow-card` /
`shadow-lift` (ink-tinted). Radius: `rounded-lg` controls, `rounded-xl`
cards. Brand mark: `components/brand/z-mark.tsx` (Z mark B, "Voice") —
never the lucide Sparkles for Zouza or Suzi.

Constraints deliberately followed: one accent colour, one neutral
background system, no gradient blobs, no glassmorphism, restrained
shadow/radius scales, specific real copy over "revolutionary AI
platform" filler. `design.md` holds the full spec.

---

## 5. Current features — status

**COMPLETE** (built and verified)

- **Real AI behind every Suzi surface** — chat, per-property Q&A,
  natural-language search, and listing generation run on a real model when
  `ANTHROPIC_API_KEY` is set, with a deterministic fallback that keeps the
  whole product working when it isn't (§7)

- AI-first homepage (v2, ≤140 visible words): full-viewport landing —
  Z mark, "Just tell Suzi what you need." / "She'll do the rest.", two
  equal doors (Talk to Suzi / List with Suzi) and the night-sea tide —
  then "Ask Suzi" (NL search demo seeded with a ranked Valencia query),
  "Photos in. Listing out.", three verified homes, closing doors. No
  testimonials, star ratings or "trusted by" claims — removed on purpose
- Global floating **Suzi avatar assistant** on every route — page-aware
  greetings/suggestions/quick actions, property-aware on
  `/property/[id]`, navigation-intent auto-routing, ESC/focus a11y,
  localStorage greeting memory
- `/explore` — filters, sort, list/map toggle (map is a placeholder)
- `/ai-search` — natural-language query → scored matches with
  `match_percent` + structured reasons
- `/list-with-ai` — full 7-step wizard: intent → photos → **chat-driven
  facts** → generation animation → editable review → preview → publish
- `/property/[id]` — gallery+lightbox, specs, verification badges,
  description, features, price breakdown, reviews, contact/viewing
  actions, per-listing Suzi chat; falls back to a localStorage-backed
  client view for listings published in mock mode
- Marketing/legal surface: `/about`, `/trust`, `/pricing`,
  `/how-it-works`, `/contact`, `/legal/{terms,privacy,disclaimer}`,
  sitemap + robots with `noindex` on private routes
- Motion system: thinking dots, typewriter reveal, cursor glow, voice
  waveform — wired into every AI surface
- Design system + responsive layout throughout

**PARTIAL**

- **Supabase integration** — production (Vercel) is connected to the live
  project since 2026-11-24 (`NEXT_PUBLIC_SUPABASE_URL` / `_ANON_KEY`).
  Reads still fall back to `MOCK_LISTINGS` while the `listings` table is
  empty, and `/explore` is pure mock. The signed-in dashboard queries in
  `lib/dashboard.ts` were written against the schema but not yet exercised
  with a real session.
- **Auth / session** — `proxy.ts` → `lib/supabase/proxy.ts` refreshes the
  session on every page request, forwards a `?code=` landing on any page to
  `/auth/callback`, and redirects signed-out visitors away from
  `/dashboard`. `lib/auth/server.ts` (`getViewer` / `requireViewer`) is the
  server-side session read; `components/auth/account-menu.tsx` gives the
  header its signed-in state. Still open: the Supabase redirect allow list
  needs `https://zouza.ai/**` and `https://www.zouza.ai/**` (the proxy
  fallback covers it meanwhile); no UI to start or reply to a conversation.
- **Wizard publish** — in Supabase mode `lib/publish-listing.ts` inserts
  the row for the signed-in user (`/list-with-ai` is gated behind an
  account), uploads photos to `listing-images/<uid>/<listing>/…` and writes
  `listing_images` + `listing_features`. Mock mode still saves to
  localStorage. Not yet run end-to-end against the live project.

**UI-ONLY / MOCK (no backend)**

- Messaging (`/dashboard/messages`) — sending updates React state only
- Dashboard stats, viewing requests, reviews — read from `mock-data.ts`
- Map and availability calendar — static placeholder blocks (by design)
- Contract-template area — placeholder + disclaimer, no file
- Contact/waitlist forms — persist only if Supabase is configured; no
  rate limiting or spam protection
- Photo persistence in mock mode — `blob:` URLs, session-only; resolves
  itself once Supabase Storage is configured

**BROKEN**

- Nothing currently fails to build, typecheck, or lint.

**PLANNED / NOT STARTED**

- Everything in §3 beyond the free tier: agents, agencies, memberships,
  roles beyond owner/seeker, subscriptions, entitlements, leads,
  listing analytics, premium placement, partner services
- Automated tests of any kind

---

## 6. Database

`supabase/schema.sql` — a single idempotent script (paste into the
Supabase SQL editor). The live project (ref `nltrwifcwxrsyabyxswi`) carries
`supabase/migrations/0001–0010`, which are canonical; `schema.sql` is the
older single-file form.

**Entities today:** `profiles` (extends `auth.users`), `listings`,
`listing_images`, `listing_features`, `conversations`, `messages`,
`viewing_requests`, `reviews`, `saved_listings`,
`verification_records`, `ai_generated_content`, `contact_submissions`,
`waitlist_signups`. Plus a public `listing-photos` storage bucket and
RLS policies (public read for published listings/images/reviews,
owner-only writes, participant-only messages).

**Denormalisation note:** the app's `Listing` type carries `images: string[]`
and `features: string[]`; in Postgres these live in `listing_images` /
`listing_features` and are flattened by `rowToListing()` in
`lib/listings.ts`.

### Can this schema support the §3 business model?

**Partly — the listing/marketplace core is sound and worth keeping.**
`listings.owner_id → profiles.id` already gives per-user listing
ownership, and RLS is already owner-scoped, which is the right
foundation. What is missing:

| Needed for | Missing |
|---|---|
| Agents / agencies | `agencies`, `agency_members` (role + permissions), agent profile fields; listings need an optional `agency_id` alongside `owner_id` |
| Roles | `profiles.role` is `owner\|seeker\|both` — no `agent`/`agency_admin` |
| Subscriptions | `plans`, `subscriptions` (per profile *and* per agency), billing-provider ids |
| Entitlements | a feature-flag/limit layer so code asks "can this account do X?" rather than "which plan is it?" |
| Premium listings | `listings.promotion_tier` + a `promotions` record, with an explicit `is_promoted` flag surfaced in UI |
| Leads | `leads` (buyer + seller), qualification state, assignment, history — distinct from `conversations` |
| AI usage/limits | `ai_usage` metering per account per period |
| Listing analytics | `listing_events` (view/save/enquiry) + rollups |

**Do not rewrite the database.** Add these incrementally as numbered
migrations. Recommended first step: convert `schema.sql` into
`supabase/migrations/0001_init.sql` and add new files rather than
editing the baseline, so a live project can be migrated forward.

**Decision to preserve:** an *entitlement* layer (`can(account, feature)`)
sits between plans and features. Feature code must never branch on a
plan name directly — that makes pricing changes a refactor.

---

## 7. AI / Suzi

**Suzi runs on a real model** when a provider key is set, and falls back
to a deterministic layer when it isn't. Wired 2026-08-25.

**Production runs OpenAI `gpt-5-nano`** — that is the owner's cost choice.
The provider is chosen from whichever key is present:

| Key | Provider | Default model |
|---|---|---|
| `OPENAI_API_KEY` | OpenAI (Responses API) | `gpt-5-nano` |
| `ANTHROPIC_API_KEY` | Anthropic | `claude-opus-5` |

`ZOUZA_AI_MODEL` overrides the model; `ZOUZA_AI_PROVIDER` breaks the tie
when both keys exist (OpenAI wins by default). **Switching models is an
environment-variable change, never a code change** — keep it that way.

`gpt-5-nano` is the smallest model in its family. If Suzi's answers ever
read as thin, generic, or drift off the persona in `lib/ai/prompts.ts`,
try `ZOUZA_AI_MODEL=gpt-5-mini` before rewriting prompts — the prompts
were authored against a strong model.

### The four layers

| Layer | File | Role |
|---|---|---|
| Model access | `lib/ai/provider.ts` | The **only** module importing a provider SDK. `import "server-only"`. `runText()` / `runStructured()` return `null` on missing key, auth failure, rate limit, timeout, refusal, or schema mismatch — they never throw. Requests are sent with `store: false` so visitors' words aren't retained provider-side. |
| Prompts | `lib/ai/prompts.ts` | Suzi's persona, the §1 business boundaries, an injection guard, and the listing/facts context builders. Pure strings. |
| Server actions | `app/actions.ts` | `askSuzi`, `askSuziSearch`, `generateListingAction`. |
| Deterministic | `lib/ai/service.ts`, `lib/ai/suzi-assistant.ts` | Client-safe, offline. The zero-config demo **and** the permanent fallback. |

### The pattern every AI action follows

Compute the deterministic result first → try the model → return whichever
you got. This is why a missing key, an outage, or a bad response degrades
the answer instead of breaking the page. **Keep it.** Never delete a
deterministic function because "we have a real model now."

### Surfaces

`askSuzi` is the single conversational entry point behind *all* chat:
the homepage hero, the mini CTA prompt, the global floating avatar, the
homepage property demo, and the per-property chat. It takes
`{ message, route, history, listing }`; when a `listing` is passed it is
serialised into the prompt (capped at 8k chars) and Suzi answers from that
property's facts. Navigation intent stays deterministic on both paths, so
"sell my property" still routes to `/list-with-ai`.

`askSuziSearch` splits understanding from ranking on purpose: the model
turns free text into `SearchCriteria` (city, budget, bedrooms, beach,
mode, property type), then `rankListings()` — plain, inspectable code —
does the scoring, because visitors are shown a match percentage and the
reasons behind it. `normalizeCity()` maps whatever the model returns onto
the exact `listing.city` spelling in the inventory.

`generateListingAction` asks for the written content under a schema and
merges it over the template result, which keeps supplying the verification
checklist and translation map (platform facts, not prose).

### Non-negotiable boundary

Client components **never** call a model. They call server actions. Do not
import `lib/ai/provider.ts`, or a provider SDK, from any module a
client component imports — the key is server-only, and `lib/ai/service.ts`
is imported directly by client code. Verify after changes:
`grep -rlE "anthropic|openai" .next/static/` must return nothing.

### Still to do here

- **Streaming.** Replies arrive whole, then type out via `TypewriterText`.
  Streaming real tokens into it would cut perceived latency a lot.
- **Prompt caching.** The system prompt is below the ~1024-token minimum
  cacheable prefix, so nothing caches yet. Worth revisiting as prompts grow.
- **No per-account metering yet.** `lib/ai/rate-limit.ts` (added
  2026-10-16 for the first public beta) caps model calls per visitor IP
  (chat 40 / 10 min, search 40 / 10 min, generate 12 / hour) and per
  server instance (600 / min); over budget serves the deterministic
  answer, never an error. Counters are in process memory, so on Vercel
  each instance counts separately — a first line of defence, not the
  plan limits in §3. Those need identity (P0.2) and a shared store.
- Suzi still can't *act* — no tools, no ability to save a search, book a
  viewing, or message an owner on the visitor's behalf. That needs §10's
  identity work first.

---

## 8. Codebase conventions & gotchas

Learned the hard way — see `CONTEXT.md` §11, §16, §17, §18 for full
detail.

1. **`react-hooks/set-state-in-effect` is a lint ERROR here.** Never
   `setState` synchronously in a `useEffect` body. Established fixes:
   read external browser state through `lib/use-client-snapshot.ts`
   (a `useSyncExternalStore` wrapper — it memoises by `JSON.stringify`,
   don't bypass that or you get an infinite render loop); move derived
   state into the event/callback that caused it; or remount a component
   with a `key` instead of resetting state. **Do not `eslint-disable`.**
2. **`react-hooks/purity` is a lint ERROR here.** No `Math.random()`
   reachable from a component/hook body — even inside a `setTimeout`.
3. **`AnimatePresence` is unverified/risky** in this Next 16 + React 19 +
   Framer Motion combination. It ran exit animations but never unmounted
   the child, making the Suzi panel impossible to close. Current code
   uses plain conditional rendering. If you reintroduce it, test the
   unmount path explicitly.
4. **Client/server module boundary** — see §4.
5. **Unsplash mock images**: verify new photo IDs return 200 before
   committing; a dead ID fails silently in `next/image`.
6. **Testing React controlled inputs via raw JS doesn't work** — React 19
   patches the instance value setter. Use the preview tool's fill, or grab
   the setter off `HTMLInputElement.prototype`.
7. **Budget parsing in `interpretSearchQuery`** previously turned `"€1.2M"`
   into 12,000,000. If you touch it, re-test with decimal + suffix inputs.
8. **`chatRespond` scoring** needs `CHAT_STOPWORDS`; if you add
   `MOCK_AI_CHAT_EXAMPLES`, verify an unrelated query still falls through
   to the generic reply instead of tying on filler words.

### Local environment

Node.js was **not installed** on this machine as of 2026-08-25; installed
Node LTS **v24.19.0** via `winget install OpenJS.NodeJS.LTS`. It lives at
`C:\Program Files\nodejs` and may not be on a fresh shell's PATH —
prepend it if `node` is not found.

```bash
npm install && npm run dev
```

Before shipping anything: `npx tsc --noEmit`, `npm run lint`,
`npm run build` must all stay clean.

### Deployment

Vercel, domain `zouza.ai`. **Known trap:** commits authored with a
GitHub `*.users.noreply.github.com` proxy email get "Deployment Blocked —
commit author did not have contributing access" on a Hobby plan. Fix is
to set `git config user.email` to the account's real verified primary
email (see `CONTEXT.md` §15). Current git user: `Danizarg`.

---

## 9. Current development state

**Session of 2026-08-25** (this handover): reconstructed the project from
the repo, wrote this file, installed Node 24 LTS (the machine had none),
and implemented P0.1 — the real AI layer in §7. Also fixed three genuine
bugs found while testing (see §13).

**Session of 2026-10-08:** switched the AI provider layer to pick OpenAI
(`gpt-5-nano`, the production key) or Anthropic from whichever key is set
(§7), and replaced the 0–3% tenant-paid platform fee with the **€20/month
owner subscription, no transaction fees** (§3.2) — pricing page rewritten,
`platform_fee_percent` removed end to end. See `CONTEXT.md` §19–§20.

**Session of 2026-10-16:** design system v2 (violet) — see §4 "Design
system" and `design.md`. New brand scale + violet-tinted neutrals in
`app/globals.css`, mirrored in `design/tokens.json`; Z mark replaces the
Sparkles icon everywhere; `/` rebuilt as a ≤140-word landing; `/pro`
added; `icon.svg` + generated OpenGraph image replace `favicon.ico`;
every page re-skinned; fabricated proof (testimonials, counts, "trusted
by") deleted and the deterministic answers in `lib/ai/service.ts` hedged
so Suzi no longer asserts facts (internet speed, parking) a listing
doesn't carry. `marketing/reels-brief.md` holds the 2026-10-08 campaign
scripts. Then merged `main`, which had meanwhile taken the parallel
`redesign/*` pass (PRs #1–#4, still on the v1 tokens): v2 wins on every
conflicted file and the v1-token homepage components it re-styled are
gone; kept from it the CI gate (`.github/workflows/ci.yml`, currently
scoped to `redesign/main-pass`), `npm run typecheck`,
`scripts/homepage-word-count.mjs`, reduced-motion handling in `Reveal` /
`VoiceWaveform` / `ThinkingDots`, and the hedged metadata descriptions.

Before that, the last commit was `6c79f61` (2026-07-18) — hero/header
polish, following the Suzi persona + global assistant work in
`CONTEXT.md` §18. Nothing had been left half-written.

**Where the project stands now (2026-11-24):** Zouza is a polished
front-end with a genuinely intelligent AI layer behind it, now connected to
a live Supabase project with session plumbing, a protected dashboard that
reads the signed-in user's own rows, and listings owned by their real
creator. What is still *unexercised* is the live write path (publish with
photo upload) and the dashboard against real data, since neither has been
run with a real session yet. Messaging has no compose/reply UI, and
`/explore` is still mock.

**Session of 2026-12-28** (listing details, maps, verification, languages):
- **Listing details** (`lib/listing-details.ts`, identical copy in the app at `lib/listings/details.ts`;
  editor value in `lib/listing-draft.ts`): other details, amenities with who may use them, rental
  conditions and one move-in total, occupancy, rent-to-own (mode `rent` + `rent_to_own` JSON).
  **Rule:** nothing guesses a fact. Missing, unclear or contradictory information becomes a question
  the owner answers and confirms; the listing stays a draft until then (migration 0016).
- **Photos:** 20 on the free plan; AI room labels only order the gallery; order and cover are saved
  through `arrange_listing_images()`; AI-edited versions (`/api/photos/stage`, Pro and above) keep the
  original and are always labelled.
- **Floor plan** (`lib/floor-plan.ts`, `components/floor-plan/`): AI draft, corrected and approved by the
  owner, then a three.js walk. Only approved models are shown.
- **Maps** (`components/map/`, MapLibre + OpenFreeMap) and surroundings search (`lib/geo/`,
  `/api/nearby`). Answers are stored in `area_places`; the public Photon server can't take live load.
- **Verification** (migration 0019, `docs/verification.md`), **emails** (`docs/email-deliverability.md`).
- **Languages** (`lib/i18n/`): 25, English is source and fallback. Checks: `scripts/check-*.mjs`.
- **Env, all optional:** `ZOUZA_IMAGE_MODEL`, `ZOUZA_IMAGE_QUALITY`, `ZOUZA_FLOORPLAN_MODEL`,
  `ZOUZA_PHOTON_URL`, `NEXT_PUBLIC_MAP_STYLE`.
- **Order to go live:** migrations 0015, 0017, 0018, 0019, then this website, then the new app build
  together with 0016 (older app builds can't answer the new questions, so their rentals would be refused).

---

## 10. Roadmap

Ordered by dependency, not by appeal. Core product before monetisation —
there is no point building Stripe subscriptions while Suzi is a keyword
matcher.

### P0 — Core blockers

1. ~~**Make Suzi real.**~~ **Done 2026-08-25** — see §7. Needs an
   `ANTHROPIC_API_KEY` in the Vercel project to be live in production.
2. ~~**Real identity + ownership.**~~ **Done 2026-11-24** — `proxy.ts`
   session refresh, `lib/auth/server.ts`, `AccountMenu`, protected
   `/dashboard` reading real rows, `publishListing` owned by `auth.uid()`.
   Left open: Supabase redirect allow list entries for zouza.ai; a UI to
   start/reply to conversations; `/explore` still mock.
3. ~~**Live Supabase project.**~~ **Done 2026-11-24** — migrations
   0001–0010 applied, Vercel production env points at it. ← *next up:*
   exercise publish + photo upload + dashboard with a real account and fix
   whatever the first run surfaces.

### P1 — Essential MVP

4. Real inventory: listings persist, are readable, searchable, editable
   by their owner; drafts survive a refresh.
5. Real enquiries: contact + viewing requests persist and reach the owner.
6. Real messaging (replace `mock-data` inbox with a Supabase-backed
   conversation store).
7. Saved homes + saved searches per account (migrate off localStorage).
8. Seller dashboard truth: real listing status, real enquiry counts.

### P2 — Major product functionality

9. Account roles: extend `profiles.role` to include agent/agency admin;
   add `agencies` + `agency_members`.
10. Agent tooling v1: AI-assisted listing creation at volume, portfolio
    management, listing analytics.
11. **Leads** as a first-class entity (distinct from conversations):
    capture, qualification, assignment, follow-up tracking.
12. Suzi intelligence depth: property analysis, comparisons,
    personalised recommendations, saved-search intelligence, alerts.
13. Agency features: shared inventory, shared leads, team management,
    dashboards.

### P3 — Growth, monetisation, polish

14. Entitlement layer (`can(account, feature)`) + plan definitions.
15. Billing (Stripe). First product is the **€20/month owner
    subscription** (§3.2) — the pricing page already describes it, but
    nothing enforces it yet: publish is ungated and no `subscriptions`
    table exists. Then Suzi Premium, Professional, Agency; centralised
    agency billing.
16. Premium seller functionality + **clearly-labelled** premium placement.
17. AI usage metering and limits per plan.
18. Automation: lead follow-up, automated responses, property alerts.
19. Partner services integrations.
20. Test suite, rate limiting/spam protection, real map + availability
    calendar, i18n/translation delivery.

---

## 11. Important decisions (do not reverse without reason)

1. **Mock mode is a feature, not debt.** The app must stay fully
   demonstrable with zero configuration. Add real backends *behind* the
   existing fallbacks; never make a flow require config.
2. **Suzi is the interface.** Conversation first, forms second. Don't
   "fix" the product by adding a big search bar to the homepage.
3. **Never label the AI generically** — always "Suzi" (§1).
4. **Zouza is an intermediary** — no payments, escrow, guarantees, or
   legal/tax/financial advice, in code or copy (§1).
5. **Paid placement must never influence Suzi's recommendations**, and
   promoted results must be visibly marked (§3.4).
6. **Buyers and tenants are free, always. Owners pay €20/month flat.
   Zouza takes no transaction fees of any kind** (decided 2026-10-08,
   §3.2). Search, browse, Suzi, enquiries and viewings cost a seeker
   nothing; owners create and preview for free and subscribe at publish.
   Never add a commission, booking fee or move-in fee — "no fees, one
   subscription" is the pricing theme.
7. **Agents are customers, not targets.** Build tools that make them
   productive.
8. **Entitlements, not plan-name checks** (§6).
9. **Server-only code stays out of client-imported modules** (§4).
10. **Deterministic AI fallbacks are kept permanently**, not deleted once
    a real model is wired in (§7).
11. **The design system is `app/globals.css`'s `@theme`** — no
    `tailwind.config.js`, no ad-hoc arbitrary shadows/colours.

---

## 12. Working agreement for future sessions

Loop: **Inspect → Understand → Plan → Implement → Test → Fix → Document
→ Continue.**

- Read `AGENTS.md` first (Next.js 16 is not what you remember).
- Verify with `npx tsc --noEmit`, `npm run lint`, `npm run build`.
- Don't silence errors by deleting functionality or weakening types.
- Don't expose server secrets to the client.
- Don't replace real functionality with mocks (adding a *fallback* is
  different — that's the §11.1 pattern).
- Update this file when the state of the project changes; append
  chronological build detail to `CONTEXT.md` if it's worth keeping.

---

## 13. Bugs fixed 2026-08-25 (worth not reintroducing)

1. **The chat listing wizard silently discarded the owner's last answer.**
   `StepChatFacts` called `onContinue()` from a `setTimeout` scheduled in
   the render *before* `onChange(next)` was applied, so the
   `handleFactsSubmit` it held closed over one-answer-stale `facts`. Every
   sale listing was generated with the default €1,200 price instead of the
   price the owner typed. Fixed by passing the completed facts as an
   argument (`onContinue(next)`) rather than relying on parent state having
   settled. **General rule for this codebase:** when a child finishes a
   flow, hand the parent the final value — don't assume the callback the
   child holds has seen the latest state.

2. **AI search returned rentals for purchase queries.** `rankListings`
   scored budget without regard to mode, so a €1,450/month flat "fitted" a
   €1.2M purchase budget and ranked at 55%. Now, when the query states a
   mode, listings in the other mode are filtered out entirely.

3. **The wizard never asked what kind of property it was**, so every
   AI-created listing was an `apartment` — a 280 m² 4-bed with a pool in
   Marbella published as "Apartment". Added a property-type question with
   alias handling (chalet → villa, flat/piso → apartment, cortijo/masía →
   finca). This also matters because property type is now a search
   criterion.

### Verified this session

`npx tsc --noEmit`, `npm run lint`, `npm run build` all clean (23/23
routes). Live in-browser: hero chat, property Q&A (answered from the
listing's real `distance_to_beach_min`), `/ai-search` with `€1.2M` parsing
and mode filtering, and the **entire** `/list-with-ai` flow — intent →
photo → 9 chat questions → generation → review → preview → publish, with
the published listing confirmed in `localStorage` as
`{property_type: "villa", price_sale: 1750000, mode: "buy"}`.

Fallback behaviour was verified by running with a deliberately invalid
`ANTHROPIC_API_KEY`: chat and search both answered normally from the
deterministic layer, and the server logged exactly one line —
`[suzi:text] ANTHROPIC_API_KEY rejected — falling back.`

**Not verified:** actual model output quality. No API key was available on
this machine, so the real-model path has been exercised only for its
failure modes. The first thing to do with a key is a pass over Suzi's
tone, answer length, and refusal behaviour against `lib/ai/prompts.ts`.
