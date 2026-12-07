# EquityLens — Project plan and implementation roadmap

**Baseline:** v0.3 development alpha, December 6, 2026  
**Status:** Active development; not production ready.

This document records the agreed project direction and turns it into an implementation backlog. The architecture and five delivery phases reflect the earlier decisions. Detailed acceptance criteria, module boundaries, and test gates below are proposed engineering refinements, not claims that those features already exist.

## 1. Product vision

EquityLens is an AI-powered equity research platform and reusable research skill that helps users understand companies, financial performance, valuation, risks, potential stock-price scenarios, and portfolio exposure. It should produce evidence-backed reports rather than unsupported price predictions.

### Agreed product decisions

- Public, multi-user web application.
- Bring your own key (BYOK): each user supplies API credentials for their chosen AI providers. Provider charges belong to the user's provider account; EquityLens must not silently fall back to a platform-funded model.
- Support Google Gemini, Anthropic Claude, xAI Grok and OpenAI, with dynamic model discovery where available.
- Independent financial-data engine: retrieve and normalize source data separately from model reasoning, so providers analyze a consistent set of facts.
- Interactive onboarding: ask which company/ticker, exchange where ambiguous, research mode, time horizon, risk preference and selected AI providers; collect only inputs necessary for the selected mode.
- Standardized valuation framework and report format across providers.
- Support single-company research, company comparison, watchlists, portfolios, recurring monitoring and thesis reassessment.
- Shareable reusable EquityLens skill (GitHub and downloadable ZIP), usable with ChatGPT and coding assistants, alongside the web platform.
- Keep initial development costs low; do not provision paid services without explicit approval.

## 2. Target architecture

**Stack:** Next.js / TypeScript, Supabase Auth and PostgreSQL with row-level security (RLS), Vercel hosting, provider adapters and modular research/data engines. The current v0.3 source is a small JavaScript Next.js alpha; the modular TypeScript monorepo is the target, not the current file layout.

```mermaid
flowchart TD
  U[User] --> W[Next.js web workspace]
  W --> A[Supabase authentication]
  W --> API[Authenticated server API]
  API --> Q[Authorization and usage limits]
  API --> V[Encrypted provider credential vault]
  API --> R[Research coordinator]
  R --> F[Independent financial data engine]
  F --> S[Licensed market data and filings]
  R --> M[Deterministic valuation and metrics]
  R --> P[Provider adapter interface]
  V --> P
  P --> G[Gemini]
  P --> C[Claude]
  P --> X[Grok]
  P --> O[OpenAI]
  R --> Z[Evidence validation and synthesis]
  Z --> D[Reports and portfolio data]
  D --> W
```

### Target repository structure

```text
apps/web/                     Next.js UI, API routes and authentication
packages/ai-engine/           Provider interfaces, adapters and model discovery
packages/financial-data/       Data retrieval, normalization and provenance
packages/research-engine/      Research workflows and deterministic valuation
packages/shared/              Shared schemas and types
supabase/migrations/           Versioned database schema and policies
skills/equitylens/             Portable research skill and reference framework
tests/                        Unit, integration, security and end-to-end tests
docs/                         Roadmap, architecture and operational guidance
```

Proposed data model: profiles, provider_credentials, user_preferences, research_requests, research_reports, model_analyses, watchlists, portfolios, holdings and usage records. Use migrations, foreign keys, ownership constraints, RLS, retention policies and explicit server-side authorization. Do not expose stored credentials to the browser or through database APIs.

### Security and cost boundaries

- Verified identities, session validation, account recovery, cross-user isolation, server-side key handling and per-user request limits.
- Current alpha uses a key per request, with no persistent AI key storage. Persistent BYOK is a future deliverable: authenticated encryption (AES-256-GCM or equivalent), unique nonces, authenticated user/provider context, key versioning, rotation, deletion, and server-only encryption secrets or managed key service. Never commit secrets or log API keys.
- Permit only fixed/allowlisted provider endpoints. Validate inputs, cap request size, model output, execution time, concurrency and spend. No silent provider substitution or automatic billable retries.
- User confirms potentially billable provider tests; expose usage/cost estimates where supported. Provider billing and market-data licenses are separate from hosting.
- For public registration, reliable transactional email delivery, correct redirect allowlists, abuse controls, secure recovery and password policy are release gates. No domain or paid SMTP service has been purchased.

## 3. Research workflow and valuation framework

### User journey

1. Select research mode and security or portfolio; resolve symbol, exchange, currency and asset type.
2. Select analysis horizon and AI provider(s)/model(s).
3. Retrieve a timestamped, normalized financial-data packet with source references.
4. Compute financial metrics and valuation scenarios deterministically where possible.
5. Send the same evidence packet and report instructions to the selected provider(s).
6. Validate numerical claims, assumptions, missing information and source citations; synthesize disagreement rather than hiding it.
7. Display report, uncertainty, catalysts, downside risks and follow-up monitoring conditions. Persist only authorized research outputs; allow export and deletion.

### Research coverage

- Company, business model, segments, competitive position and industry conditions.
- Financial statements and trends: revenue, margins, earnings, cash flow, capex, debt, liquidity, dilution, return on capital and financial health.
- Valuation: applicable DCF/free cash flow, relative multiples and comparable companies. Use sector-appropriate methods; mark inapplicable approaches. Explicit discount rates, growth assumptions, terminal value and sensitivity analysis.
- Bear/base/bull scenarios with assumptions, valuation ranges, time horizons, catalysts and invalidation conditions. Do not portray model-generated targets as guarantees.
- Analyst estimates/consensus, technical trends (price, volume, moving averages and support/resistance), institutional holdings and sentiment when sourced and relevant.
- Portfolio intelligence: concentration, sector and asset exposure, correlated risk, position sizing context and thesis changes.
- Data integrity: as-of dates, filing/reporting periods, source links, currency and units, splits, missing data, stale data warnings, and distinction between facts, calculations and opinions.

### Standard report sections

1. Executive summary and research conclusion.
2. Company snapshot and price/data timestamp.
3. Business and competitive analysis.
4. Financial health and historical performance.
5. Valuation calculations and assumptions.
6. Bear/base/bull scenario table and sensitivities.
7. Catalysts, risks, technical/institutional signals when available.
8. Investment thesis, conditions to reassess, confidence and limitations.
9. References and data provenance.

This is research and educational tooling, not personalized fiduciary advice. Do not fabricate financials, citations, analyst ratings, live prices or forecasts. If required data is unavailable, say so and restrict the conclusion accordingly.

## 4. Five-phase delivery roadmap

| Phase | Scope | Current status | Exit criteria |
| --- | --- | --- | --- |
| 1. Platform foundation | Authentication, profiles, database/RLS, local setup, provider adapter foundation, secure BYOK, testing | Working per developer confirmation; isolated CI passed; remaining release gates tracked | Local clean build, verified signup/login/recovery, reliable email, isolation tests, live provider tests, versioned migrations, secure credential handling |
| 2. Single-AI research | Financial data engine, deterministic metrics and valuation, interactive research intake, standardized report | Expanded SEC research, manual sourced market context and normalized-input FCFF; live/vendor acceptance pending | One company research report with verified data, citations, reproducible calculations, error handling and export |
| 3. Multi-AI research | Provider/model selection, shared evidence packet, parallel independent analysis, comparison and synthesis | Initial multi-provider comparison implemented; automated build and regression tests passed; live acceptance pending | At least two selected providers analyze identical inputs; differences and unsupported claims identified; per-run cost/timeout controls |
| 4. Portfolio and watchlists | Holdings, watchlist, comparison, exposure and monitoring, thesis reassessment | Initial private snapshot workspace implemented; isolated and hosted migration acceptance pending | User-owned data isolated; accurate portfolio calculations; monitoring opt-in and source timestamps |
| 5. Production and growth | Reliability, performance, security review, public onboarding, deployment pipeline, skill distribution, observability | Not started | Approved release gates, operational runbook, rollback, privacy/retention, licensed data, usage limits and cost controls |

### Phase 1 — immediate backlog

- [x] Supabase project provisioned in Canada Central; profiles and ownership policies created.
- [x] Development Vercel application deployed.
- [x] Registration, sign-in, profile, logout, forgot password, reset password and resend confirmation implemented.
- [x] Request-only provider adapters for all four AI providers; model listing and explicit text-generation connectivity test implemented.
- [x] Database-backed daily provider quota and session checks implemented; synthetic database isolation tests passed.
- [x] Original Vercel build passed 31 mocked provider/recovery unit tests.
- [x] Local development adaptation uploaded to the GitHub development branch.
- [x] Add and review the lockfile, install into a clean directory using Node.js 22, and verify the tests, build and dependency audit.
- [ ] Validate signup, confirmation, login, password reset and logout in a real browser; fix redirect and email delivery issues.
- [ ] Test all four providers using restricted user-supplied keys; verify unsupported models, quotas and billing errors.
- [x] Recover the two deployed migration files with their original versions and document fresh-project setup.
- [x] Replay all three migrations on an isolated Supabase instance and verify profile isolation and quota concurrency using test users. GitHub Actions run 47703143526 completed successfully.
- [x] Implement opt-in AES-256-GCM credential vault with user/provider-bound AAD, versioned keyring, masked metadata, save/use/rotation/delete, request-only fallback, session checks and automated security tests (GitHub Actions build and audit passed; live provider and isolated acceptance verification remain required).
- [x] Reorganize into npm workspaces: apps/web, shared and AI packages, and typed financial-data/research-engine contracts; preserve the root dev/build commands. The workspace build/typecheck passed GitHub Actions. Web UI and adapter runtime remain JavaScript pending incremental TypeScript migration.
- [x] Add a GitHub Actions workflow for clean install, tests, build and dependency audit.
- [ ] Configure required GitHub checks before linking any automated Vercel deployments. The existing build/typecheck/test/audit workflow has passed; the new isolated database job must also pass.

**Known alpha blockers:** Supabase default email sending rate limits caused registration/recovery errors; hosted authentication settings require dashboard access. The existing hosted DB is shared by local development and the deployed alpha. Do not delete unidentified accounts or bypass email verification. No live end-to-end authentication or provider test has been certified. The uploaded branch is a local-development adaptation, not a byte-identical export of deployed source. The development branch now has an optional encrypted vault and typed workspace packages; the live Vercel alpha is not automatically updated. See docs/CREDENTIAL_VAULT.md and docs/ISOLATED_QA.md. The initial Phase 2 SEC fundamentals and single-model research implementation is now on the development branch. Live SEC and AI acceptance remains pending.

### Phase 2 — initial implementation

- [x] Select initial no-subscription SEC EDGAR source for US GAAP annual reports; document coverage and fair-access constraints.
- [x] Implement ticker resolution and annual financial statement normalization with filing provenance.
- [x] Implement deterministic metrics and editable illustrative bear/base/bull cash-flow proxy valuation.
- [x] Add single-company research intake, one-provider model discovery, request-only or saved BYOK, evidence-format validation and report export.
- [x] Verify automated Phase 2 tests and build: commit 111f60c2 passed 62 tests (zero failures/skips), TypeScript contract checks, Next.js compilation and production dependency audit. See run 47704610895, build job; full isolated-db rerun was still in progress when recorded.
- [ ] Verify live SEC data and each selected provider on actual supported issuers.
- [x] Implement private dated market-context import, annual multiples and peer comparisons, SMA/RSI, analyst snapshot, business notes, normalized-input FCFF and sensitivity. Vendor terms reviewed; automated market-data licensing remains a separate open gate (no subscription authorized).
- [ ] Finish live standardized report acceptance and browser verification before calling Phase 2 complete. Added manual quote UI, advanced import and live acceptance harness. Expanded automated build passed 79 tests (run 47716794798 build job), zero reported dependency vulnerabilities; filing-backed reconciliation regression added.
- [ ] Select and approve a licensed automated market-data feed for public multi-user use; independently verify quotes, Canada/IFRS coverage, broader industry-specific methods and analyst/peer data. Manual import is not an automatic feed.

See [Phase 2 implementation and acceptance guide](PHASE_2_RESEARCH.md) and [extended market context and valuation](PHASE_2_MARKET_CONTEXT.md). User confirmed Phase 1 is working on December 6, 2026 and authorized Phase 2 development. This does not waive production security and release checks or certify unspecified live provider test cases.

### Investor-first report refinement (Phase 2 and 3)

See [Investor-first research report](INVESTOR_REPORT_SPEC.md). User feedback requires a concise investment thesis, 3-month, 6-month, 1-year, 3-year and 5-year conditional price scenarios, plain-language analyst-style sections and expandable calculations. AAPL screenshot confirms one live SEC report generated; other issuer, provider, market-data and forecast acceptance remains open. First implementation adds Dashboard / Stock research / Settings navigation, simplified intake, expandable details and deterministic five-horizon conditional price scenarios from a dated imported quote plus either opt-in historical sensitivity or explicitly sourced forward EPS/exit P/E inputs. Missing and unsupported data produce unavailable rows, not invented forecasts. Full independent market/forecast data, richer analyst evidence, automatic assumption proposals, browser acceptance and session persistence remain open.

- [x] Investor-first dashboard navigation and progressive-disclosure research report.
- [x] Five-horizon conditional price scenario engine, with historical sensitivity and sourced forward-input methods; methodology/export included. Automated QA result tracked separately.
- [x] Automated eligible quarterly SEC evidence, comparable prior-year quarter, extended profitability/liquidity/earnings-quality metrics and shared single/multi-AI evidence.
- [x] Implement optional licensed quote connector with explicit approval gate, authorization, date/identity validation and private browser workflow (disabled by default; no vendor subscription).
- [ ] Approve and activate licensed market-data feed after contractual rights, listing mappings and shared budget controls are verified; live quotes and forward estimate feeds not yet available.
- [ ] Broader analyst narrative, segment/competitive/management/ownership/news data, professional horizon-specific forecasts and sector methods.
- [x] Private hybrid web research: copy/paste external ChatGPT research, optional consented OpenAI Responses web search, strict source-linked candidate schema, user review before applying quote/forward assumptions, private opt-in same-session same-day reuse.
- [ ] Live web-search model compatibility, independent source fact verification, durable private caching and daily watchlist workflow, other provider search adapters, and comparison of forecast assumptions with consistent evidence; no unattended billable AI.
- [ ] Browser/mobile usability and live acceptance; persistent authentication/preferences and optional credential vault configuration remain outstanding.

### Phase 3 — multi-AI comparison

- [x] Multi-provider/model selection (two to four distinct providers), saved or request-only credentials, explicit consent.
- [x] Single shared financial evidence packet, immutable deterministic metrics and reproducible SHA-256 prompt fingerprint.
- [x] Parallel independent provider calls, existing per-user quota reservation per model, 25-second per-provider timeout, output cap and partial-result handling.
- [x] Strict evidence-reference and assessment validation, deterministic metric comparison, separate model narratives and complete JSON export.
- [x] Verify automated Phase 3 regression tests and application build: commit 9211e7f passed 71 tests, TypeScript checks, Next.js build and production dependency audit (zero reported vulnerabilities). See GitHub Actions run 47709669540; isolated-db rerun was still in progress when recorded.
- [ ] Live acceptance with at least two selected providers, same issuer/evidence, saved and request-only keys, billing and latency checks.
- [ ] Final report usability, source quality and outstanding Phase 2 data/valuation acceptance before calling Phase 3 complete.

See [Phase 3 implementation guide](PHASE_3_COMPARISON.md). Model alignment is not fact verification or investment confidence. The user authorized continued development; earlier live acceptance and production gates remain open.

### Phase 4 — portfolio intelligence (planned)

See [Phase 4 detailed implementation plan](PHASE_4_PLAN.md). Proposed first increment uses user-owned portfolio/watchlist CRUD and explicitly dated manual quote/FX snapshots. Automated market data, ETF look-through, historical risk and background monitoring are gated on licensing, coverage, consent and budget. Initial snapshot workspace added: named holding/watch groups, private owner-scoped rows, manual price/cost, per-currency totals, coverage, concentration, sector/ETF buckets, stress, thesis review and on-demand thresholds. Separate FX conversion, persistent report history, multiple security comparison and monitoring event history remain outstanding.

- [x] 4.1 Initial tenant-isolated portfolio/watchlist persistence code and migration; acceptance pending.
- [x] 4.2 Initial manual snapshot dashboard with decimal arithmetic and separate CAD/USD totals; historical FX conversion and full base-currency portfolio rollup remain open.
- [ ] 4.3 Multi-security comparison and portfolio exposure/stress analysis.
- [ ] 4.4 Saved research and investment thesis tracking.
- [ ] 4.5 On-demand monitoring, rule evaluation and in-app alerts.
- [ ] 4.6 Approved market-data integration and optional automation gate.
- [ ] 4.7 Regression, isolated database and live browser acceptance.

## 5. Testing and release management

Testing Lead is an engineering responsibility, not a claim that an independent human or agent has signed off. Require reproducible evidence for every test result.

| Test layer | Required coverage |
| --- | --- |
| Unit | Provider mapping, schema validation, recovery states, redaction, financial calculations, valuation edge cases |
| Integration | Supabase auth and RLS, quota atomicity, credential lifecycle, provider and financial data contracts |
| End-to-end | Signup/confirmation/recovery, research intake, single and multi-provider flows, reports, portfolio permissions |
| Security | Cross-tenant access, expired/revoked sessions, malicious input, key leakage, CSRF/SSRF, rate limiting, dependency scans |
| Data quality | Source provenance, date/currency/units, missing inputs, reproducibility, no fabricated metrics |
| Reliability | Provider timeout, API quota failures, partial results, network outage, retries, concurrency and cost caps |

Use a separate development/test environment when available. Avoid permanent test users, production credentials, and paid test calls without explicit consent. Store test evidence in CI logs or test reports, never secrets. Track unit results separately from mocked integration and live end-to-end results.

### Definition of done

Acceptance criteria satisfied; tests passing; no unresolved critical security or data-integrity issues; documentation and migration changes committed; reviewer can reproduce behavior locally. Production requires explicit approval, successful staged validation, monitored rollout and rollback plan. Keep main stable while the development branch is tested.

## 6. Distribution and operating model

- GitHub is the intended single source of truth; use feature branches, reviewed changes and traceable commits.
- Mac local development via VS Code/Codex with Node.js 22; see README.
- Publish the reusable skill with SKILL.md, valuation framework, report template, onboarding and portfolio references, setup guides, changelog and license; provide ZIP distribution. Keep the skill and web research specifications aligned.
- Host web app on Vercel; use Supabase Auth/Postgres for user data. Configure environment variables in deployment settings, not in source.
- Track provider/financial data cost, data usage terms, privacy, deletion and reliability before opening public access.

## 7. Decisions still open

- Select an independent financial-data vendor and confirm licensing, market coverage, quote delay, quotas and cost before integrating.
- Approve SMTP/domain approach and separate test environment if needed; no additional paid service authorized.
- Select durable encryption/key-management approach and retention policy.
- Confirm exact model capabilities, pricing and compatibility dynamically rather than hardcoding current model IDs.
- Decide report export formats, monitoring schedule options, and production support/operating costs before public launch.

**Next development milestone:** replay the migrations in isolated Supabase and run the browser authentication and four-provider acceptance checks. Confirm required GitHub checks and resolve the remaining vault and TypeScript migration decisions. See [Phase 1 QA results](PHASE_1_QA.md).
