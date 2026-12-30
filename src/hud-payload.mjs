export const HUD_PAYLOAD_VERSION = '2a-1.0.0';

/**
 * Generates a self-contained, idempotent Shadow DOM script injected into
 * T3 Code's Electron renderer via CDP (zero iframe, zero cross-origin fetch required).
 *
 * Communication:
 *   - Host -> HUD: window.__T3QP_HUD__.update(payload)
 *   - HUD -> Host: window.__t3qpBridge(JSON.stringify({ type, ... }))
 */
export function buildInAppHudScript({ sidecarOrigin = 'http://127.0.0.1:4733' } = {}) {
  const versionLiteral = JSON.stringify(HUD_PAYLOAD_VERSION);
  const originLiteral = JSON.stringify(sidecarOrigin);

  return `(function () {
  'use strict';
  const VERSION = ${versionLiteral};
  const SIDECAR_ORIGIN = ${originLiteral};
  const HOST_ID = 't3qp-inapp-hud-host';
  const POS_KEY = 't3qp-inapp-right-offset-v1';

  // Cleanly replace older injected versions without duplicating DOM
  if (window.__T3QP_HUD__ && window.__T3QP_HUD__.version === VERSION && document.getElementById(HOST_ID)) {
    return 'already-mounted';
  }
  if (window.__T3QP_HUD__ && typeof window.__T3QP_HUD__.destroy === 'function') {
    try { window.__T3QP_HUD__.destroy(); } catch {}
  }

  function esc(str) {
    return String(str ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function fmtShortReset(iso) {
    if (!iso) return '--';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '--';
    const p = (x) => String(x).padStart(2, '0');
    return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function fmtCountdownCompact(ms) {
    if (ms === null || ms === undefined || !Number.isFinite(Number(ms))) return '--';
    const sec = Math.max(0, Math.floor(ms / 1000));
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    if (d > 0) return d + 'd' + h + 'h';
    if (h > 0) return h + 'h' + m + 'm';
    return Math.max(1, m) + 'm';
  }

  function fmtCountdownZh(ms) {
    if (ms === null || ms === undefined || !Number.isFinite(Number(ms))) return '--';
    const sec = Math.max(0, Math.floor(ms / 1000));
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (d > 0) return d + '天 ' + h + '小时';
    if (h > 0) return h + '小时 ' + m + '分';
    if (m > 0) return m + '分 ' + s + '秒';
    return s + '秒';
  }

  function detectHostDark() {
    try {
      const root = document.documentElement;
      const dt = (root.getAttribute('data-theme') || root.getAttribute('data-color-scheme') || '').toLowerCase();
      if (dt.includes('dark')) return true;
      if (dt.includes('light')) return false;
      if (root.classList.contains('dark')) return true;
      if (root.classList.contains('light')) return false;
      const bg = getComputedStyle(document.body || root).backgroundColor || '';
      const m = bg.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/i);
      if (m) {
        const lum = 0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3]);
        return lum < 128;
      }
    } catch {}
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  function sendBridge(msg) {
    const raw = JSON.stringify(msg);
    if (typeof window.__t3qpBridge === 'function') {
      try {
        window.__t3qpBridge(raw);
        return true;
      } catch {}
    }
    // Graceful fallback when running outside CDP binding
    if (msg.type === 'openFull') {
      window.open(SIDECAR_ORIGIN, '_blank', 'noopener');
      return true;
    }
    return false;
  }

  function polar(cx, cy, r, deg) {
    const rad = ((deg - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }

  function arcPath(cx, cy, r, startDeg, endDeg) {
    const s = polar(cx, cy, r, endDeg);
    const e = polar(cx, cy, r, startDeg);
    const large = endDeg - startDeg <= 180 ? '0' : '1';
    return 'M ' + e.x.toFixed(2) + ' ' + e.y.toFixed(2) + ' A ' + r + ' ' + r + ' 0 ' + large + ' 1 ' + s.x.toFixed(2) + ' ' + s.y.toFixed(2);
  }

  const OUTER_R = 54;
  const INNER_R = 42;
  const OUTER_LEN = (2 * Math.PI * OUTER_R * 240) / 360;
  const INNER_LEN = (2 * Math.PI * INNER_R * 240) / 360;
  const OUTER_D = arcPath(72, 66, OUTER_R, -120, 120);
  const INNER_D = arcPath(72, 66, INNER_R, -120, 120);

  function mount() {
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', mount, { once: true });
      return;
    }
    const existing = document.getElementById(HOST_ID);
    if (existing) existing.remove();

    let savedRight = 156;
    try {
      const n = Number(localStorage.getItem(POS_KEY));
      if (Number.isFinite(n) && n >= 12 && n <= 900) savedRight = n;
    } catch {}

    const host = document.createElement('div');
    host.id = HOST_ID;
    host.style.cssText =
      'position:fixed;top:6px;right:' +
      savedRight +
      'px;z-index:2147483000;-webkit-app-region:no-drag;pointer-events:auto;';
    document.body.appendChild(host);

    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = \`
      <style>
        :host {
          all: initial;
          font-family: "Inter", "Segoe UI", system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
          --bg-pill: rgba(16, 20, 28, 0.88);
          --bg-panel: rgba(16, 20, 28, 0.96);
          --bg-card: #151b26;
          --bg-track: rgba(255, 255, 255, 0.09);
          --fg: #f1f5f9;
          --fg-sec: #94a3b8;
          --fg-muted: #64748b;
          --border: rgba(255, 255, 255, 0.11);
          --border-strong: rgba(255, 255, 255, 0.18);
          --emerald: #34d399;
          --emerald-soft: rgba(52, 211, 153, 0.16);
          --sky: #38bdf8;
          --sky-soft: rgba(56, 189, 248, 0.15);
          --amber: #fbbf24;
          --amber-soft: rgba(251, 191, 36, 0.16);
          --rose: #fb7185;
          --rose-soft: rgba(251, 113, 133, 0.16);
          --shadow: 0 18px 48px rgba(0, 0, 0, 0.52);
          --shadow-pill: 0 4px 14px rgba(0, 0, 0, 0.28);
          color: var(--fg);
        }
        :host([data-theme="light"]) {
          --bg-pill: rgba(255, 255, 255, 0.92);
          --bg-panel: rgba(255, 255, 255, 0.97);
          --bg-card: #f4f7fa;
          --bg-track: rgba(15, 23, 42, 0.08);
          --fg: #0f172a;
          --fg-sec: #475569;
          --fg-muted: #64748b;
          --border: rgba(15, 23, 42, 0.1);
          --border-strong: rgba(15, 23, 42, 0.18);
          --emerald: #059669;
          --emerald-soft: rgba(5, 150, 105, 0.12);
          --sky: #0284c7;
          --sky-soft: rgba(2, 132, 199, 0.12);
          --amber: #d97706;
          --amber-soft: rgba(217, 119, 6, 0.12);
          --rose: #e11d48;
          --rose-soft: rgba(225, 29, 72, 0.12);
          --shadow: 0 16px 42px rgba(15, 23, 42, 0.18);
          --shadow-pill: 0 3px 12px rgba(15, 23, 42, 0.08);
        }
        * { box-sizing: border-box; }
        .wrap {
          display: inline-flex;
          align-items: center;
          -webkit-app-region: no-drag;
          user-select: none;
        }
        .pill {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          height: 28px;
          padding: 0 10px 0 6px;
          border-radius: 999px;
          background: var(--bg-pill);
          color: var(--fg);
          border: 1px solid var(--border);
          box-shadow: var(--shadow-pill);
          backdrop-filter: blur(12px);
          font-size: 11.5px;
          font-variant-numeric: tabular-nums;
          transition: border-color .16s ease, box-shadow .16s ease;
        }
        .pill:hover { border-color: var(--emerald); }
        .drag-handle {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 14px;
          height: 22px;
          cursor: grab;
          color: var(--fg-muted);
          font-size: 11px;
          letter-spacing: -1px;
        }
        .drag-handle:active { cursor: grabbing; }
        .pill-trigger {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          border: 0;
          background: transparent;
          color: inherit;
          font: inherit;
          padding: 0;
          cursor: pointer;
        }
        .dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: var(--emerald);
          box-shadow: 0 0 0 3px var(--emerald-soft);
          flex-shrink: 0;
        }
        .dot.warn { background: var(--amber); box-shadow: 0 0 0 3px var(--amber-soft); }
        .dot.danger { background: var(--rose); box-shadow: 0 0 0 3px var(--rose-soft); }
        .dot.idle { background: var(--fg-muted); box-shadow: none; }
        .kv { display: inline-flex; align-items: baseline; gap: 3px; }
        .kv small { font-size: 10px; color: var(--fg-muted); font-weight: 700; }
        .kv strong { font-family: "JetBrains Mono", Consolas, monospace; font-size: 11.5px; font-weight: 700; }
        .sep { width: 1px; height: 11px; background: var(--border-strong); }
        .rst { font-size: 10.5px; color: var(--fg-sec); }

        .panel {
          position: fixed;
          top: 40px;
          right: 16px;
          width: 432px;
          max-width: calc(100vw - 24px);
          max-height: calc(100vh - 54px);
          overflow: auto;
          border-radius: 16px;
          background: var(--bg-panel);
          color: var(--fg);
          border: 1px solid var(--border-strong);
          box-shadow: var(--shadow);
          backdrop-filter: blur(18px);
          padding: 14px;
          display: none;
          -webkit-app-region: no-drag;
        }
        .panel.open { display: block; animation: popIn .18s ease-out; }
        @keyframes popIn {
          from { opacity: 0; transform: translateY(-6px) scale(.98); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        .p-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding-bottom: 10px;
          border-bottom: 1px solid var(--border);
        }
        .p-title-wrap { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
        .p-title { font-size: 13.5px; font-weight: 700; }
        .badge {
          font-size: 10.5px;
          font-weight: 600;
          padding: 1px 7px;
          border-radius: 999px;
          background: var(--bg-card);
          border: 1px solid var(--border);
          color: var(--fg-sec);
        }
        .badge.demo { background: var(--amber-soft); color: var(--amber); border-color: transparent; }
        .p-actions { display: flex; align-items: center; gap: 5px; }
        .btn {
          height: 26px;
          padding: 0 9px;
          border-radius: 7px;
          border: 1px solid var(--border);
          background: var(--bg-card);
          color: var(--fg);
          font: inherit;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
        }
        .btn:hover { border-color: var(--emerald); }
        .btn.primary { background: var(--emerald); border-color: var(--emerald); color: #fff; }
        .auth-box {
          margin-top: 10px;
          padding: 10px 11px;
          border-radius: 11px;
          background: var(--sky-soft);
          border: 1px solid var(--border);
          font-size: 11.5px;
          line-height: 1.5;
        }
        .auth-row { display: flex; gap: 6px; margin-top: 8px; flex-wrap: wrap; }
        .gauges {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
          margin-top: 11px;
        }
        .g-card {
          background: var(--bg-card);
          border: 1px solid var(--border);
          border-radius: 13px;
          padding: 11px;
          display: flex;
          flex-direction: column;
          gap: 7px;
        }
        .g-top { display: flex; align-items: center; justify-content: space-between; gap: 4px; }
        .g-name { font-size: 12px; font-weight: 700; }
        .pace {
          font-size: 10px;
          font-weight: 700;
          padding: 1px 7px;
          border-radius: 999px;
          font-variant-numeric: tabular-nums;
        }
        .pace.generous { background: var(--emerald-soft); color: var(--emerald); }
        .pace.balanced { background: var(--sky-soft); color: var(--sky); }
        .pace.tight { background: var(--amber-soft); color: var(--amber); }
        .pace.critical { background: var(--rose-soft); color: var(--rose); }
        .pace.unknown { background: var(--bg-track); color: var(--fg-muted); }
        .g-svg-wrap { position: relative; display: grid; place-items: center; }
        .g-svg { width: 144px; height: 106px; overflow: visible; }
        .g-center {
          position: absolute;
          top: 54%;
          left: 50%;
          transform: translate(-50%, -44%);
          text-align: center;
        }
        .g-pct {
          font-family: "JetBrains Mono", Consolas, monospace;
          font-size: 26px;
          font-weight: 800;
          line-height: 1;
          font-variant-numeric: tabular-nums;
        }
        .g-pct small { font-size: 12px; color: var(--fg-sec); }
        .g-sub { font-size: 10px; color: var(--fg-muted); margin-top: 3px; }
        .seg-bar { display: grid; grid-template-columns: repeat(20, 1fr); gap: 2px; height: 7px; }
        .seg-c { border-radius: 2px; background: var(--bg-track); overflow: hidden; position: relative; }
        .seg-f { position: absolute; inset: 0 auto 0 0; background: var(--emerald); }
        .seg-f.balanced { background: var(--sky); }
        .seg-f.tight { background: var(--amber); }
        .seg-f.critical { background: var(--rose); }
        .rail { position: relative; height: 3px; border-radius: 99px; background: var(--bg-track); margin-top: 3px; }
        .rail-cur { position: absolute; top: -3px; width: 2px; height: 9px; border-radius: 2px; background: var(--fg); transform: translateX(-50%); }
        .g-meta {
          display: flex;
          justify-content: space-between;
          font-size: 10.5px;
          color: var(--fg-sec);
          font-variant-numeric: tabular-nums;
        }
        .pools { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 10px; }
        .pool-tab {
          padding: 4px 9px;
          border-radius: 8px;
          border: 1px solid var(--border);
          background: var(--bg-card);
          color: var(--fg-sec);
          font: inherit;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
        }
        .pool-tab.active {
          border-color: var(--emerald);
          background: var(--emerald-soft);
          color: var(--emerald);
        }
        .models { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 9px; }
        .m-chip {
          padding: 3px 7px;
          border-radius: 7px;
          background: var(--bg-card);
          border: 1px solid var(--border);
          font-size: 10.5px;
          color: var(--fg-sec);
        }
        .m-chip.cur { border-color: var(--emerald); color: var(--fg); font-weight: 700; }
        .foot {
          margin-top: 10px;
          padding-top: 8px;
          border-top: 1px solid var(--border);
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-size: 10.5px;
          color: var(--fg-muted);
        }
      </style>

      <svg width="0" height="0" style="position:absolute">
        <defs>
          <linearGradient id="t3qp-g-generous" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#34d399"/><stop offset="100%" stop-color="#06b6d4"/>
          </linearGradient>
          <linearGradient id="t3qp-g-balanced" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#6366f1"/>
          </linearGradient>
          <linearGradient id="t3qp-g-tight" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fbbf24"/><stop offset="100%" stop-color="#f97316"/>
          </linearGradient>
          <linearGradient id="t3qp-g-critical" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fb7185"/><stop offset="100%" stop-color="#e11d48"/>
          </linearGradient>
          <linearGradient id="t3qp-g-unknown" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#64748b"/><stop offset="100%" stop-color="#475569"/>
          </linearGradient>
        </defs>
      </svg>

      <div class="wrap">
        <div class="pill" id="pill">
          <span class="drag-handle" id="drag" title="按住左右拖动调整顶栏位置">⋮⋮</span>
          <button class="pill-trigger" id="trigger" type="button" title="点击展开 T3 Quota Pulse 5H / 7D 额度看板">
            <span class="dot idle" id="dot"></span>
            <span class="kv"><small>5H</small><strong id="v5">--%</strong></span>
            <span class="sep"></span>
            <span class="kv"><small>7D</small><strong id="v7">--%</strong></span>
            <span class="rst" id="rst">同步中</span>
          </button>
        </div>
        <div class="panel" id="panel"></div>
      </div>
    \`;

    const panel = shadow.getElementById('panel');
    const trigger = shadow.getElementById('trigger');
    const drag = shadow.getElementById('drag');
    let currentPayload = null;
    let poolIdx = 0;

    function syncTheme() {
      host.setAttribute('data-theme', detectHostDark() ? 'dark' : 'light');
    }
    syncTheme();
    const themeObs = new MutationObserver(syncTheme);
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] });

    // Horizontal drag to let user position pill anywhere along T3 Code titlebar
    drag.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const startX = e.clientX;
      const startRight = parseFloat(host.style.right) || 156;
      const onMove = (ev) => {
        const nextRight = Math.max(12, Math.min(window.innerWidth - 220, Math.round(startRight - (ev.clientX - startX))));
        host.style.right = nextRight + 'px';
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        try { localStorage.setItem(POS_KEY, String(parseFloat(host.style.right) || 156)); } catch {}
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      panel.classList.toggle('open');
    });

    const onOutsideClick = (e) => {
      if (!host.contains(e.target)) panel.classList.remove('open');
    };
    document.addEventListener('click', onOutsideClick);

    function gaugeCard(title, win) {
      const w = win || {};
      const hasVal = w.remainingPct !== null && w.remainingPct !== undefined;
      const rem = hasVal ? Math.max(0, Math.min(100, w.remainingPct)) : 0;
      const tRem = w.timeRemainingPct != null ? Math.max(0, Math.min(100, w.timeRemainingPct)) : 0;
      const status = w.paceStatus || 'unknown';
      const outOff = OUTER_LEN * (1 - rem / 100);
      const inOff = INNER_LEN * (1 - tRem / 100);
      const grad = 'url(#t3qp-g-' + (['generous', 'balanced', 'tight', 'critical'].includes(status) ? status : 'unknown') + ')';
      let cells = '';
      for (let i = 0; i < 20; i += 1) {
        const fill = Math.max(0, Math.min(100, ((rem - i * 5) / 5) * 100));
        cells += '<div class="seg-c">' + (fill > 0 ? '<div class="seg-f ' + status + '" style="width:' + fill + '%"></div>' : '') + '</div>';
      }
      return \`
        <div class="g-card">
          <div class="g-top">
            <span class="g-name">\${esc(title)}</span>
            <span class="pace \${esc(status)}">\${esc(w.paceLabel || '待同步')}</span>
          </div>
          <div class="g-svg-wrap">
            <svg class="g-svg" viewBox="0 0 144 106">
              <path d="\${OUTER_D}" fill="none" stroke="var(--bg-track)" stroke-width="8" stroke-linecap="round"/>
              <path d="\${OUTER_D}" fill="none" stroke="\${grad}" stroke-width="8" stroke-linecap="round" stroke-dasharray="\${OUTER_LEN.toFixed(2)}" stroke-dashoffset="\${outOff.toFixed(2)}"/>
              <path d="\${INNER_D}" fill="none" stroke="var(--bg-track)" stroke-width="2.5" stroke-dasharray="2.5 4.5" stroke-linecap="round"/>
              <path d="\${INNER_D}" fill="none" stroke="var(--fg-muted)" stroke-width="2.5" stroke-linecap="round" opacity=".75" stroke-dasharray="\${INNER_LEN.toFixed(2)}" stroke-dashoffset="\${inOff.toFixed(2)}"/>
            </svg>
            <div class="g-center">
              <div class="g-pct">\${hasVal ? w.remainingPct : '--'}<small>%</small></div>
              <div class="g-sub">剩余额度</div>
            </div>
          </div>
          <div>
            <div class="seg-bar">\${cells}</div>
            <div class="rail">\${w.timeRemainingPct != null ? '<div class="rail-cur" style="left:' + tRem + '%"></div>' : ''}</div>
          </div>
          <div class="g-meta">
            <span>重置 \${fmtShortReset(w.resetAt)}</span>
            <span>\${fmtCountdownZh(w.msUntilReset)}</span>
          </div>
        </div>
      \`;
    }

    function render(data) {
      currentPayload = data;
      const quota = data?.quota || {};
      const pools = Array.isArray(quota.pools) ? quota.pools : [];
      if (poolIdx >= pools.length) poolIdx = 0;
      const activePool = pools[poolIdx] || null;
      const activeModelName = data?.activeModel?.modelDisplayName || '';

      // Update topbar pill
      const dot = shadow.getElementById('dot');
      const v5 = shadow.getElementById('v5');
      const v7 = shadow.getElementById('v7');
      const rst = shadow.getElementById('rst');

      if (activePool) {
        const p5 = activePool.fiveHour?.remainingPct;
        const p7 = activePool.weekly?.remainingPct;
        v5.textContent = p5 != null ? p5 + '%' : '--%';
        v7.textContent = p7 != null ? p7 + '%' : '--%';
        rst.textContent = activePool.fiveHour?.resetAt ? fmtCountdownCompact(activePool.fiveHour.msUntilReset) : '';
        const st = activePool.fiveHour?.paceStatus;
        dot.className = 'dot' + (st === 'critical' ? ' danger' : st === 'tight' ? ' warn' : '');
      } else {
        v5.textContent = '--%';
        v7.textContent = '--%';
        rst.textContent = quota.status === 'auth_required' ? '需 agy login' : '待同步';
        dot.className = 'dot idle';
      }

      // Render dropdown panel
      const planLabel = quota.planName || (quota.status === 'auth_required' ? 'agy 未登录' : 'T3 Quota Pulse');
      const authHtml =
        quota.status !== 'ok'
          ? \`
            <div class="auth-box">
              <div>\${esc(quota.statusMessage || '请在终端运行 agy login 完成登录。')}</div>
              <div class="auth-row">
                \${quota.status === 'auth_required' ? '<button class="btn" type="button" data-act="copy-login">复制 agy login</button>' : ''}
                <button class="btn primary" type="button" data-act="recheck">重新检测</button>
                <button class="btn" type="button" data-act="toggle-demo">\${quota.isDemo ? '退出演示预览' : '预览效果'}</button>
              </div>
            </div>
          \`
          : '';

      const poolTabs =
        pools.length > 1
          ? '<div class="pools">' +
            pools
              .map(
                (p, i) =>
                  '<button type="button" class="pool-tab ' +
                  (i === poolIdx ? 'active' : '') +
                  '" data-pool="' +
                  i +
                  '">' +
                  esc(p.name) +
                  ' (' +
                  (p.fiveHour?.remainingPct ?? '--') +
                  '%)</button>'
              )
              .join('') +
            '</div>'
          : '';

      const activeLower = activeModelName.toLowerCase();
      const modelsHtml =
        activePool && Array.isArray(activePool.models) && activePool.models.length > 0
          ? '<div class="models">' +
            activePool.models
              .map((m) => {
                const name = typeof m === 'string' ? m : m.name;
                const isCur = activeLower && name && activeLower.includes(name.toLowerCase().replace(/^gemini\\s+/, ''));
                return '<span class="m-chip ' + (isCur ? 'cur' : '') + '">' + esc(name) + '</span>';
              })
              .join('') +
            '</div>'
          : '';

      panel.innerHTML = \`
        <div class="p-head">
          <div class="p-title-wrap">
            <span class="p-title">T3 Quota Pulse</span>
            <span class="badge">\${esc(planLabel)}</span>
            \${quota.isDemo ? '<span class="badge demo">演示预览</span>' : ''}
          </div>
          <div class="p-actions">
            <button type="button" class="btn" data-act="refresh">↻ 刷新</button>
            <button type="button" class="btn" data-act="open-full">完整面板 ↗</button>
            <button type="button" class="btn" data-act="close">✕</button>
          </div>
        </div>
        \${authHtml}
        \${poolTabs}
        <div class="gauges">
          \${gaugeCard('5 小时限额', activePool?.fiveHour)}
          \${gaugeCard('每周限额 (7D)', activePool?.weekly)}
        </div>
        \${modelsHtml}
        <div class="foot">
          <span>当前会话: \${esc(activeModelName || '未检测')}</span>
          <span>拖动顶部 ⋮⋮ 可调位置</span>
        </div>
      \`;

      panel.querySelectorAll('[data-pool]').forEach((b) => {
        b.addEventListener('click', () => {
          poolIdx = Number(b.dataset.pool) || 0;
          if (currentPayload) render(currentPayload);
        });
      });

      panel.querySelectorAll('[data-act]').forEach((b) => {
        b.addEventListener('click', () => {
          const act = b.dataset.act;
          if (act === 'close') {
            panel.classList.remove('open');
          } else if (act === 'copy-login') {
            navigator.clipboard?.writeText('agy login').catch(() => {});
            b.textContent = '已复制';
            setTimeout(() => { b.textContent = '复制 agy login'; }, 1500);
          } else if (act === 'refresh') {
            b.textContent = '刷新中...';
            sendBridge({ type: 'refresh' });
          } else if (act === 'recheck') {
            sendBridge({ type: 'recheck' });
          } else if (act === 'toggle-demo') {
            sendBridge({ type: 'toggleDemo' });
          } else if (act === 'open-full') {
            sendBridge({ type: 'openFull' });
          }
        });
      });
    }

    // Countdown tick for topbar reset text
    const timer = setInterval(() => {
      if (currentPayload) render(currentPayload);
    }, 30_000);

    window.__T3QP_HUD__ = {
      version: VERSION,
      update: render,
      destroy() {
        clearInterval(timer);
        themeObs.disconnect();
        document.removeEventListener('click', onOutsideClick);
        host.remove();
      }
    };

    // Ask host bridge for initial payload immediately
    sendBridge({ type: 'init' });
  }

  mount();
  return 'mounted:' + VERSION;
})();`;
}
