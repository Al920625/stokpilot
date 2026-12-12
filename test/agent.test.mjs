// Tests for agent-core.js — run: node --test test/agent.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {
  parseIntent, validatePlan, evaluateCycle, applyDecisions,
  emptyPortfolio, demoQuote,
} from "../agent-core.js";

const NOW = Date.now();
function freshQuote(price, navPrice = price, ageMin = 4) {
  return { price, prevClose: navPrice, navPrice, navUpdatedAtMs: NOW - ageMin * 60000 };
}

test("parseIntent: payday DCA with percentages and drop-pause", () => {
  const { intent, errors } = parseIntent(
    "$50 every payday into NVDA 60% and MSFT 40%, pause if any drops 10% in a day");
  assert.deepEqual(errors, []);
  assert.equal(intent.amountUsdc, 50);
  assert.equal(intent.frequency, "payday");
  assert.deepEqual(intent.allocations, [
    { symbol: "NVDAc", pct: 60 }, { symbol: "MSFTc", pct: 40 },
  ]);
  assert.equal(intent.pauseOnDailyDropPct, 10);
  assert.deepEqual(validatePlan(intent), []);
});

test("parseIntent: bare tickers split equally; weekly; price cap", () => {
  const { intent, errors } = parseIntent(
    "buy $25 weekly AAPL and TSLA, never pay above $400 for AAPL");
  assert.deepEqual(errors, []);
  assert.equal(intent.frequency, "weekly");
  assert.deepEqual(intent.allocations, [
    { symbol: "AAPLc", pct: 50 }, { symbol: "TSLAc", pct: 50 },
  ]);
  assert.equal(intent.caps.AAPLc, 400);
});

test("parseIntent: missing amount and unknown ticker produce errors", () => {
  const { errors } = parseIntent("buy some DOGE every day");
  assert.ok(errors.length >= 2);
  assert.ok(errors.some((e) => e.includes("amount")));
  assert.ok(errors.some((e) => e.includes("No supported stock")));
});

test("parseIntent: percentages must sum to 100", () => {
  const { errors } = parseIntent("$100 monthly NVDA 60% and MSFT 30%");
  assert.ok(errors.some((e) => e.includes("90%")));
});

test("evaluateCycle: happy path buys, stale NAV blocks", () => {
  const plan = {
    amountUsdc: 50, frequency: "payday",
    allocations: [{ symbol: "NVDAc", pct: 60 }, { symbol: "MSFTc", pct: 40 }],
    caps: {}, pauseOnDailyDropPct: 10, navStaleMinutes: 60, maxTotalUsdc: 500,
  };
  const quotes = { NVDAc: freshQuote(133.55), MSFTc: freshQuote(462.22, 462.22, 120) };
  const { decisions } = evaluateCycle(plan, quotes, NOW, { spentUsdc: 0 });
  assert.equal(decisions[0].action, "BUY");
  assert.equal(decisions[0].buyUsdc, 30);
  assert.equal(decisions[1].action, "SKIP");
  assert.match(decisions[1].reason, /stale/i);
});

test("evaluateCycle: daily-drop pause, price cap, NAV gap, budget cap", () => {
  const plan = {
    amountUsdc: 100, frequency: "weekly",
    allocations: [{ symbol: "NVDAc", pct: 100 }],
    caps: { NVDAc: 140 }, pauseOnDailyDropPct: 10, navStaleMinutes: 60, maxTotalUsdc: 500,
  };
  // -12% day -> pause (checked before cap)
  let r = evaluateCycle(plan, { NVDAc: { price: 117.5, prevClose: 133.55, navPrice: 133.55, navUpdatedAtMs: NOW - 60000 } }, NOW, { spentUsdc: 0 });
  assert.match(r.decisions[0].reason, /paused/i);
  // above cap -> skip
  r = evaluateCycle(plan, { NVDAc: freshQuote(150, 150) }, NOW, { spentUsdc: 0 });
  assert.match(r.decisions[0].reason, /cap/);
  // NAV gap >5% -> skip
  r = evaluateCycle(plan, { NVDAc: { price: 145, prevClose: 133.55, navPrice: 133.55, navUpdatedAtMs: NOW - 60000 } }, NOW, { spentUsdc: 0 });
  assert.match(r.decisions[0].reason, /depeg/);
  // budget cap -> blocked
  r = evaluateCycle(plan, { NVDAc: freshQuote(133.55) }, NOW, { spentUsdc: 450 });
  assert.match(r.decisions[0].reason, /lifetime cap/);
  // missing NAV -> refuses to trade blind
  r = evaluateCycle(plan, { NVDAc: { price: 133.55, prevClose: 133.55, navPrice: null, navUpdatedAtMs: null } }, NOW, { spentUsdc: 0 });
  assert.match(r.decisions[0].reason, /blind/);
});

test("applyDecisions: BUYs accumulate holdings and spend; SKIPs do nothing", () => {
  const p0 = emptyPortfolio();
  const { decisions } = evaluateCycle(
    { amountUsdc: 50, frequency: "payday", allocations: [{ symbol: "NVDAc", pct: 100 }], caps: {}, pauseOnDailyDropPct: 10, navStaleMinutes: 60, maxTotalUsdc: 500 },
    { NVDAc: freshQuote(133.55) }, NOW, { spentUsdc: 0 });
  const p1 = applyDecisions(p0, decisions);
  assert.equal(p1.trades, 1);
  assert.equal(p1.spentUsdc, 50);
  assert.ok(p1.holdings.NVDAc.shares > 0.37 && p1.holdings.NVDAc.shares < 0.38);
});

test("demoQuote: deterministic and shock moves price", () => {
  const q1 = demoQuote("NVDAc", 133.55, 3);
  const q2 = demoQuote("NVDAc", 133.55, 3);
  assert.equal(q1.price, q2.price);
  const shocked = demoQuote("NVDAc", 133.55, 3, -12);
  assert.ok(shocked.price < q1.price * 0.9);
});
