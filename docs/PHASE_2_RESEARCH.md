# Phase 2 — single-company research alpha

## Run locally

On the equitylens-v0.3 branch, pull the latest source, use Node.js 22, and run npm ci, npm run build, npm run dev from the repository root. Sign in using the existing Phase 1 authentication configuration.

Set a real operator contact email in the git-ignored root .env.local:

```dotenv
EQUITYLENS_SEC_CONTACT=your-operator-email@example.com
```

Replace the example address with your real contact. It is a SEC fair-access identification header, not an API key. It is sent only to SEC. Restart the development server. Existing encrypted vault environment variables are optional.

From the signed-in workspace select Company research, enter a US-listed ticker (e.g. AAPL), review/edit the three illustrative annual cash-flow assumptions, and choose a 3, 5 or 10-year projection. Leave manual economic shares blank unless independently verified for all economic share classes. Choose calculations only (no AI call) or one of the four providers. Discover available models with a saved or request-only key. For request-only mode re-enter the key before generating; for saved mode the vault must already be configured. Consent explicitly to potential provider charges. Each research request uses one existing daily request allowance, including data-only mode; model discovery uses its own allowance.

## Architecture and source

- SEC directory: https://www.sec.gov/files/company_tickers_exchange.json
- SEC submissions: https://data.sec.gov/submissions/CIK{CIK}.json
- SEC XBRL company facts: https://data.sec.gov/api/xbrl/companyfacts/CIK{CIK}.json
- Documentation: https://www.sec.gov/search-filings/edgar-application-programming-interfaces
- Fair access: https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data
- Reuse policy: https://www.sec.gov/about/webmaster-frequently-asked-questions

The initial adapter uses public EDGAR data, no paid financial subscription. It resolves exact ticker/exchange, verifies CIK identity, extracts up to three recent Form 10-K periods with standard US GAAP tags, USD units, exact accession/filed date and period. Conflicting facts become null; quarterly and mismatched records are not substituted. Each fact includes its filing source and tag. Later amendments are flagged; the latest unreconciled annual amendment suppresses valuation. Comparative annual data from later restatements are not silently mixed into earlier filings.

The local server has bounded response sizes, timeouts, short process-local caches, coalescing and a process-local request spacing limit. These do **not** guarantee aggregate SEC fair access across multiple serverless instances. Public release needs a shared cache/queue and globally enforced fair-access throttle. Do not deploy this new branch publicly without review.

## Calculation model

The deterministic engine calculates annual revenue growth, operating/net margins, CFO minus PP&E capex, cash-flow margin, liabilities/assets and diluted EPS. It reports missing facts as unavailable rather than zero. The DCF uses a simplified cash-flow proxy:
- Base cash flow = operating cash flow minus purchases of property, plant and equipment.
- Project cash flow using each user-supplied growth assumption over the chosen horizon.
- Discount projected cash flows and Gordon-growth terminal value with the supplied discount rate.
- Total PV is illustrative, not a complete FCFE or enterprise-value model. No debt or cash adjustment is applied, and net borrowing and other investment flows are omitted.
- Disable valuation for financial/insurance/real-estate SIC, missing industry, missing or nonpositive base, stale or amended latest filing, or ambiguous annual period. Require discount rate to exceed terminal growth by at least one percentage point and ordered scenario assumptions.
- Per-share PV is optional and explicitly based on manual share count; no market price, price target, expected return or recommendation is inferred. Default scenario rates are editable arbitrary illustrations, not company forecasts.

## AI and security

The server authenticates verified user/session and consumes the existing database quota before retrieving SEC data or contacting a provider. One selected model receives the normalized metric IDs and values, not the user's key, identity or raw filing prose. Fixed provider endpoints are inherited from the existing adapter. A bounded output must parse as four qualitative sections with known metric IDs. Unsupported IDs, digit-containing claims, links and malformed responses are rejected. These checks are not semantic fact verification; AI output is explicitly labeled interpretation. If the model fails, preserve the deterministic report and explain the provider may still have charged. Never fall back to another provider. No raw provider response or API key is returned. Report is held in the browser until the user exports the JSON; no report tables or retention policy are introduced in this slice.

## Scope and next acceptance gates

This is the initial Phase 2 implementation, not completion of all agreed research coverage. Missing live/dated market prices, intraday/technical data, Canadian-only tickers, IFRS/20-F, analyst consensus, company/news/segment narrative, comparable-company multiples, normalized full DCF, source licensing for additional vendor data and persistent research history. No invented values fill these gaps. The single-model evidence packet and report format are the foundation for Phase 3; multi-provider orchestration is out of scope.

Unit and mocked route tests cover issuer resolution, financial fact provenance, missing/conflicting data, DCF hand calculation, scenario boundaries, AI validation, provider request mapping, authentication/session/quota checks and fallback. CI must pass before declaring automated verification. Live SEC calls from the developer's Mac and live model reports with restricted credentials still need acceptance testing. Compare the extracted numbers against the cited original filings; test a supported non-financial issuer, unsupported issuer, financial issuer, and malformed ticker. Verify no secrets appear in exports. Record status only, never provider keys. No paid resources or new hosted migrations are required.

## Automated QA evidence — December 6, 2026

Commit 111f60c22b68b0e2b88294a414b71d3924026fd3: the build job of [GitHub Actions run 47704610895](https://github.com/mithunnagaraj/Equity-Lens/actions/runs/47704610895) completed successfully. Clean npm install, TypeScript contract checks, 62 automated tests (62 passed, 0 failed, 0 skipped), Next.js build, and production dependency audit (0 vulnerabilities reported) passed. The isolated-db job was still in progress when this result was recorded. Phase 1's preceding full isolated database workflow run 47703143526 passed. Phase 2 tests use synthetic financial fixtures and mocked provider/API responses; no live SEC or provider request was certified. Manual live data validation and browser acceptance are outstanding. No production deployment or paid service was provisioned.

## Extended Phase 2 implementation

See [private market context and extended valuation](PHASE_2_MARKET_CONTEXT.md) for the new browser-only dated quote/advanced JSON import, annual P/E/P/B/P/S and ROE, peer multiples, technical indicators, analyst snapshot, normalized-input FCFF/bridge and sensitivity. This extends the original alpha; automatic market-data licensing and real provider acceptance remain pending. The previously reported Phase 2 full CI run 47704610895 subsequently completed successfully.
