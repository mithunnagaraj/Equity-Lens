# Phase 4 — Portfolio Intelligence: implementation plan

Status: Proposed plan; implementation not started. Baseline: commit 870b62b, December 6, 2026. Phase 3's full CI run 47709768536 passed; live research acceptance and broader market-data coverage remain open. This plan refines the agreed roadmap rather than waiving earlier release gates.

## 1. Goals and boundaries

Transform single-company research into persistent, private portfolio intelligence. Support multiple named portfolios, watchlists, side-by-side stock comparisons, transparent portfolio calculations, research history, thesis tracking and opt-in alerts. Reuse the existing SEC normalization, deterministic cash-flow proxy, provider adapters, multi-provider comparison and BYOK/session/quota controls.

Proposed first release is long-only, manually maintained positions, equities and ETFs, CAD/USD account/reporting currencies. Allow other security types/currencies only after data and calculation validation. No order execution, automatic brokerage access, tax filing, leverage, derivatives, personalized buy/sell directives or unattended paid AI requests. Account labels (personal, corporate, TFSA, RRSP, non-registered, other) are organizational, not tax advice or claims about eligibility. No additional paid service is authorized.

## 2. Navigation and user flows

- Dashboard: selected portfolio, value and cost coverage, holdings allocation, concentration, recent watchlist changes, research due dates, last successful refresh and missing/stale data.
- My Portfolios: create, rename, archive/delete, choose base currency and optional account label; add/edit/remove position; quantity, total cost basis and cost currency, optional note. Manual snapshot editing is not a transaction ledger. Do not fabricate purchase history or realized returns.
- Watchlists: independent named lists, notes, target thresholds, priority and links to existing company research. Allow the same security in multiple lists, prevent duplicates within a list.
- Stock Comparison: select 2–4 securities, resolve identity, gather independent comparable fundamentals, show side-by-side fiscal periods, margins, growth, cash flow, leverage and valuation assumptions with missing cells; each security may have different data quality. Distinguish this from Phase 3 comparing AI providers for one issuer. Do not average incompatible sector valuations.
- Portfolio Risk: weights, largest holding, top three/five, sector/asset allocation, currency exposure, HHI and deterministic stress scenarios with explicit assumptions. Correlations, beta and volatility only after suitable aligned price and FX history is available. Direct ETF exposure stays separate until licensed, dated constituent weights are available.
- Research History: explicitly save validated reports from Phase 2/3, attach to a security or portfolio, compare different report dates, export/delete. Preserve model names, evidence fingerprint, sources, assumptions and limitations; no credentials or raw model payloads.
- Thesis & Alerts: user-authored thesis, catalysts, invalidation conditions, review date, optional monitoring rules. Show in-app review queue and events; no notification emails or background AI by default.

## 3. Financial-data dependency and staged approach

Phase 2's SEC EDGAR adapter has annual US GAAP data, not quotes, FX, Canadian-only listings, ETFs or analyst/technical data. Never use DCF value as market price or assume all tickers are covered by SEC. Define a separate security resolver / quote / FX adapter contract with stable instrument IDs, ticker, exchange, currency, asset type, source, timestamp, price type (manual, delayed, end-of-day, real-time), adjustment status and error reason.

**4A foundation:** permit explicit manual instruments (unverified label) and user-entered price/FX snapshots with date and provenance. SEC-resolved issuers can be linked where supported. Use exchange/currency/asset-class identity instead of ticker alone; do not guess symbol mapping. Manual prices are never represented as a live quote. No unsupported public data scraping.

**4B automated market-data gate:** evaluate lawful API candidates for US/Canadian equities and ETFs, daily historical close, CAD/USD FX, corporate actions, security lookup, sector and ETF holdings. Document provider terms, redistribution/display rights for a public multi-user site, quota, delay, coverage and cost before selecting. A free personal-use API is not automatically licensed for this public product. Prefer no-cost or user-provided credentials where permitted. Paid vendor, new secrets or deployment settings require explicit approval. If no suitable vendor is approved, keep manual mode, disable automated-price-dependent features and document the gap.

Quotes and FX records must retain as-of timestamps and source. Reject invalid/nonpositive inputs, future timestamps, incompatible currencies, unaligned or overly old snapshots according to a documented freshness policy. Distinguish weekends/holidays and latest market close; if no trading-calendar source exists label the age rather than claiming the market is closed. Never silently combine materially mismatched price/FX dates for reported P&L. No zero fill or invented quotes. In partial coverage, show subtotal of known positions and counts; label full portfolio market value and weights unavailable, or explicitly label weights as priced-subset weights.

## 4. Proposed architecture

```mermaid
flowchart TD
  UI[Dashboard / portfolios / watchlists] --> API[Authenticated portfolio API]
  API --> P[User-scoped PostgreSQL and RLS]
  API --> E[Deterministic portfolio engine]
  E --> D[Security / quote / FX adapters]
  D --> M[Manual sourced snapshots]
  D --> V[Approved market-data provider]
  D --> S[SEC annual fundamentals]
  E --> R[Existing research and AI comparison engine]
  R --> H[Explicitly saved report history]
  P --> T[Thesis and alert rules]
  D --> C[Deterministic rule evaluator]
  T --> C
  C --> N[In-app events]
  J[Opt-in scheduled runner - gated] --> C
```

Proposed modules:
- apps/web/app: navigation, portfolio dashboard, holdings, watchlists, security comparison, research history and alert management.
- apps/web/app/api/portfolios, watchlists, research-history, market-data, monitoring: authenticated, bounded API handlers with explicit authorization and safe errors.
- packages/financial-data: quote, FX, security identity and fundamentals adapter contracts; source/freshness validation.
- packages/portfolio-engine: deterministic valuation, exposure, coverage, risk and monitoring rule functions, shared types and unit tests.
- packages/research-engine: multi-security comparison and saved-report compatibility, existing AI engines reused.
- supabase/migrations: additive versioned tables, constraints, owner policies and indexes; replay isolated database first.

### Proposed schema

| Entity | Purpose / principal fields |
| --- | --- |
| portfolios | id, user_id, name, account_label, base_currency, timestamps |
| portfolio_positions | id, user_id, portfolio_id, instrument_id, quantity, total_cost, cost_currency, note, timestamps |
| watchlists | id, user_id, name, timestamps |
| watchlist_items | id, user_id, watchlist_id, instrument_id, note, priority, timestamps |
| instruments | id, owner scope for manual instruments, symbol, exchange, quote_currency, asset_type, sector/industry, external identifier, verification/source metadata |
| price_snapshots | id, user_id for manual data, instrument_id, price, currency, as_of, source_type, source reference, created_at |
| fx_snapshots | id, user_id for manual data, from_currency, to_currency, rate, as_of, source metadata |
| research_reports | id, user_id, optional owned portfolio, instrument_id, report schema version, validated report, created_at, evidence hash |
| investment_theses | id, user_id, instrument_id, optional owned portfolio, thesis text, catalysts, invalidation conditions, next_review_at, status |
| monitoring_rules | id, user_id, instrument_id / owned portfolio, rule type, threshold, unit, enabled, cadence (future), timestamps |
| monitoring_events | id, user_id, rule_id, evidence snapshot, triggered_at, deduplication key, read_at |

Use bounded numeric/decimal database columns and exact decimal or fixed-point arithmetic in the portfolio engine; round presentation rather than intermediate operations. Use positive quantity and nonnegative cost with explicit zero-cost handling; no implicit FX assumptions. Composite owner + parent foreign keys enforce cross-tenant consistency, including child and instrument links; globally shared licensed instrument/reference data must be read-only to clients, manual snapshots stay private. Unique owner/portfolio/instrument, list/instrument, and rule/event dedup keys; cascading deletion only on explicitly owned dependent data, audit retention documented. RLS for all tenant tables, both USING and WITH CHECK, explicit grants, revoked/unconfirmed session enforcement for sensitive routes, no client service role. Validate JSON report size/schema and prevent credentials or untrusted model payloads from being persisted. Limit list size, pagination and input lengths; guard against CSV/spreadsheet formula injection on export. No real user data in fixtures.

## 5. Calculation and reporting rules

Given position i and report currency B:
- market_value_local = quantity × dated quote price
- market_value_B = market_value_local × FX(quote currency → B, snapshot date)
- cost_basis_B = total entered acquisition cost × historical acquisition FX only if supplied/verified, or user-entered base-currency cost. Do not convert acquisition cost at today's FX and label it historical cost. If missing, cost and P&L are unavailable.
- unrealized_gain_B = market_value_B − cost_basis_B; unrealized_return = gain / cost_basis_B only for positive cost.
- portfolio value = sum of consistently converted, priced positions. Flag incomplete coverage, not an assumed full value.
- weight_i = market_value_B / portfolio value for complete positive totals; otherwise show only explicitly labeled priced-subset weights or no weights.
- sector and asset class exposure = sum of weights in known buckets, with Unknown bucket. For direct ETFs, show fund exposure separately from direct stocks; look-through only with reliable dated holdings, avoid double counting.
- concentration HHI = sum(weight_i²), effective holdings = 1/HHI for positive complete portfolio. Show top-N and configurable thresholds as user preferences, not personalized risk grades.
- deterministic stress test: apply explicitly selected percentage shock per holding or sector, compute changed value and weighted loss, no probability, prediction, trades or AI forecast.
- currency exposure refers to quotation/valuation currency, not full underlying economic FX risk. If history is absent, do not claim volatility/correlation/beta.
- snapshot-based unrealized P&L excludes dividends, fees, realized gains and cash flows unless separately modeled. Time-weighted or money-weighted returns, total returns, tax-adjusted returns and realized P&L require a transaction/cashflow ledger and validated corporate actions; defer.
- compare financial metrics using aligned periods where possible, display fiscal dates and reporting currencies. Use explicit currency conversion for monetary comparisons, not for dimensionless ratios. Sector-specific metrics must be identified and unsupported figures left null.

Report should separate facts, user-entered values, deterministic calculations and AI interpretation; show calculation source and version, freshness/coverage, assumptions, caveats and financial research disclaimer. Do not upload actual portfolio holdings to AI by default. Optional portfolio-level model analysis must require explicit user consent, minimize data (aggregate risk metrics by default), show exactly which inputs are sent and reserve normal provider quota. No cross-user data or unapproved broker imports. Existing company research can be launched from watchlist/holding without sending portfolio details.

## 6. Monitoring approach

Initial release: on-demand refresh and local/in-app alerts (price above/below target when a valid price exists, position weight above user threshold, thesis review due, new filing if verified by source). Rules are disabled until enabled by user. Use edge crossing, cooldown or event fingerprints and idempotency; no repeated alerts on unchanged snapshots. Missing/stale price/FX means evaluation unavailable, not triggered. Distinguish first evaluation already beyond threshold from a later crossing. Event carries rule threshold, actual observation, currency, source, timestamp and evaluation status. Support pause, acknowledge, delete and review history.

Automatic monitoring is a separate opt-in milestone. Require approved data rights, shared caching/global fair-access throttle, a durable scheduler and locking, per-user and global rate/budget limits, cancellation, retries for safe data retrieval, failure visibility and deduplication. No unattended AI calls, storing request-only keys, sending email/push, or provisioning a scheduler without explicit approval. Prefer deterministic scheduled checks and explicit user-initiated thesis reassessment via existing BYOK flow. Schedule UTC internally and show user timezone; respect user cadence and disable on account deletion. A manual refresh is not claimed as continuous monitoring.

## 7. Staged implementation backlog

| Milestone | Deliverable | Acceptance |
| --- | --- | --- |
| 4.1 | Database, authorization and portfolio/watchlist CRUD | Isolated migration replay; two-user isolation; persistence after logout/login; safe deletion |
| 4.2 | Dashboard, manual instruments/quotes/FX, exact calculations | Reproduce fixture amounts, handle CAD/USD, missing/stale data and fractional quantities; transparent coverage and as-of dates |
| 4.3 | Security comparison and risk analysis | 2–4 instruments, comparable fundamentals, concentration/sector/currency exposure, stress scenarios, clear unknowns |
| 4.4 | Research history and thesis tracking | Explicit save, versioned evidence, open/delete/export, report-date comparison, no secrets in persistence |
| 4.5 | Manual monitoring and alerts | Threshold/filing/review checks, pause, dedup, missing-data handling, in-app event history |
| 4.6 | Licensed market data and optional automation gate | Document rights/coverage/cost; approve provider and scheduling; validate timestamps, quotes/FX and optional opt-in jobs. Block automated features if gate cannot pass |
| 4.7 | QA, documentation and acceptance | Clean CI build, regression tests, migration isolation, browser and live acceptance, privacy review; update roadmap with actual evidence |

Suggested first implementation: 4.1 and 4.2 together, with manual snapshots. Add advanced data-dependent features only when their prerequisites are satisfied. All milestones remain unchecked until evidence is recorded; no percentage estimate based on unbuilt work.

## 8. QA and acceptance

- Unit: decimal arithmetic, fractional shares, zero/negative/overflow input, cost in USD vs CAD, missing/mismatched FX, zero cost, stale/future quotes, partial coverage, one/no positions, concentration, stress arithmetic and threshold crossing.
- Database integration: clean migration replay, two isolated verified accounts, unauthorized parent IDs, spoofed user IDs, RLS read/write/update/delete, duplicate item constraints, quota concurrency, archive/delete and cascade behavior, revoked/unconfirmed sessions, bounded fields and report redaction.
- Browser: create two portfolios, holdings/watchlists, edit/delete, persist on relogin, CAD/USD toggle (not silent relabeling), missing data warnings, launch Phase 2/3 research, save/reopen/export, monitor and acknowledge event. Accessibility and mobile layout.
- Data: compare dated manual fixture and, once approved, real quotes/FX with independent sources. Test ticker collisions, Canadian vs US exchange, ETF metadata, splits, no data and delayed/outage conditions. Validate freshness and disclosure, not only successful HTTP requests.
- Monitoring: idempotency, simultaneous evaluation, unchanged price, threshold direction, disable/enable, data outage, stale quote, timezone/review date, retry boundaries and optional scheduler budgets.
- Security: no cross-tenant leakage, stored XSS, credential echo in exports or logs, oversized reports, CSV injection, rate limits, no automatic paid provider calls.
- Keep full Phase 1–3 CI regression suite; record test counts, isolated database results and live acceptance separately. No real credentials in CI or GitHub. No public production deployment until Phase 5 release gates.

## 9. Open decisions for approval

1. Market-data vendor, licensing, coverage and cost. Use manual price/FX for first development increment; no paid purchase implied.
2. Whether to introduce full transaction ledger, dividends, cash positions and broker CSV import later. Proposed scope starts with snapshots, no realized P&L or tax reporting.
3. Quote freshness tolerances by instrument and source; monitoring frequency and notification channels after vendor rights confirmed.
4. Portfolio-level AI input sharing (aggregate-only default if implemented), report history retention and account deletion behavior.
5. Automated scheduler and operational budget; manual alerts first. No live brokerage connection or trading.

**Definition of done:** private persistent portfolios and watchlists, reproducible currency-aware values and coverage, stock comparison, portfolio risk metrics, saved research/theses, opt-in monitoring supported by actual verified data, passing automated and real browser tests, and documented remaining market-data limitations. Treat automatic market-data monitoring as gated; do not mark it complete based only on manual test data. Previous phase live-data/provider acceptance remains open and must be resolved before a production release.
