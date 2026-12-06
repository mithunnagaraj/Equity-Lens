# EquityLens v0.3 — local development alpha

Next.js authentication, profiles, password recovery and request-only BYOK for Google Gemini, Anthropic Claude, xAI Grok and OpenAI.

This branch reconstructs the deployed v0.3 alpha from its implementation; it is not a byte-identical export. Local environment variables replace the hardcoded public Supabase connection and redirect; email rate-limit errors are shown explicitly. It is not the complete equity research platform.

## Project plan

Read [the agreed EquityLens project plan and implementation roadmap](docs/PROJECT_PLAN.md) for the product scope, architecture, research framework, five delivery phases, current blockers and testing gates.

## Run on a Mac

Requires Node.js 22 and npm.

```bash
git clone --branch equitylens-v0.3 https://github.com/mithunnagaraj/Equity-Lens.git
cd Equity-Lens
cp .env.example .env.local
npm install
npm test
npm run dev
```

Open http://localhost:3000. The example contains the existing hosted Supabase project's **public publishable** key, not any service-role key. No private AI keys or database credentials should be committed.

### Supabase setup

The existing project is anqzxarwxzsoucvtojuj. Local development uses that same hosted database and users, not a separate test database. On the project's Authentication > URL Configuration page, add **http://localhost:3000** to Redirect URLs. Keep the hosted site URL https://equitylens-alpha.vercel.app. The local app explicitly requests the redirect in NEXT_PUBLIC_APP_URL. Restart the dev server after changing environment variables. To return verification emails to the hosted application instead, set NEXT_PUBLIC_APP_URL to its HTTPS address.

The existing project already has the profiles and consume_byok_quota RPC. This repository does not yet contain the full database migration history; do not run the app against a new blank Supabase project without provisioning the schema and updating CSP for the new project.

Sign up with your own email and password. Email confirmation is required. The default Supabase SMTP is rate-limited and only intended for development; repeated registration/reset requests can return HTTP 429. Running locally does not remove the hosted email limit. Configure a custom SMTP provider for broad public registration. No existing user is automatically assigned a password.

## Testing

`npm test` runs 31 unit tests with mocked provider and recovery responses. `npm run build` runs those tests then Next.js compilation. Dependency installation creates a lockfile; review and commit it before future releases. The original Vercel build passed 31 tests, but this reconstructed branch requires its own local install/build and browser tests. Live email confirmation, password reset and real provider calls are not yet verified.

## Security / limitations

- Provider keys are submitted for individual requests, not stored by the application.
- Verified email, user session checks, fixed upstream endpoints and database-enforced 20 requests per user per UTC day.
- Generation tests require consent and may incur provider charges.
- This is a development alpha; do not share production keys. Live financial data, valuation, research reports, persistent encrypted credentials, full CI/CD and production security review remain incomplete.
- Sessions are in memory; refresh requires sign-in.

## Vercel

The existing deployment is not linked to this branch. Before connecting GitHub to Vercel, set the public Supabase environment variables and NEXT_PUBLIC_APP_URL=https://equitylens-alpha.vercel.app in Vercel. Do not promote this branch until the local build and authentication flows are tested.
