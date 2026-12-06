# Phase 2 — private market context and extended valuation

## Vendor evaluation and licensing gate (December 6, 2026)

SEC EDGAR public filings may be reused and are the independent fundamentals source (https://www.sec.gov/about/webmaster-frequently-asked-questions). SEC does not provide current stock quotes. Alpha Vantage documents historical quotes, Canadian TSX symbols, fundamentals and technical indicators (https://www.alphavantage.co/documentation/), but its standard terms restrict personal/non-commercial use unless separately agreed (https://www.alphavantage.co/terms_of_service/). Twelve Data offers historical and end-of-day data, but free/personal plans do not grant public redistribution rights (https://twelvedata.com/terms and https://support.twelvedata.com/en/articles/12682324-end-of-day-eod-pricing-market-data). Candidate coverage does not imply permission for the intended public multi-user service.

Decision: use a private, browser-only, user-authorized import, without storing or transmitting licensed source data to the server or AI. No automated vendor adapter is activated until written licensing/entitlements, coverage and cost are approved. A manual import is not a live price service, and the user's attestation does not independently establish rights.

## Workflow

Generate a Phase 2 or Phase 3 research report. Enter a dated USD quote, source label, and share-basis confirmation in Market context & extended valuation; confirm permitted use and calculate. Or download the JSON template and import advanced context. No additional API key or service is required. All supplemental calculations run in the browser, do not modify the authoritative SEC packet or shared AI prompt, and are included in JSON export only when the user explicitly exports. Removing context removes it from the current report. Do not put API keys, confidential documents or personal data into source labels or business notes.

Illustrative example (synthetic values; replace symbol, exchange, currency, dates and values with actual authorized observations matching the generated report):

```json
{
  "symbol":"TEST",
  "exchange":"Nasdaq",
  "currency":"USD",
  "rightsConfirmed":false,
  "quote":{"price":15,"type":"end_of_day","asOf":"2026-12-04","sameShareBasis":true,"source":{"label":"Authorized quote source"}},
  "history":null,
  "peers":[
    {"symbol":"PEER1","exchange":"NYSE","currency":"USD","periodEnd":"2026-09-30","asOf":"2026-12-04","pe":12,"pb":3,"comparable":true,"source":{"label":"Authorized peer data"}},
    {"symbol":"PEER2","exchange":"NYSE","currency":"USD","periodEnd":"2026-09-30","asOf":"2026-12-04","pe":16,"pb":5,"comparable":true,"source":{"label":"Authorized peer data"}}
  ],
  "analyst":{"meanTarget":18,"count":5,"horizonMonths":12,"currency":"USD","asOf":"2026-12-03","source":{"label":"Authorized consensus snapshot"}},
  "business":{"description":"User-sourced company description.","asOf":"2026-12-03","source":{"label":"Company annual report, Item 1"}},
  "fcff":{"periodEnd":"2026-09-30","bridgeDate":"2026-09-30","taxRate":0.25,"depreciation":30,"deltaOperatingWorkingCapital":10,"interestBearingDebt":100,"excessCash":30,"otherEquityBridge":0,"normalized":true,"asOf":"2026-12-04","source":{"label":"Reconciled annual filing inputs"}}
}
```

All supplements optional. Source labels are plain text. History object format: `{"adjustment":"split_adjusted","completeSessions":true,"source":{"label":"Authorized historical source"},"rows":[{"date":"YYYY-MM-DD","close":100}, ...]}`. Provide 2–260 consecutive trading-session closes, with consistent split adjustment and no dividend adjustment; the app rejects duplicate dates, future dates and gaps over ten calendar days. It cannot independently verify market holidays, split adjustment or completeness. Technical indicators are 20/50/200-session SMA, 14-session Wilder RSI, 20-session price return and closing range; insufficient sessions yield null. Not total return, intraday support/resistance, OBV or volume analysis.

Price ratios use the original annual USD diluted EPS or manual economic share count and annual book value/revenue. Require quote age <=7 calendar days relative to report retrieval, quote after fiscal period, unamended annual period age <=450 days and explicit same-share-basis attestation. P/E and P/B peer comparisons use at least two positive, user-confirmed comparable annual multiples, fiscal ends within 90 days, source dates within 3 days of quote, and recent snapshots. Negative denominators or mismatched data yield null. No automatic peer discovery. ROE uses average annual equity where available; P/B/ROE for financial-sector classifications is a starting point, not a sector-complete valuation. Analyst snapshot is a dated, user-imported 12-month mean and count; no independent estimate or verification. Difference vs price shown only if dates align and snapshot is sufficiently fresh.

FCFF = annual EBIT × (1−normalized tax) + D&A − capex − increase in operating working capital. User must reconcile annual D&A, working capital, interest-bearing debt, excess cash and other equity bridge adjustments to the same period, with explicit zeros where supported. SEC EBIT and capex remain sourced; no missing values silently become zero. The existing scenario discount rates are interpreted as WACC for this supplemental model. Enterprise value = discounted forecast FCFF + terminal PV; equity = EV + excess cash − debt + other adjustments. Share count is still manual; negative equity does not produce per-share value. A 3×3 sensitivity varies base WACC ±1 percentage point and terminal growth ±0.5 percentage points; invalid combinations are unavailable. Suppress FCFF for stale/amended/ambiguous annual data, nonpositive normalized FCFF or financial/unknown industry classifications. This is an illustrative normalized-input FCFF, not a company forecast or independently estimated WACC; multiple share classes, pension obligations, minority interests, leases and investments require correct bridge inputs. Existing simpler cash-flow proxy remains separate.

Recent SEC filing links include official 10-K, 10-Q and 8-K metadata. No claim about contents, segments, recent news, insider or institutional flow is inferred from metadata. Business notes and analyst data are explicitly unverified. No Canadian-only fundamentals, ETFs, IFRS normalization, live quotes, automatic consensus, or licensed historical feed has been certified.

## Acceptance

Run `npm ci && npm run build`. Automated tests use synthetic market fixtures and verify provenance, freshness, matching identity, ratios, missing data, relative valuation, technical indicators, FCFF, sensitivity and that private market input is excluded from the AI prompt. For real SEC acceptance, use your actual operator contact in ignored .env.local and run:

```bash
EQUITYLENS_LIVE_QA=yes node scripts/live-research-qa.mjs AAPL
```

Compare printed annual metrics against the linked actual SEC filing. For live provider acceptance, set EQUITYLENS_QA_PROVIDER, EQUITYLENS_QA_MODEL, EQUITYLENS_QA_KEY locally and EQUITYLENS_QA_ALLOW_CHARGE=yes along with the live QA opt-in. Run once for each desired provider. Keep keys local; do not commit or paste them into chat. Script performs a single potentially billable generation when explicitly authorized, no retries, prints statuses and no raw model output. Separate real browser test of saved/request-only key, report, export and market import remains necessary. Do not count a mocked response as a live test.

## QA evidence and remaining gates

The implementation commit aee24f38 passed full GitHub Actions run 47716570671, including isolated database regression. Commit 7df1781c passed the build job of [run 47716794798](https://github.com/mithunnagaraj/Equity-Lens/actions/runs/47716794798): 79 tests passed, zero failures or skips, clean TypeScript checks and Next.js build, zero production dependency vulnerabilities reported. The isolated database rerun was still in progress when recorded.

Independent reference reconciliation: Apple's [FY2026 Form 10-K](https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/aapl-20260926.htm), [filing index](https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/0000320193-26-000026-index.htm), filed 2026-11-03 for period 2026-09-26. The numeric fixture is transcribed from the statement of operations, balance sheet and cash flow statement (pp. 32, 34, 36): sales USD 478,834 million, operating income 158,063 million, net income 132,175 million, diluted EPS USD 8.98, operating cash flow 145,097 million, capex 9,041 million, calculated cash-flow proxy 136,056 million. The filing-backed test uses a constructed Company Facts-shaped response, not a real API capture, and its CI result is separate. This is not a live endpoint or provider certification.

Remaining gates: real SEC retrieval from the actual application environment, live single-provider output with restricted keys and consent, browser acceptance, and vendor licensing/coverage for automated market data. Phase 2 development scope has expanded; do not mark these gates complete without evidence. No paid services, hosted database changes or deployment were made.

Isolated-db rerun 47716794798 subsequently failed during Docker startup: host port 54324 already in use by the mail service. All three migrations had applied before the failure; acceptance tests did not execute in that run. Added CI-only dynamically allocated ports and unique disposable project IDs; the next full CI result must be verified. No changes to developer local port defaults or hosted Supabase. Available-port selection reduces collisions but cannot guarantee a port remains free after the reservation is released.
