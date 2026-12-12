// StokPilot agent core — pure logic, no DOM, no network, no keys.
// Used by index.html (browser) and test/agent.test.mjs (node --test).
// All money here is PAPER money (simulated USDC). Nothing here sends a
// transaction, holds a private key, or touches mainnet.

export const SUPPORTED = ["NVDAc", "AAPLc", "MSFTc", "TSLAc", "AMZNc", "GOOGLc", "METAc", "AMDc", "NFLXc"];

// Ticker aliases users type in plain language -> canonical token symbol.
export const TICKER_ALIASES = {
  NVDA: "NVDAc", NVIDIA: "NVDAc",
  AAPL: "AAPLc", APPLE: "AAPLc",
  MSFT: "MSFTc", MICROSOFT: "MSFTc",
  TSLA: "TSLAc", TESLA: "TSLAc",
  AMZN: "AMZNc", AMAZON: "AMZNc",
  GOOGL: "GOOGLc", GOOG: "GOOGLc", ALPHABET: "GOOGLc", GOOGLE: "GOOGLc",
  META: "METAc", FACEBOOK: "METAc",
  AMD: "AMDc",
  NFLX: "NFLXc", NETFLIX: "NFLXc",
};

export const DEFAULTS = {
  amountUsdc: 50,
  frequency: "payday", // payday | weekly | monthly
  pauseOnDailyDropPct: 10, // pause buying a token that fell this much today
  navStaleMinutes: 60, // refuse to trade on NAV older than this
  maxTotalUsdc: 500, // hard lifetime budget cap for the plan
};

/**
 * Parse a plain-language intent into a structured plan draft.
 * Examples:
 *  "$50 every payday into NVDA 60% and MSFT 40%, pause if any drops 10% in a day"
 *  "buy $25 weekly AAPL, never pay above $400 for AAPL"
 * Returns { intent, errors[] } — never throws on user text.
 */
export function parseIntent(text) {
  const errors = [];
  const raw = String(text || "");
  const upper = raw.toUpperCase();

  // Amount: first $NNN (or "NNN dollars" / "NNN USDC").
  let amountUsdc = null;
  let m = raw.match(/\$\s?([\d,]+(?:\.\d{1,2})?)/) ||
          upper.match(/([\d,]+(?:\.\d{1,2})?)\s*(?:DOLLARS|USD|USDC)\b/);
  if (m) amountUsdc = parseFloat(m[1].replace(/,/g, ""));
  if (amountUsdc === null) {
    errors.push("No amount found — say how much per buy, e.g. “$50”.");
    amountUsdc = DEFAULTS.amountUsdc;
  }
  if (!(amountUsdc > 0)) errors.push("Amount must be greater than $0.");
  if (amountUsdc > 10000) errors.push("Amount above $10,000 is not supported in this demo.");

  // Frequency.
  let frequency = "payday";
  if (/\bWEEKLY\b|\bEVERY WEEK\b/.test(upper)) frequency = "weekly";
  else if (/\bMONTHLY\b|\bEVERY MONTH\b|\bONCE A MONTH\b/.test(upper)) frequency = "monthly";
  else if (/\bPAYDAY\b|\bPAYCHECK\b|\bEVERY PAYDAY\b|\bWHEN (I GET )?PAID\b/.test(upper)) frequency = "payday";

  // Allocations: "NVDA 60%" pairs; bare tickers split equally.
  const allocations = [];
  const pctRe = /\b([A-Z]{3,8})\s+(\d{1,3})\s*%/g;
  let pm;
  const seenPct = new Set();
  while ((pm = pctRe.exec(upper)) !== null) {
    const sym = TICKER_ALIASES[pm[1]];
    if (sym && !seenPct.has(sym)) { seenPct.add(sym); allocations.push({ symbol: sym, pct: parseInt(pm[2], 10) }); }
  }
  if (allocations.length === 0) {
    const found = [];
    for (const [alias, sym] of Object.entries(TICKER_ALIASES)) {
      if (new RegExp(`\\b${alias}\\b`).test(upper) && !found.includes(sym)) found.push(sym);
    }
    if (found.length === 0) {
      errors.push("No supported stock found — try NVDA, AAPL, MSFT, TSLA, AMZN, GOOGL, META, AMD or NFLX.");
    } else {
      const each = Math.floor(100 / found.length);
      found.forEach((sym, i) => allocations.push({
        symbol: sym,
        pct: i === found.length - 1 ? 100 - each * (found.length - 1) : each,
      }));
    }
  } else {
    const total = allocations.reduce((s, a) => s + a.pct, 0);
    if (total !== 100) errors.push(`Allocations add up to ${total}%, not 100% — fix the percentages.`);
  }

  // Per-token price caps: "never pay above $400 for AAPL" / "cap NVDA at $150".
  const caps = {};
  const capRe = /(?:NEVER PAY ABOVE|CAP|MAX(?:IMUM)? (?:PRICE )?)(?:\s+FOR)?\s*\$?\s?([\d,]+(?:\.\d+)?)\s*(?:FOR\s+)?([A-Z]{3,8})|([A-Z]{3,8})\s+(?:AT|BELOW|UNDER)\s*\$?\s?([\d,]+(?:\.\d+)?)/g;
  // Simpler second pass for the two common phrasings:
  const cap1 = upper.match(/NEVER PAY ABOVE\s*\$?\s?([\d,]+(?:\.\d+)?)\s*(?:FOR\s+)?([A-Z]{3,8})/);
  if (cap1) {
    const sym = TICKER_ALIASES[cap1[2]];
    if (sym) caps[sym] = parseFloat(cap1[1].replace(/,/g, ""));
  }
  const cap2 = upper.match(/CAP\s+([A-Z]{3,8})\s+AT\s*\$?\s?([\d,]+(?:\.\d+)?)/);
  if (cap2) {
    const sym = TICKER_ALIASES[cap2[1]];
    if (sym) caps[sym] = parseFloat(cap2[2].replace(/,/g, ""));
  }
  void capRe;

  // Pause rule: "pause if ... drops 10%" / "stop if NVDA falls 8%".
  let pauseOnDailyDropPct = DEFAULTS.pauseOnDailyDropPct;
  const drop = upper.match(/(?:PAUSE|STOP|SKIP)(?:[^.]{0,40}?)(?:DROP(?:S|PED)?|FALL(?:S)?|DOWN)\s*(\d{1,2})\s*%/);
  if (drop) pauseOnDailyDropPct = parseInt(drop[1], 10);

  return {
    intent: {
      amountUsdc, frequency, allocations, caps, pauseOnDailyDropPct,
      navStaleMinutes: DEFAULTS.navStaleMinutes,
      maxTotalUsdc: DEFAULTS.maxTotalUsdc,
      rawText: raw.trim(),
    },
    errors,
  };
}

/** Validate a compiled plan; returns error strings (empty = valid). */
export function validatePlan(plan) {
  const errors = [];
  if (!(plan.amountUsdc > 0)) errors.push("amountUsdc must be > 0");
  if (!["payday", "weekly", "monthly"].includes(plan.frequency)) errors.push("unknown frequency");
  if (!plan.allocations?.length) errors.push("plan has no allocations");
  const total = (plan.allocations || []).reduce((s, a) => s + a.pct, 0);
  if (plan.allocations?.length && total !== 100) errors.push(`allocations sum to ${total}%, must be 100%`);
  for (const a of plan.allocations || []) {
    if (!SUPPORTED.includes(a.symbol)) errors.push(`unsupported token ${a.symbol}`);
    if (!(a.pct > 0 && a.pct <= 100)) errors.push(`bad pct for ${a.symbol}`);
  }
  if (!(plan.pauseOnDailyDropPct > 0 && plan.pauseOnDailyDropPct <= 50)) errors.push("pauseOnDailyDropPct out of range (1–50)");
  if (!(plan.navStaleMinutes > 0)) errors.push("navStaleMinutes must be > 0");
  return errors;
}

/**
 * One agent cycle: decide per allocation whether to paper-buy now.
 * quote: { price, prevClose, navPrice, navUpdatedAtMs }
 * nowMs: evaluation time. state: { spentUsdc } (lifetime spend vs cap).
 * Returns { decisions[], blocked } — decisions carry a human reason string.
 */
export function evaluateCycle(plan, quotes, nowMs, state = { spentUsdc: 0 }) {
  const decisions = [];
  for (const alloc of plan.allocations) {
    const q = quotes[alloc.symbol];
    const buyUsdc = +(plan.amountUsdc * alloc.pct / 100).toFixed(2);
    const base = { symbol: alloc.symbol, buyUsdc, action: "SKIP", reason: "" };

    if (!q || typeof q.price !== "number" || !(q.price > 0)) {
      decisions.push({ ...base, reason: "No usable price for this token right now — skipped, nothing bought." });
      continue;
    }
    // Guardrail 1: NAV staleness — never trade on a stale reference value.
    if (q.navPrice == null || q.navUpdatedAtMs == null) {
      decisions.push({ ...base, reason: "No Chainlink NAV reference available — skipped (agent refuses to trade blind)." });
      continue;
    }
    const navAgeMin = (nowMs - q.navUpdatedAtMs) / 60000;
    if (navAgeMin > plan.navStaleMinutes) {
      decisions.push({ ...base, reason: `NAV reference is ${Math.round(navAgeMin)} min old (limit ${plan.navStaleMinutes} min) — skipped as stale.` });
      continue;
    }
    // Guardrail 2: daily-drop pause (checked before the NAV gap, because a
    // real market drop also moves price away from a lagging NAV reference).
    const dayChangePct = ((q.price - q.prevClose) / q.prevClose) * 100;
    if (dayChangePct <= -plan.pauseOnDailyDropPct) {
      decisions.push({ ...base, reason: `${alloc.symbol} is down ${Math.abs(dayChangePct).toFixed(1)}% today (pause at -${plan.pauseOnDailyDropPct}%) — paused, will retry next cycle.` });
      continue;
    }
    // Guardrail 3: NAV vs market price sanity — a big gap means something is off.
    const navGapPct = Math.abs(q.price - q.navPrice) / q.navPrice * 100;
    if (navGapPct > 5) {
      decisions.push({ ...base, reason: `Market price $${q.price} is ${navGapPct.toFixed(1)}% away from NAV $${q.navPrice} — possible depeg, skipped.` });
      continue;
    }
    // Guardrail 4: per-token price cap.
    const cap = plan.caps?.[alloc.symbol];
    if (cap != null && q.price > cap) {
      decisions.push({ ...base, reason: `Price $${q.price} is above your cap of $${cap} — skipped, no buy.` });
      continue;
    }
    // Guardrail 5: lifetime budget cap.
    if (state.spentUsdc + buyUsdc > plan.maxTotalUsdc) {
      decisions.push({ ...base, reason: `This buy would pass your $${plan.maxTotalUsdc} lifetime cap ($${state.spentUsdc} spent) — blocked.` });
      continue;
    }
    const shares = +(buyUsdc / q.price).toFixed(6);
    decisions.push({
      ...base, action: "BUY", shares, price: q.price,
      reason: `Bought ${shares} ${alloc.symbol} @ $${q.price} for $${buyUsdc} (day ${dayChangePct >= 0 ? "+" : ""}${dayChangePct.toFixed(1)}%, NAV fresh ${Math.round(navAgeMin)} min ago).`,
    });
  }
  return { decisions, blocked: decisions.filter((d) => d.action === "SKIP").length };
}

/** Apply BUY decisions to a paper portfolio. Returns the new portfolio. */
export function applyDecisions(portfolio, decisions) {
  const next = JSON.parse(JSON.stringify(portfolio));
  for (const d of decisions) {
    if (d.action !== "BUY") continue;
    const h = next.holdings[d.symbol] || { shares: 0, spentUsdc: 0 };
    h.shares = +(h.shares + d.shares).toFixed(6);
    h.spentUsdc = +(h.spentUsdc + d.buyUsdc).toFixed(2);
    next.holdings[d.symbol] = h;
    next.spentUsdc = +(next.spentUsdc + d.buyUsdc).toFixed(2);
    next.trades += 1;
  }
  return next;
}

export function emptyPortfolio() {
  return { holdings: {}, spentUsdc: 0, trades: 0 };
}

/** Deterministic demo price walk (seeded) — demo only, not a market model. */
export function demoQuote(symbol, navPrice, step, shockPct = 0) {
  const seed = [...symbol].reduce((s, c) => s + c.charCodeAt(0), 0);
  const drift = Math.sin(seed + step) * 0.004; // ±0.4% gentle walk
  const shock = shockPct / 100;
  const price = +(navPrice * (1 + drift + shock)).toFixed(2);
  return { price, prevClose: navPrice, navPrice, navUpdatedAtMs: Date.now() - 4 * 60000 };
}
