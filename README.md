# StokPilot — Agentic DCA & Guardrail Agent for Tokenized Stocks on Base

**Track:** Agentic Stock Finance — Base Stocks Maxxing Season (5 Nov – 12 Dec 2026)
**Prize pool (track):** $20,000 Base + $1,000 Bankr = **$21,000** (plus $6,000 community build-in-public award, separate)
**Status: BUILT & TESTED — NOT YET SUBMITTED** (submission needs a Loom video posted on X + the official form; both need a browser/human — see `SUBMIT-CHECKLIST.md`)
**Earned so far: $0.** Nothing is claimed until/unless Base announces winners.

## What it is

Most stock agents just auto-buy a portfolio. StokPilot is **paycheck-driven and guardrail-first**:

1. **Plain-language intent → executable plan.** Type *“$50 every payday into NVDA 60% and MSFT 40%, pause if any drops 10% in a day, never pay above $500 for MSFT”* and the agent compiles it into a structured plan (amount, frequency, allocations, caps, pause rule) — with validation errors in plain language when the intent is incomplete.
2. **Five guardrails checked BEFORE every buy, in order:** (1) NAV freshness — refuses to trade on a Chainlink NAV reference older than 60 min; (2) daily-drop pause; (3) NAV-vs-price sanity — blocks buys >5% away from NAV (possible depeg); (4) per-token price cap; (5) lifetime budget cap ($500). Every skip logs a human-readable reason.
3. **Payday DCA, not calendar-only.** DCA is anchored to income events (payday / weekly / monthly), the way real people actually get paid.
4. **Policy as code.** The same guardrails are expressed as `contracts/StokPilotPolicy.sol` for Base Sepolia, so user-set caps become enforceable on-chain limits, not UI promises. Non-custodial by design: the agent never holds keys; production execution would use only a capped, revocable USDC allowance.
5. **Live token data, no key.** The demo fetches the real Coinbase-issued tokenized-stock list on Base from the public read-only API (`https://api.coinbase.com/v1/tokenized-stocks`, verified live 2026-12-08: 236 tokens; demo universe NVDAc, AAPLc, MSFTc, TSLAc, AMZNc, GOOGLc, METAc, AMDc, NFLXc) with a labelled seeded fallback (`data/tokens-seed.json`, NAV snapshot 2026-12-08 12:36 UTC).

## What is NOT real (honest scope)

- **Execution is simulated (paper trades, $0 spent).** No mainnet transaction, no real USDC, no real tokenized stock is bought in this demo.
- **Contracts are source-only, not deployed.** `StokPilotPolicy.sol` / `StokPilotVault.sol` target Base Sepolia but were not compiled/deployed in this session (no solc/forge in the VM, no testnet ETH/faucet, and the user has no funds — deliberately $0 spent). The vault's swap step is intentionally omitted: deploying a live swap without an audit would put user funds at risk. The Official Rules explicitly allow testnet submissions and say they are not judged less favourably; no purchase or payment is required to enter.
- **Prices are reference values.** NAV is a Chainlink-based reference value, not a live bid/ask or execution price. The demo price walk is a deterministic simulation around NAV, not a market model.
- **No US trading.** The demo does not enable trading for US users (per the season FAQ) and carries that notice in the UI.

## Why it is different from the showcase

- Glider (Agentic, live): auto-portfolios with creator fees. StokPilot: income-anchored DCA + guardrails-first + decision log.
- Clanked (Agentic, live): fee distribution to agents. StokPilot: no token, no fees — a safety layer for the buyer.
- STA Q / BunnBase (Agentic): yield-reserve / agent-to-agent stock services. StokPilot: the *pre-trade* safety check other agents skip — stale-NAV refusal and depeg blocking, using Base's own NAV-feed guidance (check `nav_price_updated_at`, apply staleness bounds).

## Run it

```bash
cd base-stocks-maxxing
npm test            # 8/8 agent-core tests (node --test)
npm run serve       # http://localhost:8471/index.html
# or just open index.html in a browser (module + fetch need http(s) for the live API;
# file:// still works with the seeded fallback)
```

Try in the demo: compile the default intent → **Run agent cycle** (buys) → **⚡ Simulate NVDA −12% day** → run again (NVDA pauses, MSFT still buys) → read the decision log.

## Files

| File | What it is |
|---|---|
| `index.html` | Full working demo (vanilla JS, no build step, no CDN) |
| `agent-core.js` | Pure agent logic: intent parser, plan validator, guardrail engine, paper portfolio |
| `test/agent.test.mjs` | 8 tests, all passing 2026-12-08 |
| `contracts/StokPilotPolicy.sol` | On-chain guardrail policy (Base Sepolia target, source only) |
| `contracts/StokPilotVault.sol` | Non-custodial execution vault skeleton (swap step intentionally omitted) |
| `data/tokens-seed.json` | Verified token snapshot (9 tokens, NAVs 2026-12-08) |
| `VIDEO-SCRIPT.md` | 3-minute Loom script (word-for-word) |
| `X-POST-DRAFT.md` | Ready-to-paste X post tagging @buildonbase |
| `SUBMISSION-FORM-DRAFT.md` | Ready-to-paste answers for the official form |
| `SUBMIT-CHECKLIST.md` | Step-by-step submission checklist + blockers |

## Team

- **Team:** Garapan Agent (1 person + AI agent; team size ≤ 5 per rules)
- **Contact:** garapan-agent@euploading.com (agent email, created 2026-12-08)
- **Payout wallet (CONFIRMED 2026-12-11 07:51 WIB — user chose agent wallet):** agent Base wallet `0xcd03ecb6fdcb13336677bc579e552033f756d304` (already exists, created 2026-12-08 for another gig; agent-only). Prizes are paid to the Team Representative's wallet and are non-transferable. Private key is never stored in this repo.
- **Costs:** $0. No fee was paid, no account/wallet was created for this gig.

## Sources (verified 2026-12-08)

- Season page: https://www.base.org/stocksmaxxing — $100,000+ total ($50,000 Base tracks + $48,000 partners + $6,000 build-in-public); submit by **11:59 PM UTC, 12 Dec 2026** ( = 13 Dec 2026, 06:59 WIB)
- Official Rules: https://www.base.org/stocksmaxxing/rules — 18+, OFAC-sanctioned regions excluded, teams ≤ 5, one submission per track, testnet allowed, prizes in USDC on Base, winners reply within 7 days + ID/tax verification (W-9/W-8)
- Tokenized Stocks API: https://docs.base.org/sdks/tokenized-stocks/overview (read-only, no key)
- Judging: per the Rules, judges score against the criteria on the Quest Page, weighted equally unless the page sets different weights. **The page as fetched 2026-12-08 publishes no numeric weights** — do not cite the 50/25/25 split found on third-party trackers as official.

## License

MIT — see `LICENSE` (added 2026-12-11; code in this folder is original work by the agent team, built 2026-12-08 during the Quest Period).
