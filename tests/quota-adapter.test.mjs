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

test('computeWindowPace classifies generous, balanced, tight, and critical windows', () => {
  const now = Date.parse('2026-12-30T00:00:00Z');

  // 86% left with 67% time remaining -> +19% generous
  const weeklyReset = new Date(now + Math.round(SEVEN_DAY_MS * 0.67)).toISOString();
  const generous = computeWindowPace(0.86, weeklyReset, SEVEN_DAY_MS, now);
  assert.equal(generous.remainingPct, 86);
  assert.equal(generous.paceStatus, 'generous');
  assert.match(generous.paceLabel, /^宽裕 \+/);

  // 44% left with 45% time remaining -> -1% balanced
  const fiveHourReset = new Date(now + Math.round(FIVE_HOUR_MS * 0.45)).toISOString();
  const balanced = computeWindowPace(0.44, fiveHourReset, FIVE_HOUR_MS, now);
  assert.equal(balanced.paceStatus, 'balanced');

  // 25% left with 60% time remaining -> -35% tight
  const tightReset = new Date(now + Math.round(FIVE_HOUR_MS * 0.6)).toISOString();
  const tight = computeWindowPace(0.25, tightReset, FIVE_HOUR_MS, now);
  assert.equal(tight.paceStatus, 'tight');

  // <= 10% left -> critical
  const critical = computeWindowPace(0.08, tightReset, FIVE_HOUR_MS, now);
  assert.equal(critical.paceStatus, 'critical');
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
});
