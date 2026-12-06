# Phase 3 — multi-provider research alpha

## Use on the laptop

Pull the development branch, run npm ci, npm run build, npm run dev. Use the same SEC operator contact and Supabase settings as Phase 2. Sign in, open Company research, select **Compare multiple AI providers (Phase 3)** under Research interpretation. Choose two to four distinct providers, discover their available models with your saved or request-only keys, choose one model per provider, review the shared assumptions and authorize the selected calls. Re-enter request-only keys after model discovery. Click Generate research report. The same metrics and cash-flow scenarios appear alongside independent AI interpretations, a metric-by-metric comparison matrix, and a JSON export.

## Architecture

The authenticated comparison endpoint is POST /api/research/compare. It validates the ticker, valuation assumptions, one model per distinct provider, key source and explicit consent. Saved credentials are resolved server-side by the authenticated user ID and provider; a missing saved credential fails the request before sending billable model calls. It reserves one unit of the existing database-enforced daily allowance per attempted model (up to four, including failures); if some quota remains, provider selection order determines which calls are attempted. If no quota remains, return 429. A database error fails closed; prior reservations may be consumed even if no model call occurs. Model discovery is separately counted by the existing provider endpoints.

The SEC evidence and deterministic metrics are fetched/calculated once for the run. A SHA-256 fingerprint records the exact shared system and user messages; credentials, identity and raw filing prose are excluded. All selected, quota-authorized providers receive identical evidence, assumptions and limitations. They run in parallel, independently, with the existing 25-second provider timeout and up to 1,500 output tokens per call. No retries, provider substitution, additional paid judge or synthesis request. This bounds call count and requested output length, not exact monetary cost; provider pricing, reasoning tokens and account billing vary. Users authorize up to the selected call count. Configure provider-side budgets/restricted keys.

Each output must contain the four qualitative sections from Phase 2 plus exactly one assessment for each available metric ID. Assessments are favorable, unfavorable, mixed or uncertain. Unknown IDs, duplicate or missing assessments, disallowed links/numeric claims and invalid outputs are rejected; raw provider responses and keys are never returned. Format and reference validation is not semantic fact verification. Outputs that fail validation or upstream calls are explicitly marked unavailable; quota-skipped providers are marked not attempted. A failure does not alter deterministic financial metrics, valuation, other provider results or citations.

## Comparison rules

The deterministic synthesis counts only validated assessments:

- **Aligned:** two or more available models give the same non-uncertain signal.
- **Opposing:** at least one favorable and one unfavorable signal.
- **Different:** other non-identical combinations, such as mixed and uncertain.
- **Shared uncertainty:** all available signals are uncertain, with at least two models.
- **Insufficient:** fewer than two validated model responses.

Every row displays coverage against the total requested model count, plus underlying filing references. Alignment is not evidence of correctness, confidence, statistical independence, or a buy/sell recommendation. No numeric target or consensus forecast is synthesized. The comparison preserves separate model narratives; it does not pretend to semantically adjudicate them. Export includes the full shared report, evidence fingerprint, model identities, outcomes, assessment matrix and narratives, but no key. Report stays in browser memory until exported.

## Acceptance

Automated fixtures test distinct provider validation, identical prompts, parallelism, evidence fingerprint, per-metric coverage, opposition, uncertainty, partial failures, quota-skipped calls, credential echo rejection, authentication/session/quotas and preserving deterministic data. Existing Phase 1 and Phase 2 tests remain. Test two to four real providers on the same verified SEC issuer with restricted keys and explicit cost consent; inspect actual provider compatibility, billing, latency and output. Test saved and request-only modes and invalid outputs. Phase 2 live SEC/market-data and broader valuation limitations remain; this is not a full investment research report or production release. No additional services, subscriptions or database migrations are required.

## Automated QA evidence

Commit 9211e7f587b41511868f21f4d6c470bd0fd68f5f passed the build job of [GitHub Actions run 47709669540](https://github.com/mithunnagaraj/Equity-Lens/actions/runs/47709669540): clean npm installation, TypeScript checks, 71 automated tests passed (0 failed, 0 skipped), Next.js build and production dependency audit (0 vulnerabilities reported). Earlier complete Phase 3 implementation run 47709526208 passed. The isolated-db rerun for 47709669540 was still in progress when recorded. No live provider charges or live SEC data verification were performed. No new paid resources or database migrations were required.
