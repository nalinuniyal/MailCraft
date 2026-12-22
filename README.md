# Sendable

Build, test and ship HTML email. Drag and drop an email together, draft one with AI, or write and upload your own code; preview it across 27 simulated email clients in light and dark mode, run every pre-send check in one click, fix issues with AI, send real test emails and push the finished email to Salesforce. Works with any sending platform.

> **Honest previews.** Client previews are simulations: Sendable removes the CSS each client doesn't support (Can I Email data), resolves Outlook conditional comments and applies each client's dark-mode behaviour and Gmail clipping. They are not screenshots from real devices, so confirm important sends with a test send.

## What's inside
- **Visual builder** (`/builder/<id>`) – drag-and-drop email builder with 13 blocks (logo, heading, text, button, image, hero, columns, product, social links, footer, divider, spacer, custom HTML). Drag blocks in or click to add below the selected one; drag to reorder; move, duplicate and delete; undo/redo; edit text, colours, spacing and alignment per block; global width, fonts, colours, corner radius, preheader and dark-mode support. Starts from Blank, Newsletter, Promotion or Welcome layouts. It outputs table-based, Outlook-safe HTML that stacks on phones, and you can switch to the code editor at any time.
- **AI** – draft a whole email from a brief (opens in the builder), one-click actions (improve copy, shorten, fix grammar, stronger call to action, dark-mode safe, mobile-friendly, Outlook fixes, reduce size for Gmail, alt text, accessibility pass), change tone, translate into 14 languages, subject-line ideas, saved brand/style notes that every AI request follows, a review mode and a chat assistant. Each change is shown as a diff to approve. Which AI service runs behind it is never shown to people using the app; errors are generic and details go to the server log.
- **Colour themes** – 10 accent colours (Indigo default, Violet, Blue, Sky, Teal, Emerald, Amber, Orange, Rose, Graphite) plus light/dark, from Settings or the theme menu in the header. Saved to your account.
- **Studio** – Monaco editor with merge-tag highlighting, live validation, versions, templates and reusable blocks.
- **Inbox previews** (`/test/<id>`) – side-by-side grid of 27 clients (desktop, webmail, mobile), dark mode, images off, sample merge data, and an enlarged view listing the CSS each client drops.
- **Prepare for send** – one click runs HTML, accessibility (including WCAG contrast), CSS support, link and image, spam-signal and optional AI checks, then shows a readiness checklist and saves a QA report.
- **Subject & preview** – desktop and phone inbox mock-ups with approximate truncation.
- **Code tools** – CSS inliner, minifier that keeps Outlook conditionals, plain-text version.
- **Test sends** – up to 10 recipients through your own mail account. Connect Gmail/Google Workspace, Microsoft 365, Brevo or any SMTP server in Settings; Sendable signs in first and explains what to fix if it can't.
- **Install as an app** – Sendable is installable (Chrome/Edge: install button in the header; Safari: File › Add to Dock), so it opens in its own window without tabs or the address bar. There is also a full-screen button.
- **Import a design** (New email → Design) – upload a Figma/Sketch export (PNG, JPG, WebP, SVG) or a PDF, or paste a design link (Figma including Sites/Slides/FigJam, Adobe XD and other share pages via their preview image, Google Drive, Dropbox, OneDrive, or a direct image/PDF URL), and AI rebuilds it as email-safe HTML code or as editable drag-and-drop blocks. HTML and .eml files are imported directly. Pictures in the design become placeholders and links point to example.com, so review before sending. Figma links need a personal access token (Settings → Figma, stored encrypted). Needs an AI service that reads images (Gemini, Claude, Grok or Groq).
- **Tips** – design, development, accessibility and content suggestions read from each email's HTML (Studio Tips tab, builder sidebar) plus a tip on Home.
- **Personalize** (`/personalize`) – upload, paste or type your own test data tables (CSV, up to 2,000 rows), step through each subscriber and see exactly what they get. Runs AMPscript in a preview engine (SET/VAR, IF/ELSEIF, FOR, AttributeValue, Lookup/LookupRows against your tables, string/date/number functions, %%emailaddr%%-style system strings), plus generic merge tags (`{{ first_name | default: "there" }}`, `*|FNAME|*`). "Check every row" finds blank fields and script errors across the table. Platform-only functions (ContentBlockByKey, HTTPGet, Salesforce objects) are flagged, not guessed. The same test data fills Inbox previews and test sends.
- **Profile** (`/profile`, from the avatar menu) – photo (or name initials), name, accent colour, display and password. Settings keeps the editor, test sending, Figma and data export.
- **Sign-in** – animated sign-in and sign-up pages; people returning on the same browser are greeted by name with their email filled in ("Use another account" clears it).
- **Motion** – pages ease in, cards lift on hover, Home tips slide automatically (tips from your two latest emails first), all switched off for people who prefer reduced motion.
- **App feel** – full screen on the first click (Esc to leave, switch off in Settings → Display), and keyboard shortcuts shown for Mac (⌘) or Windows (Ctrl) automatically.
- **Salesforce** (`/salesforce`) – connect an org; send an email as a Classic email template with name, folder, subject, description, API name and active flag; convert merge tags to Salesforce merge fields with an editable mapping (`{{ first_name }}` → `{!Contact.FirstName}`); import existing Classic templates to edit and test, optionally linked so sending back updates the original; see every email that's in Salesforce; chat with your Agentforce agent.

## Stack
Next.js 16 (App Router) · TypeScript · Tailwind CSS v4 · shadcn/ui (Radix) · Monaco Editor · Supabase (Postgres, Auth, RLS) · Anthropic Claude API (server-side only) · Vercel.

## Deploying
See [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) for the Vercel + Supabase guide, environment variables, security checklist and pre-launch steps.

## Quick start

```bash
npm install
cp .env.example .env.local   # fill in values
npm run dev
```

### 1. Supabase
1. Create a project at supabase.com.
2. Apply the schema: in the SQL Editor run `supabase/setup.sql` (new project) or `supabase/upgrade.sql` (project that ran the earlier MailCraft setup). Or with the CLI: `supabase link --project-ref <ref> && supabase db push && psql "$DB_URL" -f supabase/seed.sql`.
3. Auth → URL configuration: set **Site URL** to your app URL and add `<app-url>/auth/confirm` to redirect URLs.
4. Copy the project URL and anon/publishable key into `.env.local`.

### 2. AI provider
Set at least one key; set two or more and Sendable switches to the next one automatically when a provider is rate limited or down (turn this off with `AI_FALLBACK=off`). All providers are called only from server code (`src/lib/ai/`, marked `server-only`), so keys never reach the browser. **Free options:** Google Gemini (aistudio.google.com/apikey, the most generous free tier), Cerebras (cloud.cerebras.ai) and Groq (console.groq.com).

| Provider | Key | Default models (override with `AI_MODEL_ANALYZE` / `AI_MODEL_ASSIST`) |
|---|---|---|
| Anthropic Claude | `ANTHROPIC_API_KEY` | `claude-opus-5-5` (analysis, fixes), `claude-sonnet-5-5` (assistant) |
| xAI Grok | `XAI_API_KEY` (or `GROK_API_KEY`) | `grok-4` |
| Google Gemini (free tier) | `GEMINI_API_KEY` (or `GOOGLE_API_KEY`) | `gemini-flash-latest` |
| Cerebras (free tier) | `CEREBRAS_API_KEY` | `gpt-oss-120b` |
| Groq (free tier) | `GROQ_API_KEY` | `openai/gpt-oss-120b` |

If several keys are set, the main provider is Claude, then Grok, Gemini, Cerebras, Groq, and the others are fallbacks; set `AI_PROVIDER=anthropic|xai|gemini|cerebras|groq` to choose the main one. Users can pick any configured provider's model in Settings. Grok and Groq go through their OpenAI-compatible APIs with JSON Schema output (falling back to JSON mode for models without it), and every answer is validated before it is used. Groq's free tier has low per-minute token limits, so large emails can be refused with a clear "too large" message; select a section and use the assistant instead. Without any key the AI tab says AI isn't configured and the AI routes return `503`; nothing is simulated.

How the AI features work:
- **AI analysis** (`POST /api/ai/analyze`, analysis model): structured findings with severity, explanation and an optional fix. Saved as an `analysis_reports` row of kind `ai` keyed by the HTML's SHA-256, so QA reports include it only for the exact same version.
- **Fix with AI** (`POST /api/ai/fix`): fixes one validator or AI finding.
- **Assistant** (`POST /api/ai/assist`, assistant model): chat about the email, optionally with the editor selection.
- Every change is returned as exact find/replace patches. The user reviews them in a side-by-side diff, picks which to apply, and can undo. Applying saves a version with source `ai`. The AI never writes to the project on its own.
- Requests use structured outputs (JSON Schema, re-validated with zod). On Claude they also use streaming, prompt caching for the system prompt, and server-side refusal fallbacks (`fallbacks: "default"`).
- Each user gets `AI_RATE_LIMIT_PER_HOUR` AI calls per hour (Postgres-backed), and HTML over `AI_MAX_HTML_BYTES` is not sent to the AI provider.

### Environment variables
| Variable | Required | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | anon or publishable key; RLS protects all data |
| `NEXT_PUBLIC_SITE_URL` | recommended | used for auth email redirects |
| `GEMINI_API_KEY`, `CEREBRAS_API_KEY`, `GROQ_API_KEY`, `ANTHROPIC_API_KEY`, `XAI_API_KEY` | at least one, for AI features | server only; more than one gives automatic fallback |
| `AI_PROVIDER` | no | `anthropic`, `xai`, `gemini`, `cerebras` or `groq`; default is the first key found |
| `AI_FALLBACK` | no | `off` to use only the main provider |
| `AI_MODEL_ANALYZE` / `AI_MODEL_ASSIST` / `AI_MODEL_VISION` | no | per-provider defaults above (`ANTHROPIC_MODEL_*` still work) |
| `AI_BASE_URL` | no | override the Grok/Groq API base URL |
| `AI_RATE_LIMIT_PER_HOUR` | no | default 30 |
| `AI_MAX_HTML_BYTES` | no | default 400000 |
| `LINK_CHECK_RATE_LIMIT_PER_HOUR` | no | default 20 |
| `ANALYZE_RATE_LIMIT_PER_HOUR` | no | full analysis runs, default 300 |
| `PROJECT_CREATE_RATE_LIMIT_PER_HOUR` | no | default 100 |
| `REPORT_RATE_LIMIT_PER_HOUR` | no | QA reports, default 60 |
| `LIBRARY_WRITE_RATE_LIMIT_PER_HOUR` | no | template and component saves, default 120 |
| `INTEGRATION_SECRET_KEY` | for Salesforce and in-app mail settings | `openssl rand -base64 32`; encrypts stored Salesforce secrets and SMTP passwords. Optional: without it a key is derived from an existing server secret |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | optional | server-wide mail account for test sends. Each user can instead connect their own in **Settings › Test sending** (no redeploy). TLS follows the port (465 = SSL, 587 = STARTTLS); quotes and app-password spaces are cleaned up |

Without Supabase variables the app shows a `/setup` page instead of crashing.

## Libraries
- **Seed data** (`supabase/seed.sql`): 11 template categories, 12 built-in templates and 15 components, generated from `scripts/seed/*.mjs` by `npm run seed:build`. The seed is idempotent (deterministic ids, upserts). Every built-in template passes Sendable's validator with no critical or high issues (`tests/seed.test.ts`).
- **Templates** (`/templates`): sandboxed, script-free thumbnails; filter by category, built-in or yours; "Use template" creates a new project. In the studio, ⋯ → *Save as template* stores your own.
- **Components** (`/components`, studio toolbar → *Insert*): `{{key|default}}` placeholders become form fields; values are HTML-escaped on insert. ⋯ → *Save selection as component* stores your own.

## Projects, versions and settings
- Every save is an immutable version. **Version history** (`/projects/<id>/history`, or studio ⋯ → *Version history*) compares any two versions side by side or as previews, downloads any version, and restores one. Restoring adds a new version; nothing is deleted.
- **Settings** (`/settings`): display name, theme, editor font size, default preview, password change, your workspace limits, and a JSON export of all your projects, versions, reports, templates and components.

## Security
- Nonce-based Content Security Policy on every response (`src/proxy.ts`, `src/lib/security/csp.ts`), plus HSTS, COOP, `nosniff` and a restrictive Permissions-Policy (`next.config.ts`).
- Email HTML is sanitized for previews and rendered in sandboxed iframes without `allow-scripts` or `allow-same-origin`.
- Uploads are type and size checked (1 MB); server actions reject bodies over 1.5 MB.
- Per-user hourly rate limits on AI, analysis, link checks, project creation, QA reports and library saves, stored in Postgres.
- RLS on every table; the Anthropic key is server-only. `/api/health` reports configuration without exposing secrets.

## Scripts
| Command | What it does |
|---|---|
| `npm run dev` | dev server |
| `npm run build` / `npm start` | production build |
| `npm run lint` · `npm run typecheck` | ESLint · TypeScript |
| `npm test` | unit tests (Vitest) |
| `npm run seed:build` | regenerates `supabase/seed.sql` from `scripts/seed/` |
| `npm run test:db` | applies migrations to a throwaway Postgres DB and runs RLS isolation tests (`PGURL` = superuser URL) |
| `npm run test:e2e` | Playwright end-to-end tests (`e2e/*.spec.ts`): starts `next start` on :3100 after `npm run build`, or set `E2E_BASE_URL` to test a running app. Needs a Supabase with email confirmation off. |
| `e2e/stack/up.sh` | starts a local Supabase-compatible stack in Docker (Postgres + GoTrue + PostgREST) and writes `.env.e2e` |

## Project layout
See `docs/ARCHITECTURE.md` for the architecture, folder structure, schema and phase plan.

## Data sources
Compatibility data: [Can I Email](https://www.caniemail.com) via the MIT-licensed `caniemail` npm package. The snapshot date is shown in the UI.
