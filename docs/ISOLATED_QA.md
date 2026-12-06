# Phase 1 isolated acceptance tests

The live hosted project is not a test environment. Run the following on a disposable local Supabase stack on your Mac, with Docker running. No hosted project, production secrets, or paid provider calls are needed.

1. Install the Supabase CLI according to https://supabase.com/docs/guides/local-development and inspect `supabase --help`. The repository includes a local-only `supabase/config.toml` configured for email confirmation and Mailpit; use it as-is for the disposable test stack. Keep it independent of any linked hosted project.
2. In the generated local config, set Auth site URL and additional redirect URL to http://localhost:3000. Enable email confirmations, and use the local Mailpit email service. Use a reasonable local email send frequency (e.g. 1 second) and sufficient local email rate limit for two QA signups and a reset. Never disable hosted email verification or change hosted quotas.
3. Start the local stack (`supabase start`); migrations should run against local Postgres. If a **fresh disposable** local stack needs reset, inspect `supabase db reset --help` and explicitly choose local only. Never reset a linked or shared database. All three committed migration versions must be applied.
4. Use `supabase status` to identify the local API URL, local publishable/anon key, local service-role key and Mailpit URL. Set the following in your local terminal environment (do not commit the values or paste them into chat):

```bash
export EQUITYLENS_ISOLATED_TEST=yes
export EQUITYLENS_TEST_SUPABASE_URL=http://127.0.0.1:54321
export EQUITYLENS_TEST_MAILPIT_URL=http://127.0.0.1:54324
# Set EQUITYLENS_TEST_PUBLISHABLE_KEY and EQUITYLENS_TEST_SERVICE_ROLE_KEY locally.
npm ci
npm run test:isolated
```

The script refuses non-loopback endpoints, creates randomized test accounts, uses real signup and Mailpit verification/recovery, exercises profile and credential access isolation and encryption lifecycle, checks simultaneous quota requests and revoked sessions, and deletes its test users. It does not call any AI provider. It assumes the standard default local email templates, verification endpoints and Mailpit API. If the CLI version changes its local configuration or APIs, update the harness after inspecting the installed version. This script is an additional acceptance test, not included in the mock-only npm test suite. The isolated-db GitHub Actions job runs it against a disposable local stack with no hosted credentials. Check the actual CI conclusion before certifying results.

The separate browser UI and real provider tests remain required. Test sign-up, wrong password, unverified account, confirmation, recovery, expiry, signout, and the encrypted credentials UI with restricted provider keys. Only run potentially billable generation tests with explicit consent. See CREDENTIAL_VAULT.md for local vault setup.

Record only test statuses and non-sensitive diagnostics. Do not copy links, email tokens, secrets or API keys into GitHub issues.
