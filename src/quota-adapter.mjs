import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export const FIVE_HOUR_MS = 5 * 60 * 60 * 1000;
export const SEVEN_DAY_MS = 7 * 24 * 60 * 60 * 1000;
const MIN_MANUAL_COOLDOWN_MS = 10_000;
const AGY_USAGE_TIMEOUT_MS = 35_000;

function toFiniteNumber(v) {
  if (v === null || v === undefined || v === '' || typeof v === 'boolean') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function parsePercentToFraction(val) {
  if (typeof val === 'string') {
    const m = val.trim().match(/^(\d+(?:\.\d+)?)\s*%?$/);
    if (!m) return null;
    const n = Number(m[1]);
    if (!Number.isFinite(n)) return null;
    return n > 1 || val.includes('%') ? clamp(n / 100, 0, 1) : clamp(n, 0, 1);
  }
  const n = toFiniteNumber(val);
  if (n === null) return null;
  return n > 1 ? clamp(n / 100, 0, 1) : clamp(n, 0, 1);
}

/**
 * ACV-aligned 3-tier quota health & pacing model:
 *   healthLevel:
 *     - 'safe'    (green #18A878 / #16A34A): healthy quota & normal/surplus pace
 *     - 'warn'    (orange #F59E0B): slightly unhealthy (<=35% left or pace diff in [-20, -5])
 *     - 'danger'  (red #EF4444): dangerous (<=15% left or pace diff < -20)
 *     - 'unknown' (gray): awaiting sync
 */
export function computeWindowPace(remainingFraction, resetAtIso, windowMs, nowMs = Date.now()) {
  const frac = parsePercentToFraction(remainingFraction);
  const remainingPct = frac !== null ? Math.round(frac * 100) : null;
  const resetMs = resetAtIso ? Date.parse(resetAtIso) : NaN;
  const hasReset = Number.isFinite(resetMs);

  let msUntilReset = null;
  let timeRemainingPct = null;
  let paceDeltaPct = null;
  let healthLevel = 'unknown';
  let paceStatus = 'unknown';
  let paceKind = 'pending';
  let paceLabelEn = 'Pending';
  let paceLabelZh = '待同步';

  if (remainingPct !== null) {
    if (hasReset && windowMs > 0) {
      msUntilReset = Math.max(0, resetMs - nowMs);
      timeRemainingPct = Math.round(clamp((msUntilReset / windowMs) * 100, 0, 100));
      paceDeltaPct = Math.round(remainingPct - timeRemainingPct);

      const elapsedHours = (windowMs - msUntilReset) / (3600 * 1000);
      const usedPct = 100 - remainingPct;
      const suppressEarlyWeeklyWarn = windowMs >= SEVEN_DAY_MS && (elapsedHours < 6 || usedPct < 15);

      if (remainingPct <= 0) {
        healthLevel = 'danger';
        paceStatus = 'critical';
        paceKind = 'exhausted';
        paceLabelEn = 'Exhausted';
        paceLabelZh = '已耗尽';
      } else if (remainingPct <= 15) {
        healthLevel = 'danger';
        paceStatus = 'critical';
        paceKind = 'danger';
        paceLabelEn = `Critical ${remainingPct}%`;
        paceLabelZh = `危险 ${remainingPct}%`;
      } else if (!suppressEarlyWeeklyWarn && paceDeltaPct < -20) {
        healthLevel = 'danger';
        paceStatus = 'critical';
        paceKind = 'overburn';
        paceLabelEn = `Overburn ${paceDeltaPct}%`;
        paceLabelZh = `超耗 ${paceDeltaPct}%`;
      } else if (remainingPct <= 35 || (!suppressEarlyWeeklyWarn && paceDeltaPct < -4)) {
        healthLevel = 'warn';
        paceStatus = 'tight';
        if (paceDeltaPct < -4) {
          paceKind = 'fast';
          paceLabelEn = `Fast ${paceDeltaPct}%`;
          paceLabelZh = `偏快 ${paceDeltaPct}%`;
        } else {
          paceKind = 'low';
          paceLabelEn = `Low ${remainingPct}%`;
          paceLabelZh = `偏低 ${remainingPct}%`;
        }
      } else if (paceDeltaPct >= 10) {
        healthLevel = 'safe';
        paceStatus = 'generous';
        paceKind = 'surplus';
        paceLabelEn = `Surplus +${paceDeltaPct}%`;
        paceLabelZh = `宽裕 +${paceDeltaPct}%`;
      } else {
        healthLevel = 'safe';
        paceStatus = 'balanced';
        paceKind = 'balanced';
        const signed = paceDeltaPct === 0 ? '' : ` ${paceDeltaPct > 0 ? '+' : ''}${paceDeltaPct}%`;
        paceLabelEn = `Balanced${signed}`;
        paceLabelZh = `均衡${signed}`;
      }
    } else {
      if (remainingPct <= 15) {
        healthLevel = 'danger';
        paceStatus = 'critical';
        paceKind = remainingPct <= 0 ? 'exhausted' : 'danger';
        paceLabelEn = remainingPct <= 0 ? 'Exhausted' : `Critical ${remainingPct}%`;
        paceLabelZh = remainingPct <= 0 ? '已耗尽' : `危险 ${remainingPct}%`;
      } else if (remainingPct <= 35) {
        healthLevel = 'warn';
        paceStatus = 'tight';
        paceKind = 'low';
        paceLabelEn = `Low ${remainingPct}%`;
        paceLabelZh = `偏低 ${remainingPct}%`;
      } else if (remainingPct >= 100) {
        healthLevel = 'safe';
        paceStatus = 'generous';
        paceKind = 'full';
        paceLabelEn = 'Full 100%';
        paceLabelZh = '满额 100%';
      } else {
        healthLevel = 'safe';
        paceStatus = 'generous';
        paceKind = 'safe';
        paceLabelEn = `Safe ${remainingPct}%`;
        paceLabelZh = `安全 ${remainingPct}%`;
      }
    }
  }

  return {
    remainingFraction: frac,
    remainingPct,
    resetAt: hasReset ? new Date(resetMs).toISOString() : null,
    msUntilReset,
    timeRemainingPct,
    paceDeltaPct,
    healthLevel,
    paceStatus,
    paceKind,
    paceLabel: paceLabelEn,
    paceLabelEn,
    paceLabelZh
  };
}

export function resolveAgyExecutable(userdataDir) {
  if (userdataDir) {
    const probePath = path.join(path.dirname(userdataDir), 'tools', 'antigravity-local-probe.json');
    try {
      if (fs.existsSync(probePath)) {
        const probe = JSON.parse(fs.readFileSync(probePath, 'utf8'));
        if (probe?.executablePath && fs.existsSync(probe.executablePath)) {
          return probe.executablePath;
        }
      }
    } catch {
      // ignore
    }
  }
  const winDefault = path.join(os.homedir(), 'AppData', 'Local', 'agy', 'bin', 'agy.exe');
  if (fs.existsSync(winDefault)) return winDefault;
  return 'agy';
}

/**
 * Strip nested-agent/SSH env vars that force `agy` to skip the OS Keyring
 * where `agy login` stores the user's OAuth credentials.
 */
export function buildCleanAgyEnv(agyDataDir = '') {
  const env = { ...process.env };
  const stripPrefixes = ['ANTIGRAVITY_', 'AGY_', 'SSH_'];
  const stripExact = new Set(['GEMINI_HOME']);
  for (const key of Object.keys(env)) {
    if (stripExact.has(key) || stripPrefixes.some((p) => key.startsWith(p))) {
      delete env[key];
    }
  }
  if (agyDataDir && typeof agyDataDir === 'string' && agyDataDir.trim()) {
    env.ANTIGRAVITY_DATA_DIR = agyDataDir.trim();
  }
  return env;
}

function classifyWindowKind(raw) {
  const s = String(raw || '').toLowerCase();
  if (/week|7\s*d|7\s*day|weekly|周/.test(s)) return 'weekly';
  if (/5\s*h|5\s*hour|five|session|burst|5小时/.test(s)) return 'fiveHour';
  return null;
}

function extractRemainingFromEntry(obj) {
  if (!obj || typeof obj !== 'object') return null;
  const direct =
    obj.remainingFraction ??
    obj.remaining_fraction ??
    obj.remainingPct ??
    obj.remaining_pct ??
    obj.remainingPercent ??
    obj.remaining_percent ??
    obj.remaining ??
    obj.left ??
    obj.fraction;
  if (direct !== undefined && direct !== null) {
    return parsePercentToFraction(direct);
  }
  const used =
    obj.usedFraction ??
    obj.used_fraction ??
    obj.usedPct ??
    obj.used_pct ??
    obj.usedPercent ??
    obj.used_percent;
  if (used !== undefined && used !== null) {
    const u = parsePercentToFraction(used);
    return u !== null ? clamp(1 - u, 0, 1) : null;
  }
  return null;
}

function extractResetIsoFromEntry(obj) {
  if (!obj || typeof obj !== 'object') return null;
  const cand =
    obj.resetAt ??
    obj.reset_at ??
    obj.resetTime ??
    obj.reset_time ??
    obj.resetTimeIso ??
    obj.resetsAt ??
    obj.resets_at ??
    obj.nextReset ??
    null;
  if (typeof cand === 'number') {
    return new Date(cand > 1e12 ? cand : cand * 1000).toISOString();
  }
  if (typeof cand === 'string' && cand.trim()) {
    const ms = Date.parse(cand);
    if (Number.isFinite(ms)) return new Date(ms).toISOString();
  }
  return null;
}

function parseModelsFromGroupDescription(desc) {
  if (!desc || typeof desc !== 'string') return [];
  const m = desc.match(/Models within this group:\s*(.+)$/i);
  if (!m) return [];
  return m[1]
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((name) => ({ name, efforts: null, badge: null }));
}

export function normalizeQuotaPayloadFromAgyJson(rawJson, nowMs = Date.now()) {
  if (!rawJson || typeof rawJson !== 'object') return null;

  const root = Array.isArray(rawJson) ? { rows: rawJson } : rawJson;
  const cmdData = root.command?.data || root.data || null;

  const planName =
    root.planName ||
    root.plan_name ||
    root.plan?.name ||
    (typeof root.plan === 'string' ? root.plan : null) ||
    cmdData?.planName ||
    cmdData?.plan ||
    root.tier ||
    root.subscriptionTier ||
    root.userStatus?.planStatus?.planInfo?.planName ||
    'Antigravity';

  const accountEmail =
    root.email ||
    root.accountEmail ||
    root.account?.email ||
    cmdData?.email ||
    root.userStatus?.email ||
    null;

  const credits = root.credits ?? cmdData?.credits ?? root.aiCredits ?? root.modelCredits ?? null;
  const pools = [];

  // Primary official `agy usage --json` format: command.data.groups[].buckets[]
  const officialGroups = Array.isArray(cmdData?.groups)
    ? cmdData.groups
    : Array.isArray(root.groups)
      ? root.groups
      : null;

  if (officialGroups && officialGroups.length > 0 && officialGroups.some((g) => Array.isArray(g?.buckets))) {
    for (const grp of officialGroups) {
      if (!grp || typeof grp !== 'object') continue;
      let fiveHour = null;
      let weekly = null;

      for (const b of Array.isArray(grp.buckets) ? grp.buckets : []) {
        const kind = classifyWindowKind(b.window || b.id || b.name);
        const rem = extractRemainingFromEntry(b);
        const resetIso = extractResetIsoFromEntry(b);
        if (kind === 'fiveHour') {
          fiveHour = computeWindowPace(rem, resetIso, FIVE_HOUR_MS, nowMs);
        } else if (kind === 'weekly') {
          weekly = computeWindowPace(rem, resetIso, SEVEN_DAY_MS, nowMs);
        }
      }

      const models =
        Array.isArray(grp.models) && grp.models.length > 0
          ? grp.models
          : parseModelsFromGroupDescription(grp.description);

      const isAvailable =
        (fiveHour?.remainingPct === null || fiveHour?.remainingPct > 0) &&
        (weekly?.remainingPct === null || weekly?.remainingPct > 0);

      pools.push({
        id: (grp.id || grp.name || `pool-${pools.length}`).toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        name: grp.name || 'Model Pool',
        models,
        notice: null,
        available: grp.available !== false && isAvailable,
        fiveHour: fiveHour || computeWindowPace(null, null, FIVE_HOUR_MS, nowMs),
        weekly: weekly || computeWindowPace(null, null, SEVEN_DAY_MS, nowMs)
      });
    }
  }

  // Fallback Strategy 1: generic rows / limits / quotas / pools
  if (pools.length === 0) {
    const candidateRows =
      root.rows ||
      root.limits ||
      root.quotas ||
      root.quotaLimits ||
      root.items ||
      root.buckets ||
      root.modelGroups ||
      root.pools ||
      null;

    if (Array.isArray(candidateRows) && candidateRows.length > 0) {
      const byGroup = new Map();

      for (const item of candidateRows) {
        if (!item || typeof item !== 'object') continue;

        const w5 = item.fiveHour || item.five_hour || item['5h'] || item.window5h || item.shortTerm || null;
        const w7 = item.weekly || item.sevenDay || item.seven_day || item['7d'] || item.window7d || null;
        if (w5 || w7) {
          pools.push({
            id: item.id || item.groupId || item.name || `pool-${pools.length}`,
            name: item.name || item.label || item.modelGroup || item.group || 'Model Pool',
            models: Array.isArray(item.models) ? item.models : [],
            notice: item.notice || null,
            available: item.available !== false && item.isExhausted !== true,
            fiveHour: computeWindowPace(
              extractRemainingFromEntry(w5),
              extractResetIsoFromEntry(w5),
              FIVE_HOUR_MS,
              nowMs
            ),
            weekly: computeWindowPace(
              extractRemainingFromEntry(w7),
              extractResetIsoFromEntry(w7),
              SEVEN_DAY_MS,
              nowMs
            )
          });
          continue;
        }

        const groupName =
          item.modelGroup ||
          item.model_group ||
          item.group ||
          item.pool ||
          item.category ||
          item.name ||
          item.label ||
          'Default Pool';

        const winKind = classifyWindowKind(
          item.window || item.limit || item.limitType || item.period || item.bucket || item.type || item.name
        );

        if (!byGroup.has(groupName)) {
          byGroup.set(groupName, {
            id: groupName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
            name: groupName,
            models: Array.isArray(item.models) ? item.models : [],
            notice: item.notice || null,
            available: true,
            fiveHour: null,
            weekly: null
          });
        }
        const g = byGroup.get(groupName);
        if (item.available === false || item.isExhausted === true) g.available = false;
        if (Array.isArray(item.models) && item.models.length > g.models.length) g.models = item.models;

        const rem = extractRemainingFromEntry(item);
        const resetIso = extractResetIsoFromEntry(item);
        if (winKind === 'fiveHour') {
          g.fiveHour = computeWindowPace(rem, resetIso, FIVE_HOUR_MS, nowMs);
        } else if (winKind === 'weekly') {
          g.weekly = computeWindowPace(rem, resetIso, SEVEN_DAY_MS, nowMs);
        } else if (!g.fiveHour) {
          g.fiveHour = computeWindowPace(rem, resetIso, FIVE_HOUR_MS, nowMs);
        }
      }

      if (pools.length === 0 && byGroup.size > 0) {
        for (const g of byGroup.values()) {
          pools.push({
            ...g,
            fiveHour: g.fiveHour || computeWindowPace(null, null, FIVE_HOUR_MS, nowMs),
            weekly: g.weekly || computeWindowPace(null, null, SEVEN_DAY_MS, nowMs)
          });
        }
      }
    }
  }

  // Fallback Strategy 2: TSV `response` string if command.data is missing
  if (pools.length === 0 && typeof root.response === 'string' && root.response.includes('\t')) {
    const byGroup = new Map();
    for (const line of root.response.split(/\r?\n/)) {
      const parts = line.split('\t');
      if (parts.length < 3) continue;
      const [groupName, label, pctStr, resetStr = ''] = parts;
      if (!byGroup.has(groupName)) {
        byGroup.set(groupName, {
          id: groupName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          name: groupName,
          models: [],
          notice: null,
          available: true,
          fiveHour: null,
          weekly: null
        });
      }
      const g = byGroup.get(groupName);
      const kind = classifyWindowKind(label);
      const resetIso = resetStr.trim() || null;
      if (kind === 'fiveHour') g.fiveHour = computeWindowPace(pctStr, resetIso, FIVE_HOUR_MS, nowMs);
      else if (kind === 'weekly') g.weekly = computeWindowPace(pctStr, resetIso, SEVEN_DAY_MS, nowMs);
    }
    for (const g of byGroup.values()) {
      pools.push({
        ...g,
        fiveHour: g.fiveHour || computeWindowPace(null, null, FIVE_HOUR_MS, nowMs),
        weekly: g.weekly || computeWindowPace(null, null, SEVEN_DAY_MS, nowMs)
      });
    }
  }

  return {
    planName,
    accountEmail,
    credits,
    pools
  };
}

export function buildDemoQuotaSnapshot(nowMs = Date.now()) {
  const fiveHourReset = new Date(nowMs + (2 * 60 + 14) * 60 * 1000).toISOString();
  const weeklyReset = new Date(nowMs + (4 * 24 + 17) * 60 * 60 * 1000).toISOString();

  return {
    source: 'demo_preview',
    isDemo: true,
    status: 'demo',
    statusMessage: 'Demo preview data. Run `agy login` in your terminal and exit demo mode to read live 5-hour & weekly quotas.',
    statusMessageZh: '当前为演示预览数据。在终端运行 `agy login` 后关闭预览即可读取真实 5 小时与一周剩余额度。',
    updatedAt: new Date(nowMs).toISOString(),
    planName: 'Google AI Pro',
    accountEmail: 'demo@example.com',
    pools: [
      {
        id: 'gemini',
        name: 'Gemini Models',
        available: true,
        notice: 'For most deep reasoning and complex problems',
        models: [
          { name: 'Gemini Neon', efforts: 'High/XHigh/Medium/Low', badge: 'New' },
          { name: 'Gemini Carbon', efforts: 'Medium/High/Low', badge: 'Notice' },
          { name: 'Gemini Helium', efforts: 'High/XHigh/Medium/Low', badge: 'New' },
          { name: 'Gemini Hydrogen', efforts: 'High/XHigh/Medium/Low', badge: 'Notice' },
          { name: 'Orchestrator (Neon)', efforts: null, badge: 'New' },
          { name: 'Orchestrator (Carbon)', efforts: null, badge: 'New' }
        ],
        weekly: computeWindowPace(0.86, weeklyReset, SEVEN_DAY_MS, nowMs),
        fiveHour: computeWindowPace(0.44, fiveHourReset, FIVE_HOUR_MS, nowMs)
      },
      {
        id: 'claude_gpt',
        name: 'Claude and GPT models',
        available: true,
        notice: null,
        models: [
          { name: 'Claude Opus 5.5', efforts: 'Max/High/Medium', badge: null },
          { name: 'Claude Sonnet 5.5', efforts: 'High/Medium', badge: null }
        ],
        weekly: computeWindowPace(1.0, weeklyReset, SEVEN_DAY_MS, nowMs),
        fiveHour: computeWindowPace(1.0, fiveHourReset, FIVE_HOUR_MS, nowMs)
      }
    ]
  };
}

export class QuotaAdapter {
  constructor({ userdataDir, stateDir }) {
    this.userdataDir = userdataDir;
    this.stateDir = stateDir;
    this.cache = null;
    this.lastFetchedAt = 0;
    this.inFlight = null;
  }

  invalidate() {
    this.cache = null;
    this.lastFetchedAt = 0;
  }

  async checkLoginStatus({ agyDataDir = '' } = {}) {
    const agyBin = resolveAgyExecutable(this.userdataDir);
    const env = buildCleanAgyEnv(agyDataDir);
    try {
      const { stdout, stderr } = await execFileAsync(agyBin, ['login', '--status'], {
        timeout: 12_000,
        windowsHide: true,
        env
      });
      return {
        signedIn: true,
        agyBinary: agyBin,
        detail: String(stdout || stderr || '').trim()
      };
    } catch (err) {
      return {
        signedIn: false,
        agyBinary: agyBin,
        detail: String(err?.stdout || err?.stderr || err?.message || '').trim()
      };
    }
  }

  async fetch({ force = false, bypassCooldown = false, agyDataDir = '', minCacheMs = 120_000 } = {}) {
    const now = Date.now();
    // Never serve a stale auth_required/error cache when user explicitly clicks refresh
    const isStaleError = this.cache && this.cache.status !== 'ok';
    const effectiveMinCache =
      bypassCooldown || (force && isStaleError)
        ? 0
        : force
          ? MIN_MANUAL_COOLDOWN_MS
          : Math.max(60_000, minCacheMs);

    if (this.cache && now - this.lastFetchedAt < effectiveMinCache) {
      return this.cache;
    }
    if (this.inFlight) return this.inFlight;

    this.inFlight = this._doFetch({ agyDataDir }).finally(() => {
      this.inFlight = null;
    });
    return this.inFlight;
  }

  async _doFetch({ agyDataDir }) {
    const nowMs = Date.now();
    const agyBin = resolveAgyExecutable(this.userdataDir);
    const env = buildCleanAgyEnv(agyDataDir);

    let result;
    try {
      const { stdout, stderr } = await execFileAsync(agyBin, ['usage', '--json'], {
        timeout: AGY_USAGE_TIMEOUT_MS,
        windowsHide: true,
        env
      });
      const text = String(stdout || '').trim();
      const errText = String(stderr || '').trim();

      if (/please sign in/i.test(text) || /please sign in/i.test(errText)) {
        result = {
          source: 'agy_cli',
          isDemo: false,
          status: 'auth_required',
          statusMessage:
            'Antigravity CLI (`agy`) is not signed in. Run `agy login` once in your terminal, then click Refresh to sync live 5H / 7D quotas.',
          statusMessageZh:
            '当前命令行 `agy` 尚未登录。在终端运行一次 `agy login` 后点击刷新即可同步真实 5H / 7D 额度。',
          agyBinary: agyBin,
          updatedAt: new Date(nowMs).toISOString(),
          planName: null,
          accountEmail: null,
          pools: []
        };
      } else {
        let parsed = null;
        try {
          parsed = JSON.parse(text);
        } catch {
          const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
          for (let i = lines.length - 1; i >= 0; i -= 1) {
            try {
              parsed = JSON.parse(lines[i]);
              break;
            } catch {
              // continue
            }
          }
        }

        const normalized = parsed ? normalizeQuotaPayloadFromAgyJson(parsed, nowMs) : null;
        if (normalized && normalized.pools.length > 0) {
          result = {
            source: 'agy_cli',
            isDemo: false,
            status: 'ok',
            statusMessage: 'Synced live 5H / 7D remaining quotas via official `agy usage --json`.',
            statusMessageZh: '已通过官方 agy usage --json 同步实时 5H / 7D 剩余额度',
            agyBinary: agyBin,
            updatedAt: new Date(nowMs).toISOString(),
            ...normalized,
            rawPreview: parsed
          };
        } else {
          result = {
            source: 'agy_cli',
            isDemo: false,
            status: 'unparsed',
            statusMessage:
              'Received `agy usage --json` output, but no quota pools were parsed (inspect raw JSON in Settings).',
            statusMessageZh: '已收到 `agy usage --json` 响应，但未解析出额度池（可在设置中查看原始 JSON）',
            agyBinary: agyBin,
            updatedAt: new Date(nowMs).toISOString(),
            planName: normalized?.planName || null,
            accountEmail: normalized?.accountEmail || null,
            pools: [],
            rawPreview: parsed ?? text
          };
        }
      }
    } catch (err) {
      const combined = `${err?.stdout || ''} ${err?.stderr || ''} ${err?.message || ''}`;
      if (/please sign in/i.test(combined)) {
        result = {
          source: 'agy_cli',
          isDemo: false,
          status: 'auth_required',
          statusMessage:
            'Antigravity CLI (`agy`) is not signed in. Run `agy login` in your terminal to authenticate, then click Refresh.',
          statusMessageZh:
            '当前命令行 `agy` 尚未登录。在终端运行一次 `agy login` 完成授权，回来点「刷新」即可查看真实的 5 小时和一周剩余额度。',
          agyBinary: agyBin,
          updatedAt: new Date(nowMs).toISOString(),
          planName: null,
          accountEmail: null,
          pools: []
        };
      } else {
        const errDetail = String(err?.message || err).slice(0, 220);
        result = {
          source: 'agy_cli',
          isDemo: false,
          status: 'error',
          statusErrorDetail: errDetail,
          statusMessage: `Failed to run \`agy usage --json\`: ${errDetail}`,
          statusMessageZh: `调用 agy usage --json 失败：${errDetail}`,
          agyBinary: agyBin,
          updatedAt: new Date(nowMs).toISOString(),
          planName: null,
          accountEmail: null,
          pools: []
        };
      }
    }

    this.cache = result;
    this.lastFetchedAt = nowMs;
    return result;
  }
}
