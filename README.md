# EquityLens v0.3 — local development alpha

Next.js authentication, profiles, password recovery and request-only BYOK for Google Gemini, Anthropic Claude, xAI Grok and OpenAI.

This branch reconstructs the deployed v0.3 alpha from its implementation; it is not a byte-identical export. Local environment variables replace the hardcoded public Supabase connection and redirect; email rate-limit errors are shown explicitly. It is not the complete equity research platform.

## Project plan

Read [the agreed EquityLens project plan and implementation roadmap](docs/PROJECT_PLAN.md) for the product scope, architecture, research framework, five delivery phases, current blockers and testing gates.

## Repository layout

This branch now uses npm workspaces. Next.js lives in `apps/web`, the provider adapter runtime lives in `packages/ai-engine`, and shared, financial-data and research-engine TypeScript contracts live in `packages/`. The latter two are interfaces only; no financial data vendor or valuation engine has been implemented. The root commands and existing root `.env.local` still work. `npm run typecheck` checks the TypeScript contracts. See [encrypted credential vault](docs/CREDENTIAL_VAULT.md) and [isolated acceptance tests](docs/ISOLATED_QA.md).

## Run on a Mac

Requires Node.js 22 and npm.

```bash
git clone --branch equitylens-v0.3 https://github.com/mithunnagaraj/Equity-Lens.git
cd Equity-Lens
cp .env.example .env.local
npm ci
npm test
npm run dev
```

Open http://localhost:3000. The example contains the existing hosted Supabase project's **public publishable** key, not any service-role key. No private AI keys or database credentials should be committed.

### Supabase setup

The existing project is anqzxarwxzsoucvtojuj. Local development uses that same hosted database and users, not a separate test database. On the project's Authentication > URL Configuration page, add **http://localhost:3000** to Redirect URLs. Keep the hosted site URL https://equitylens-alpha.vercel.app. The local app explicitly requests the redirect in NEXT_PUBLIC_APP_URL. Restart the dev server after changing environment variables. To return verification emails to the hosted application instead, set NEXT_PUBLIC_APP_URL to its HTTPS address.

The existing project has both checked-in migrations applied. Use an isolated database for new setup or testing.

#### Fresh local Supabase

Install the Supabase CLI and start a Docker-compatible runtime. From the repository root, run `supabase init` once, then `supabase start`. If you initialized the project earlier, review the local migration list with `supabase migration list --local`. On a disposable local instance, `supabase db reset --local` replays the files in `supabase/migrations/` and replaces local database data.

Configure Supabase Auth to require email confirmation. Set the local site URL and allow `http://localhost:3000` in the additional redirect URLs in `supabase/config.toml`. Restart the local Supabase stack after configuration changes. Use the local API URL and public publishable key (or legacy anon key) in `.env.local`, with `NEXT_PUBLIC_APP_URL=http://localhost:3000`. Open the local mail catcher shown by the CLI to read confirmation and recovery messages. The app derives the Auth connection allowlist from the configured API URL.

For a fresh hosted test project, review both migrations, link the CLI to that specific project, inspect the pending changes with `supabase db push --dry-run`, and apply with `supabase db push` only after verifying the target. Configure the hosted Auth email confirmation and redirect allowlist separately. The migration files contain database schema and permissions. Auth settings and email delivery are configured per environment.

Sign up with your own email and password. Email confirmation is required. The default Supabase SMTP is rate-limited and only intended for development; repeated registration/reset requests can return HTTP 429. Running locally does not remove the hosted email limit. Configure a custom SMTP provider for broad public registration. No existing user is automatically assigned a password.

## Testing

`npm test` runs unit and mocked API route tests. `npm run build` runs the tests and production compilation. The GitHub Actions workflow runs a clean Node.js 22 install, build, and dependency audit. See [Phase 1 QA results](docs/PHASE_1_QA.md) for evidence and live test gates.

## Security / limitations

- Provider keys are submitted for individual requests, not stored by the application.
- Verified email, user session checks, fixed upstream endpoints and database-enforced 20 requests per user per UTC day.
- Generation tests require consent and may incur provider charges.
- This is a development alpha; do not share production keys. Live financial data, valuation, research reports, persistent encrypted credentials, full CI/CD and production security review remain incomplete.
- Sessions are in memory; refresh requires sign-in.

## Vercel

The existing deployment is not linked to this branch. Before connecting GitHub to Vercel, set the public Supabase environment variables and NEXT_PUBLIC_APP_URL=https://equitylens-alpha.vercel.app in Vercel. Do not promote this branch until the local build and authentication flows are tested.

## Phase 1 acceptance status

The latest branch adds the opt-in encrypted credential vault and TypeScript workspace layout. See [isolated QA](docs/ISOLATED_QA.md), [vault configuration](docs/CREDENTIAL_VAULT.md) and [QA evidence](docs/PHASE_1_QA.md). The build CI workflow passed for the vault and workspace commits. Isolated database CI results and live authentication/provider tests are still required. The development branch is not deployed automatically.

## Phase 2 single-company research

The signed-in workspace now includes an initial SEC EDGAR company research feature. Configure `EQUITYLENS_SEC_CONTACT` with a real contact email in root `.env.local`; see [Phase 2 research setup and acceptance](docs/PHASE_2_RESEARCH.md). Supports annual US GAAP 10-K fundamentals, deterministic illustrative valuation, one selected AI model and JSON export. No current market quotes or Canadian-only coverage. This implementation is not a public release.

## Phase 3 multi-provider research

In Company research, choose **Compare multiple AI providers (Phase 3)**, select two to four distinct providers and models, and authorize up to that many calls. The existing financial packet and valuation are shared, models run independently, and the comparison matrix displays alignment, opposing signals, different interpretations and uncertainty. See [Phase 3 setup and acceptance](docs/PHASE_3_COMPARISON.md). No extra service configuration is needed beyond Phase 2 and your chosen provider keys.

## Phase 4 — portfolio intelligence (planned)

See the [Phase 4 implementation plan](docs/PHASE_4_PLAN.md) for the proposed dashboard, tenant-isolated portfolios and watchlists, CAD/USD valuation, risk calculations, research history, thesis monitoring, market-data gate and QA criteria. This is a plan only; no Phase 4 feature is implemented yet.

### Expanded Phase 2 market context

After generating a company report, use the private manual quote or authorized JSON import. See [market context and FCFF guide](docs/PHASE_2_MARKET_CONTEXT.md), including the opt-in live acceptance script. No automated market-data license or feed has been purchased.

### Investor-first research

Dashboard > Stock research opens the simplified company report. The five-horizon price scenario engine accepts an authorized dated quote and opt-in historical EPS sensitivity or sourced forward EPS/P/E assumptions. These are conditional illustrations, not automatic forecasts. Details and original evidence remain expandable and exportable. See [investor report specification](docs/INVESTOR_REPORT_SPEC.md).

### Private daily web research

Generate a company report and expand Daily web research. Copy the ticker-specific prompt into a web-enabled ChatGPT conversation and paste its JSON back (no EquityLens AI call), or optionally use a request-only OpenAI key and compatible Responses model with billing consent. Review the linked sources, quote, split/share basis and assumptions before applying. Reuse a candidate within the same signed-in session and UTC date only if permitted. See [investor report specification](docs/INVESTOR_REPORT_SPEC.md). No new market-data subscription or unattended search is required.
