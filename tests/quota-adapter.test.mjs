import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDemoQuotaSnapshot,
  computeWindowPace,
  FIVE_HOUR_MS,
  normalizeQuotaPayloadFromAgyJson,
  parsePercentToFraction,
  SEVEN_DAY_MS
} from '../src/quota-adapter.mjs';

test('parsePercentToFraction handles decimals, percentages, strings, and invalid values', () => {
  assert.equal(parsePercentToFraction(0.44), 0.44);
  assert.equal(parsePercentToFraction(86), 0.86);
  assert.equal(parsePercentToFraction('78%'), 0.78);
  assert.equal(parsePercentToFraction('100%'), 1);
  assert.equal(parsePercentToFraction(null), null);
  assert.equal(parsePercentToFraction(''), null);
  assert.equal(parsePercentToFraction(false), null);
});

test('computeWindowPace maps 3-tier healthLevel (safe=green, warn=orange, danger=red)', () => {
  const now = Date.parse('2026-12-30T00:00:00Z');

  // Safe green: 86% left with 67% time left -> +19% surplus
  const weeklyReset = new Date(now + Math.round(SEVEN_DAY_MS * 0.67)).toISOString();
  const safeSurplus = computeWindowPace(0.86, weeklyReset, SEVEN_DAY_MS, now);
  assert.equal(safeSurplus.healthLevel, 'safe');
  assert.match(safeSurplus.paceLabel, /^宽裕 \+/);

  // Safe green: 44% left with 45% time left -> -1% balanced
  const fiveHourReset = new Date(now + Math.round(FIVE_HOUR_MS * 0.45)).toISOString();
  const safeBalanced = computeWindowPace(0.44, fiveHourReset, FIVE_HOUR_MS, now);
  assert.equal(safeBalanced.healthLevel, 'safe');

  // Slightly unhealthy orange: 30% left with 40% time left (-10% fast)
  const warnReset = new Date(now + Math.round(FIVE_HOUR_MS * 0.4)).toISOString();
  const warnFast = computeWindowPace(0.3, warnReset, FIVE_HOUR_MS, now);
  assert.equal(warnFast.healthLevel, 'warn');
  assert.match(warnFast.paceLabel, /^偏快 -/);

  // Danger red: >20% overburn (40% left with 70% time left -> -30%)
  const overburnReset = new Date(now + Math.round(FIVE_HOUR_MS * 0.7)).toISOString();
  const dangerOverburn = computeWindowPace(0.4, overburnReset, FIVE_HOUR_MS, now);
  assert.equal(dangerOverburn.healthLevel, 'danger');
  assert.match(dangerOverburn.paceLabel, /^超耗 -/);

  // Danger red: <= 15% remaining
  const dangerLow = computeWindowPace(0.12, fiveHourReset, FIVE_HOUR_MS, now);
  assert.equal(dangerLow.healthLevel, 'danger');
});

test('normalizeQuotaPayloadFromAgyJson parses flat window row format', () => {
  const now = Date.parse('2026-12-30T00:00:00Z');
  const raw = {
    plan: 'Google AI Pro',
    email: 'user@example.com',
    quotas: [
      {
        modelGroup: 'Gemini Models',
        window: '5-hour',
        remainingPercent: 48,
        resetAt: new Date(now + 2 * 3600 * 1000).toISOString()
      },
      {
        modelGroup: 'Gemini Models',
        window: 'weekly',
        remainingPercent: 82,
        resetAt: new Date(now + 4 * 86400 * 1000).toISOString()
      }
    ]
  };
  const out = normalizeQuotaPayloadFromAgyJson(raw, now);
  assert.equal(out.planName, 'Google AI Pro');
  assert.equal(out.pools.length, 1);
  assert.equal(out.pools[0].fiveHour.remainingPct, 48);
  assert.equal(out.pools[0].weekly.remainingPct, 82);
});

test('normalizeQuotaPayloadFromAgyJson parses pools array with usedFraction inversion', () => {
  const now = Date.parse('2026-12-30T00:00:00Z');
  const raw = {
    planName: 'Google AI Ultra',
    pools: [
      {
        name: 'Claude and GPT models',
        fiveHour: { usedPercent: 30, resetTime: new Date(now + 3600 * 1000).toISOString() },
        weekly: { remainingFraction: 0.9, resetTime: new Date(now + 5 * 86400 * 1000).toISOString() }
      }
    ]
  };
  const out = normalizeQuotaPayloadFromAgyJson(raw, now);
  assert.equal(out.pools.length, 1);
  assert.equal(out.pools[0].fiveHour.remainingPct, 70);
  assert.equal(out.pools[0].weekly.remainingPct, 90);
});

test('buildDemoQuotaSnapshot returns two valid pools with non-null windows', () => {
  const demo = buildDemoQuotaSnapshot();
  assert.equal(demo.isDemo, true);
  assert.equal(demo.pools.length, 2);
  assert.equal(demo.pools[0].fiveHour.remainingPct, 44);
  assert.equal(demo.pools[0].weekly.remainingPct, 86);
  assert.equal(demo.pools[0].weekly.healthLevel, 'safe');
});
