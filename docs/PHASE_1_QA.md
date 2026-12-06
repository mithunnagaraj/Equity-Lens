# Phase 1 QA results

Verified December 6, 2026 on the `equitylens-v0.3` development branch.

| Check | Evidence |
| --- | --- |
| Clean install | `npm ci` succeeded in a fresh temporary checkout copy using Node.js 22.23.5 and the reviewed lockfile. |
| Automated tests and build | `npm run build` passed 33 tests and completed Next.js production compilation. The route tests mock Supabase and Gemini responses and verify origin checks, JSON and body validation, confirmed email, quota enforcement, and redacted response handling. |
| Dependency audit | `npm audit --omit=dev --audit-level=high` reported zero vulnerabilities after pinning patched PostCSS 8.5.23. The original dependency graph reported one high and one moderate finding. |
| Hosted migration history | Read-only Supabase inspection confirmed migration versions `20261206171118` and `20261206172541`. The files were recovered from the recorded SQL. |
| Hosted access controls | Catalog checks confirmed RLS on profiles, credentials and quota. Anonymous roles lack profile read and quota RPC access. Authenticated roles can invoke the quota RPC and cannot read credential rows directly. These checks establish grants and RLS status. Multi-user isolation and concurrent quota behavior still need runtime tests. |
| Hosted security advisor | Leaked-password protection is disabled. The advisor also reports policy-free RLS on the quota and credential tables. Their current design grants no direct access to client roles. Review the [Auth password protection options](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection) before public registration. |
| GitHub Actions | Build and audit workflow added. Remote execution and branch protection are pending. |

## Roadmap comparison

- **Phase 1.** Auth, profiles, account recovery, provider discovery and request-only generation are implemented. Fixed a route variable that shadowed the URL constructor and caused a 500 before authorization could run. The route now rejects invalid content types, accepts copied keys with surrounding quotes or whitespace, and prioritizes stable Gemini Flash models over preview options. Antigravity agents use a different API and are excluded from the text test.
- **Phase 1 gaps.** The shared hosted project has known SMTP limits. Auth redirects and live mail delivery need verification. The React page still combines account and provider flows, and the app lacks the planned TypeScript module layout and server-only credential vault. The credential table is schema groundwork. Key rotation, deletion and encryption lifecycle tests require a vault design decision.
- **Phases 2–5.** This checkout has the signed-in provider/profile workspace. A dedicated dashboard, durable watchlist and portfolios, financial data and valuation, evidence-backed reports, multi-provider research, operational monitoring, and skill distribution are absent from this branch.

## Pending acceptance checks

1. In isolated Supabase, replay the migrations and run signup, confirmation, profile save, logout, recovery and sign-in with the new password in a browser. Include the rejected unconfirmed sign-in, expired recovery link and wrong-password paths. Use test accounts and the local mail catcher where available.
2. Use two verified test users to check profile cross-user reads and writes, verify that private tables cannot be accessed from the client API, and test the quota boundary and a revoked session. Exercise concurrent calls against the same quota near the limit.
3. With restricted keys entered locally, run model discovery for Gemini, Claude, Grok, and OpenAI. Confirm charges before running the generation test for each. Record only statuses and model identifiers. Check rejection of unsupported models and verify sanitized quota and billing errors.
4. Confirm the GitHub workflow runs successfully and establish required checks before enabling deployment automation.

This pass used no live provider keys, did not send Auth mail, and made no hosted database changes.

## Phase 1 follow-up — December 6, 2026

- Applied additive hosted migration 20261206211124_credential_session_check and committed the exact SQL. Transactional synthetic-user checks passed for verified own session, cross-user session rejection, unconfirmed account rejection, expired session rejection and revoked session rejection. Temporary rows rolled back. No provider credential or mail data touched.
- Vault commit 17abae27 passed clean installation, all automated tests, Next.js build and production dependency audit: https://github.com/mithunnagaraj/Equity-Lens/actions/runs/47702539818.
- Workspace commit 4b2e47ed passed the same CI checks including TypeScript contract checking: https://github.com/mithunnagaraj/Equity-Lens/actions/runs/47702930163.
- Optional credential storage is not enabled on the hosted application. Configure server-only secrets locally only after review.
- Isolated local Supabase configuration and a new CI job now exercise real Auth email verification/recovery via Mailpit, RLS, encryption lifecycle and concurrent quota checks with disposable test users. The new job has not yet been certified. Real browser authentication, live provider tests, hosted SMTP, and required repository checks are still pending.
