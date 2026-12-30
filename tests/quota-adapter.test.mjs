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
  assert.equal(safeSurplus.paceKind, 'surplus');
  assert.match(safeSurplus.paceLabel, /^Surplus \+/);
  assert.match(safeSurplus.paceLabelZh, /^宽裕 \+/);

  // Safe green: 44% left with 45% time left -> -1% balanced
  const fiveHourReset = new Date(now + Math.round(FIVE_HOUR_MS * 0.45)).toISOString();
  const safeBalanced = computeWindowPace(0.44, fiveHourReset, FIVE_HOUR_MS, now);
  assert.equal(safeBalanced.healthLevel, 'safe');
  assert.equal(safeBalanced.paceKind, 'balanced');
  assert.match(safeBalanced.paceLabel, /^Balanced/);

  // Slightly unhealthy orange: 30% left with 40% time left (-10% fast)
  const warnReset = new Date(now + Math.round(FIVE_HOUR_MS * 0.4)).toISOString();
  const warnFast = computeWindowPace(0.3, warnReset, FIVE_HOUR_MS, now);
  assert.equal(warnFast.healthLevel, 'warn');
  assert.equal(warnFast.paceKind, 'fast');
  assert.match(warnFast.paceLabel, /^Fast -/);
  assert.match(warnFast.paceLabelZh, /^偏快 -/);

  // Danger red: >20% overburn (40% left with 70% time left -> -30%)
  const overburnReset = new Date(now + Math.round(FIVE_HOUR_MS * 0.7)).toISOString();
  const dangerOverburn = computeWindowPace(0.4, overburnReset, FIVE_HOUR_MS, now);
  assert.equal(dangerOverburn.healthLevel, 'danger');
  assert.equal(dangerOverburn.paceKind, 'overburn');
  assert.match(dangerOverburn.paceLabel, /^Overburn -/);
  assert.match(dangerOverburn.paceLabelZh, /^超耗 -/);

  // Danger red: <= 15% remaining
  const dangerLow = computeWindowPace(0.12, fiveHourReset, FIVE_HOUR_MS, now);
  assert.equal(dangerLow.healthLevel, 'danger');
  assert.equal(dangerLow.paceKind, 'danger');
  assert.equal(dangerLow.paceLabel, 'Critical 12%');
  assert.equal(dangerLow.paceLabelZh, '危险 12%');
});

test('normalizeQuotaPayloadFromAgyJson parses official command.data.groups[].buckets[] format', () => {
  const now = Date.parse('2026-12-30T02:47:00Z');
  const official = {
    conversation_id: '',
    status: 'SUCCESS',
    command: {
      name: 'usage',
      data: {
        groups: [
          {
            name: 'Gemini Models',
            description: 'Models within this group: Gemini Neon, Gemini Carbon, Gemini Helium',
            buckets: [
              {
                id: 'gemini-weekly',
                name: 'Weekly Limit Remaining',
                window: 'weekly',
                remaining_fraction: 0.72378,
                reset_time: '2027-01-03T08:08:18Z'
              },
              {
                id: 'gemini-5h',
                name: 'Five Hour Limit Remaining',
                window: '5h',
                remaining_fraction: 0.67525,
                reset_time: '2026-12-30T07:03:40Z'
              }
            ]
          },
          {
            name: 'Claude and GPT models',
            description: 'Models within this group: Claude Opus 5.5, Claude Sonnet 5.5',
            buckets: [
              { id: '3p-weekly', window: 'weekly', remaining_fraction: 1 },
              { id: '3p-5h', window: '5h', remaining_fraction: 1 }
            ]
          }
        ]
      }
    }
  };
  const out = normalizeQuotaPayloadFromAgyJson(official, now);
  assert.equal(out.pools.length, 2);
  assert.equal(out.pools[0].name, 'Gemini Models');
  assert.equal(out.pools[0].weekly.remainingPct, 72);
  assert.equal(out.pools[0].fiveHour.remainingPct, 68);
  assert.equal(out.pools[0].models.length, 3);
  assert.equal(out.pools[0].models[0].name, 'Gemini Neon');
  assert.equal(out.pools[1].fiveHour.remainingPct, 100);
  assert.equal(out.pools[1].weekly.paceLabel, 'Full 100%');
  assert.equal(out.pools[1].weekly.paceLabelZh, '满额 100%');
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

test('buildDemoQuotaSnapshot returns two valid pools with bilingual messages', () => {
  const demo = buildDemoQuotaSnapshot();
  assert.equal(demo.isDemo, true);
  assert.equal(demo.pools.length, 2);
  assert.equal(demo.pools[0].fiveHour.remainingPct, 44);
  assert.equal(demo.pools[0].weekly.remainingPct, 86);
  assert.equal(demo.pools[0].weekly.healthLevel, 'safe');
  assert.match(demo.statusMessage, /Demo preview/i);
  assert.match(demo.statusMessageZh, /演示预览/);
});
