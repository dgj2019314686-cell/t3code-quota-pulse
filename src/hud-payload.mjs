export const HUD_PAYLOAD_VERSION = '2a-acv-1.2.0';

/**
 * Generates an Antigravity-Context-Viewer-styled Shadow DOM HUD injected into
 * T3 Code's Electron renderer via CDP.
 *
 * Visual & color rules:
 *   - Topbar capsule: ACV circular ring + compact two-line `5h xx%` / `7d xx%`
 *   - Dropdown Quota Board: ACV card hierarchy (3 meta cards, active model card,
 *     20-cell segmented bars + time cursor rail, shared model chips, collapsible other pools)
 *   - 3-tier health colors:
 *       safe   -> Green  (#18A878 / #10B981)
 *       warn   -> Orange (#F59E0B / #D97706)
 *       danger -> Red    (#EF4444 / #DC2626)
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

  function fmtDateTime(iso) {
    if (!iso) return '--';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '--';
    const p = (x) => String(x).padStart(2, '0');
    return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }

  function fmtShortReset(iso) {
    if (!iso) return '--';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '--';
    const p = (x) => String(x).padStart(2, '0');
    return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function fmtCountdownZh(ms) {
    if (ms === null || ms === undefined || !Number.isFinite(Number(ms))) return '--';
    const sec = Math.max(0, Math.floor(ms / 1000));
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (d > 0) return d + '天' + h + '小时';
    if (h > 0) return h + '小时' + m + '分';
    if (m > 0) return m + '分' + s + '秒';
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

  function resolveHealth(win) {
    const h = win?.healthLevel;
    if (h === 'safe' || h === 'warn' || h === 'danger') return h;
    const pct = win?.remainingPct;
    if (pct === null || pct === undefined) return 'unknown';
    if (pct <= 15) return 'danger';
    if (pct <= 35) return 'warn';
    return 'safe';
  }

  function worstHealth(a, b) {
    const rank = { danger: 3, warn: 2, safe: 1, unknown: 0 };
    return (rank[a] || 0) >= (rank[b] || 0) ? a : b;
  }

  function sendBridge(msg) {
    const raw = JSON.stringify(msg);
    if (typeof window.__t3qpBridge === 'function') {
      try {
        window.__t3qpBridge(raw);
        return true;
      } catch {}
    }
    if (msg.type === 'openFull') {
      window.open(SIDECAR_ORIGIN, '_blank', 'noopener');
      return true;
    }
    return false;
  }

  const TOP_RING_C = 2 * Math.PI * 8.5;
  const MINI_RING_C = 2 * Math.PI * 6.4;

  function miniRingSvg(pct, health) {
    const f = pct == null ? 0 : Math.max(0, Math.min(1, pct / 100));
    const off = (MINI_RING_C * (1 - f)).toFixed(2);
    return (
      '<svg class="mini-ring" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">' +
      '<circle class="ring-tr" cx="8" cy="8" r="6.4"/>' +
      '<circle class="ring-fg health-' + health + '" cx="8" cy="8" r="6.4" stroke-dasharray="' +
      MINI_RING_C.toFixed(2) +
      '" stroke-dashoffset="' +
      off +
      '"/>' +
      '</svg>'
    );
  }

  function segBarHtml(pct, timePct, health) {
    const v = pct == null ? 0 : Math.max(0, Math.min(100, pct));
    let cells = '';
    for (let i = 0; i < 20; i += 1) {
      const fill = Math.max(0, Math.min(100, ((v - i * 5) / 5) * 100));
      cells +=
        '<div class="seg-cell">' +
        (fill > 0 ? '<div class="seg-fill health-' + health + '" style="width:' + fill + '%"></div>' : '') +
        '</div>';
    }
    const tPct = timePct == null ? null : Math.max(0, Math.min(100, timePct));
    return (
      '<div class="seg-bar">' +
      cells +
      '</div>' +
      '<div class="pace-rail">' +
      '<div class="pace-rail-fill health-' +
      health +
      '" style="width:' +
      v +
      '%"></div>' +
      (tPct !== null ? '<div class="pace-marker" style="left:' + tPct + '%" title="剩余时间位置 ' + tPct + '%"></div>' : '') +
      '</div>'
    );
  }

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
      'position:fixed;top:4px;right:' +
      savedRight +
      'px;z-index:2147483000;-webkit-app-region:no-drag;pointer-events:auto;';
    document.body.appendChild(host);

    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = \`
      <style>
        :host {
          all: initial;
          font-family: "Segoe UI", system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
          /* Dark theme aligned to ACV DESIGN.md (#181818 / #1e1e1e) */
          --bg-board: #181818;
          --bg-card: #1f1f22;
          --bg-subtle: #27272b;
          --bg-hover: rgba(255, 255, 255, 0.08);
          --fg: #ececef;
          --fg-sec: rgba(255, 255, 255, 0.68);
          --fg-muted: rgba(255, 255, 255, 0.48);
          --border: rgba(255, 255, 255, 0.09);
          --border-strong: rgba(255, 255, 255, 0.16);
          --track: rgba(255, 255, 255, 0.13);

          /* 3-tier health colors: safe=green, warn=orange, danger=red */
          --c-safe: #18a878;
          --c-safe-soft: rgba(24, 168, 120, 0.16);
          --c-safe-border: rgba(24, 168, 120, 0.36);
          --c-safe-text: #34d399;

          --c-warn: #f59e0b;
          --c-warn-soft: rgba(245, 158, 11, 0.16);
          --c-warn-border: rgba(245, 158, 11, 0.38);
          --c-warn-text: #fbbf24;

          --c-danger: #ef4444;
          --c-danger-soft: rgba(239, 68, 68, 0.16);
          --c-danger-border: rgba(239, 68, 68, 0.42);
          --c-danger-text: #fca5a5;

          --c-unknown: #71717a;
          --c-unknown-soft: rgba(113, 113, 122, 0.16);
          --c-unknown-border: rgba(113, 113, 122, 0.32);

          --c-blue: #60a5fa;
          --c-blue-soft: rgba(59, 130, 246, 0.15);
          --c-blue-border: rgba(59, 130, 246, 0.36);

          --shadow: 0 14px 36px rgba(0, 0, 0, 0.46);
          color: var(--fg);
        }
        :host([data-theme="light"]) {
          /* Light theme aligned to user ACV screenshots (soft mint surface) */
          --bg-board: #edfbf3;
          --bg-card: #f7fefa;
          --bg-subtle: #e5f6ec;
          --bg-hover: rgba(24, 168, 120, 0.11);
          --fg: #18181b;
          --fg-sec: #4b5563;
          --fg-muted: #6b7280;
          --border: rgba(15, 23, 42, 0.1);
          --border-strong: rgba(15, 23, 42, 0.17);
          --track: rgba(15, 23, 42, 0.11);

          --c-safe: #16a34a;
          --c-safe-soft: rgba(22, 163, 74, 0.12);
          --c-safe-border: rgba(22, 163, 74, 0.3);
          --c-safe-text: #15803d;

          --c-warn: #f59e0b;
          --c-warn-soft: rgba(245, 158, 11, 0.14);
          --c-warn-border: rgba(217, 119, 6, 0.34);
          --c-warn-text: #b45309;

          --c-danger: #ef4444;
          --c-danger-soft: rgba(239, 68, 68, 0.13);
          --c-danger-border: rgba(220, 38, 38, 0.34);
          --c-danger-text: #dc2626;

          --c-blue: #2563eb;
          --c-blue-soft: rgba(37, 99, 235, 0.08);
          --c-blue-border: rgba(37, 99, 235, 0.28);

          --shadow: 0 14px 36px rgba(15, 23, 42, 0.16);
        }

        * { box-sizing: border-box; }
        .wrap { display: inline-flex; align-items: center; -webkit-app-region: no-drag; user-select: none; }

        /* ACV Topbar Ring Capsule (clean, blends into native header) */
        .capsule {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          height: 30px;
          padding: 0 8px 0 4px;
          border-radius: 8px;
          background: transparent;
          color: var(--fg);
          border: 1px solid transparent;
          font-variant-numeric: tabular-nums;
          transition: background-color 0.15s ease, border-color 0.15s ease;
        }
        .capsule:hover {
          background: var(--bg-hover);
          border-color: var(--border);
        }
        .drag {
          width: 12px;
          height: 22px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          color: var(--fg-muted);
          opacity: 0.45;
          font-size: 10px;
          cursor: grab;
        }
        .capsule:hover .drag { opacity: 0.9; }
        .drag:active { cursor: grabbing; }
        .trigger {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          border: 0;
          background: transparent;
          color: inherit;
          font: inherit;
          padding: 0;
          cursor: pointer;
        }
        .top-ring, .mini-ring { transform: rotate(-90deg); flex-shrink: 0; }
        .ring-tr { fill: none; stroke: var(--track); stroke-width: 2.4; }
        .ring-fg { fill: none; stroke-width: 2.6; stroke-linecap: round; transition: stroke-dashoffset 0.35s ease; }
        .ring-fg.health-safe { stroke: var(--c-safe); }
        .ring-fg.health-warn { stroke: var(--c-warn); }
        .ring-fg.health-danger { stroke: var(--c-danger); }
        .ring-fg.health-unknown { stroke: var(--c-unknown); }

        .dual-lines {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          line-height: 1.12;
          font-size: 11px;
        }
        .dual-lines strong { font-size: 11.5px; font-weight: 700; color: var(--fg); }
        .dual-lines span { font-size: 10.5px; color: var(--fg-sec); }

        /* ACV Quota Board Drawer */
        .board {
          position: fixed;
          top: 40px;
          right: 14px;
          width: 446px;
          max-width: calc(100vw - 24px);
          max-height: calc(100vh - 54px);
          overflow: auto;
          border-radius: 14px;
          background: var(--bg-board);
          color: var(--fg);
          border: 1px solid var(--border-strong);
          box-shadow: var(--shadow);
          display: none;
          font-size: 12.5px;
          line-height: 1.45;
          font-variant-numeric: tabular-nums;
          -webkit-app-region: no-drag;
        }
        .board.open { display: block; animation: qbIn 0.16s ease-out; }
        @keyframes qbIn {
          from { opacity: 0; transform: translateY(-6px) scale(0.985); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        .qb-head {
          position: sticky;
          top: 0;
          z-index: 2;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 12px 15px;
          background: var(--bg-board);
          border-bottom: 1px solid var(--border);
        }
        .qb-head-l { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
        .qb-title { font-size: 14px; font-weight: 700; }
        .plan-pill {
          font-size: 11px;
          font-weight: 600;
          padding: 2px 9px;
          border-radius: 999px;
          background: var(--bg-card);
          border: 1px solid var(--border-strong);
        }
        .demo-pill {
          font-size: 10.5px;
          font-weight: 700;
          padding: 2px 7px;
          border-radius: 999px;
          background: var(--c-warn-soft);
          color: var(--c-warn-text);
          border: 1px solid var(--c-warn-border);
        }
        .qb-head-r { display: flex; align-items: center; gap: 5px; }
        .btn {
          height: 26px;
          padding: 0 9px;
          border-radius: 8px;
          border: 1px solid var(--border);
          background: var(--bg-card);
          color: var(--fg);
          font: inherit;
          font-size: 11.5px;
          cursor: pointer;
        }
        .btn:hover { background: var(--bg-hover); border-color: var(--border-strong); }
        .btn.primary { background: var(--c-safe); border-color: var(--c-safe); color: #fff; font-weight: 600; }
        .btn.close { border-color: transparent; background: transparent; padding: 0 7px; }

        .qb-body { padding: 13px 15px 16px; display: flex; flex-direction: column; gap: 11px; }

        /* 3 meta cards */
        .meta-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 7px; }
        .meta-card {
          background: var(--bg-card);
          border: 1px solid var(--border);
          border-radius: 10px;
          padding: 8px 9px;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .meta-lbl { font-size: 10.5px; color: var(--fg-muted); }
        .meta-val { font-size: 11.5px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

        .auth-box {
          padding: 10px 12px;
          border-radius: 10px;
          background: var(--c-blue-soft);
          border: 1px solid var(--c-blue-border);
          font-size: 12px;
        }
        .auth-acts { display: flex; gap: 6px; margin-top: 8px; flex-wrap: wrap; }

        /* Active model pool card */
        .pool-card {
          background: var(--bg-card);
          border: 1px solid var(--border);
          border-radius: 12px;
          padding: 13px 14px;
        }
        .pool-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
        .pool-kicker { font-size: 11px; color: var(--fg-muted); }
        .pool-model { font-size: 17px; font-weight: 800; margin-top: 1px; }
        .pool-name { font-size: 12px; color: var(--fg-sec); }
        .pills { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }

        .h-pill {
          display: inline-flex;
          align-items: center;
          padding: 2px 9px;
          border-radius: 999px;
          font-size: 11px;
          font-weight: 600;
          white-space: nowrap;
        }
        .h-pill.health-safe { background: var(--c-safe-soft); color: var(--c-safe-text); border: 1px solid var(--c-safe-border); }
        .h-pill.health-warn { background: var(--c-warn-soft); color: var(--c-warn-text); border: 1px solid var(--c-warn-border); }
        .h-pill.health-danger { background: var(--c-danger-soft); color: var(--c-danger-text); border: 1px solid var(--c-danger-border); }
        .h-pill.health-unknown { background: var(--c-unknown-soft); color: var(--fg-sec); border: 1px solid var(--c-unknown-border); }

        .notice-box {
          margin-top: 10px;
          padding: 7px 10px;
          border-radius: 8px;
          background: var(--c-blue-soft);
          border: 1px solid var(--c-blue-border);
          font-size: 11.5px;
        }

        .win-blk { margin-top: 13px; }
        .win-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 6px; }
        .win-title { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; }
        .win-val { font-weight: 700; font-size: 12px; }

        /* 20-cell ACV segmented bar */
        .seg-bar { display: grid; grid-template-columns: repeat(20, 1fr); gap: 3px; height: 10px; }
        .seg-cell { border-radius: 3px; background: var(--track); overflow: hidden; position: relative; }
        .seg-fill { position: absolute; inset: 0 auto 0 0; border-radius: 3px; }
        .seg-fill.health-safe { background: var(--c-safe); }
        .seg-fill.health-warn { background: var(--c-warn); }
        .seg-fill.health-danger { background: var(--c-danger); }
        .seg-fill.health-unknown { background: var(--c-unknown); }

        .pace-rail { position: relative; height: 3.5px; margin-top: 5px; border-radius: 999px; background: var(--track); }
        .pace-rail-fill { height: 100%; border-radius: 999px; opacity: 0.45; }
        .pace-rail-fill.health-safe { background: var(--c-safe); }
        .pace-rail-fill.health-warn { background: var(--c-warn); }
        .pace-rail-fill.health-danger { background: var(--c-danger); }
        .pace-marker {
          position: absolute;
          top: -3.5px;
          width: 2px;
          height: 10.5px;
          border-radius: 2px;
          background: var(--fg);
          transform: translateX(-50%);
        }
        .win-foot {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          margin-top: 6px;
          font-size: 11px;
          color: var(--fg-muted);
        }

        .chips {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          margin-top: 13px;
          padding-top: 11px;
          border-top: 1px solid var(--border);
        }
        .chip {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 4px 9px;
          border-radius: 8px;
          background: var(--bg-subtle);
          border: 1px solid var(--border);
          font-size: 11.5px;
        }
        .chip.cur {
          border-color: var(--c-blue-border);
          background: var(--c-blue-soft);
          font-weight: 700;
        }
        .chip-eff { font-size: 10.5px; color: var(--fg-muted); font-weight: 400; }
        .chip-tag {
          font-size: 9.5px;
          font-weight: 700;
          padding: 1px 5px;
          border-radius: 4px;
          background: var(--c-blue-soft);
          color: var(--c-blue);
        }

        .sec-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-size: 12px;
          font-weight: 700;
          margin-top: 2px;
        }
        .sec-head small { font-weight: 400; color: var(--fg-muted); font-size: 11px; }

        .other-pool {
          background: var(--bg-card);
          border: 1px solid var(--border);
          border-radius: 12px;
          padding: 10px 12px;
        }
        .other-pool summary { list-style: none; cursor: pointer; }
        .other-pool summary::-webkit-details-marker { display: none; }
        .other-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 7px; }
        .slim-row {
          display: grid;
          grid-template-columns: 24px 1fr 38px;
          align-items: center;
          gap: 8px;
          font-size: 11px;
          margin-top: 4px;
        }
        .slim-tr { height: 6px; border-radius: 999px; background: var(--track); overflow: hidden; }
        .slim-fg { height: 100%; border-radius: 999px; }
        .slim-fg.health-safe { background: var(--c-safe); }
        .slim-fg.health-warn { background: var(--c-warn); }
        .slim-fg.health-danger { background: var(--c-danger); }
        .slim-fg.health-unknown { background: var(--c-unknown); }
      </style>

      <div class="wrap">
        <div class="capsule" id="capsule">
          <span class="drag" id="drag" title="按住左右拖动调整位置">⋮⋮</span>
          <button class="trigger" id="trigger" type="button" title="点击展开模型额度看板 (5H / 7D)">
            <svg class="top-ring" viewBox="0 0 22 22" width="20" height="20" aria-hidden="true">
              <circle class="ring-tr" cx="11" cy="11" r="8.5"/>
              <circle class="ring-fg health-unknown" id="top-ring-fg" cx="11" cy="11" r="8.5" stroke-dasharray="\${TOP_RING_C.toFixed(2)}" stroke-dashoffset="\${TOP_RING_C.toFixed(2)}"/>
            </svg>
            <span class="dual-lines">
              <strong id="t5">5h --</strong>
              <span id="t7">7d --</span>
            </span>
          </button>
        </div>
        <div class="board" id="board"></div>
      </div>
    \`;

    const board = shadow.getElementById('board');
    const trigger = shadow.getElementById('trigger');
    const drag = shadow.getElementById('drag');
    const topRingFg = shadow.getElementById('top-ring-fg');
    let currentPayload = null;

    function syncTheme() {
      host.setAttribute('data-theme', detectHostDark() ? 'dark' : 'light');
    }
    syncTheme();
    const themeObs = new MutationObserver(syncTheme);
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] });

    drag.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const startX = e.clientX;
      const startRight = parseFloat(host.style.right) || 156;
      const onMove = (ev) => {
        const nextRight = Math.max(12, Math.min(window.innerWidth - 180, Math.round(startRight - (ev.clientX - startX))));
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
      board.classList.toggle('open');
    });

    const onOutsideClick = (e) => {
      if (!host.contains(e.target)) board.classList.remove('open');
    };
    document.addEventListener('click', onOutsideClick);

    function render(data) {
      currentPayload = data;
      const quota = data?.quota || {};
      const pools = Array.isArray(quota.pools) ? quota.pools : [];
      const primary = pools[0] || null;
      const others = pools.slice(1);
      const activeModelName = data?.activeModel?.modelDisplayName || primary?.models?.[0]?.name || 'Antigravity';

      const t5 = shadow.getElementById('t5');
      const t7 = shadow.getElementById('t7');
      if (primary) {
        const p5 = primary.fiveHour?.remainingPct;
        const p7 = primary.weekly?.remainingPct;
        const h5 = resolveHealth(primary.fiveHour);
        const h7 = resolveHealth(primary.weekly);
        const overall = worstHealth(h5, h7);
        t5.textContent = '5h ' + (p5 ?? '--') + '%';
        t7.textContent = '7d ' + (p7 ?? '--') + '%';
        const frac = p5 != null ? Math.max(0, Math.min(1, p5 / 100)) : 0;
        topRingFg.setAttribute('class', 'ring-fg health-' + overall);
        topRingFg.setAttribute('stroke-dashoffset', (TOP_RING_C * (1 - frac)).toFixed(2));
      } else {
        t5.textContent = quota.status === 'auth_required' ? '需登录' : '5h --';
        t7.textContent = '7d --';
        topRingFg.setAttribute('class', 'ring-fg health-unknown');
        topRingFg.setAttribute('stroke-dashoffset', TOP_RING_C.toFixed(2));
      }

      const nextRefMs = data?.server?.nextQuotaRefreshAt ? Date.parse(data.server.nextQuotaRefreshAt) : null;
      const nextRefText = nextRefMs
        ? fmtDateTime(new Date(nextRefMs).toISOString()).slice(6) + ' (' + fmtCountdownZh(Math.max(0, nextRefMs - Date.now())) + ')'
        : '--';
      const resetText = primary?.fiveHour?.resetAt
        ? fmtShortReset(primary.fiveHour.resetAt) + ' (' + fmtCountdownZh(primary.fiveHour.msUntilReset) + ')'
        : '--';

      const authHtml =
        quota.status !== 'ok'
          ? '<div class="auth-box">' +
            '<div>' + esc(quota.statusMessage || '请在终端运行 agy login 完成登录。') + '</div>' +
            '<div class="auth-acts">' +
            (quota.status === 'auth_required' ? '<button class="btn" type="button" data-act="copy-login">复制 agy login</button>' : '') +
            '<button class="btn primary" type="button" data-act="recheck">我已登录，刷新</button>' +
            '<button class="btn" type="button" data-act="toggle-demo">' + (quota.isDemo ? '退出演示' : '演示预览') + '</button>' +
            '</div></div>'
          : '';

      let primaryHtml = '';
      if (primary) {
        const w7 = primary.weekly || {};
        const w5 = primary.fiveHour || {};
        const h7 = resolveHealth(w7);
        const h5 = resolveHealth(w5);
        const overall = worstHealth(h5, h7);
        const activeLower = activeModelName.toLowerCase();
        const chipsHtml = (primary.models || [])
          .map((m) => {
            const name = typeof m === 'string' ? m : m.name;
            const isCur = activeLower && name && activeLower.includes(name.toLowerCase().replace(/^gemini\\s+/, ''));
            return (
              '<span class="chip ' + (isCur ? 'cur' : '') + '">' +
              '<span>' + esc(name) + '</span>' +
              (m.efforts ? '<span class="chip-eff">(' + esc(m.efforts) + ')</span>' : '') +
              (m.badge ? '<span class="chip-tag">' + esc(m.badge) + '</span>' : '') +
              '</span>'
            );
          })
          .join('');

        primaryHtml = \`
          <div class="pool-card">
            <div class="pool-top">
              <div>
                <div class="pool-kicker">当前会话模型</div>
                <div class="pool-model">\${esc(activeModelName)}</div>
                <div class="pool-name">\${esc(primary.name)}</div>
              </div>
              <div class="pills">
                <span class="h-pill health-\${primary.available ? 'safe' : 'danger'}">\${primary.available ? '正常可用' : '额度耗尽'}</span>
                <span class="h-pill health-\${overall}">节奏 · \${esc(w5.paceLabel || '--')}</span>
              </div>
            </div>
            \${primary.notice ? '<div class="notice-box">Notice: ' + esc(primary.notice) + '</div>' : ''}

            <div class="win-blk">
              <div class="win-head">
                <span class="win-title">\${miniRingSvg(w7.remainingPct, h7)} 每周限额</span>
                <span class="win-val">\${w7.remainingPct ?? '--'}% · \${fmtShortReset(w7.resetAt)} (\${fmtCountdownZh(w7.msUntilReset)})</span>
              </div>
              \${segBarHtml(w7.remainingPct, w7.timeRemainingPct, h7)}
              <div class="win-foot">
                <span>\${fmtCountdownZh(w7.msUntilReset)}后重置 · 剩余时间 \${w7.timeRemainingPct ?? '--'}%</span>
                <span class="h-pill health-\${h7}">\${esc(w7.paceLabel || '--')}</span>
              </div>
            </div>

            <div class="win-blk">
              <div class="win-head">
                <span class="win-title">\${miniRingSvg(w5.remainingPct, h5)} 5小时限额</span>
                <span class="win-val">\${w5.remainingPct ?? '--'}% · \${fmtShortReset(w5.resetAt)} (\${fmtCountdownZh(w5.msUntilReset)})</span>
              </div>
              \${segBarHtml(w5.remainingPct, w5.timeRemainingPct, h5)}
              <div class="win-foot">
                <span>\${fmtCountdownZh(w5.msUntilReset)}后重置 · 剩余时间 \${w5.timeRemainingPct ?? '--'}%</span>
                <span class="h-pill health-\${h5}">\${esc(w5.paceLabel || '--')}</span>
              </div>
            </div>

            \${chipsHtml ? '<div class="chips">' + chipsHtml + '</div>' : ''}
          </div>
        \`;
      }

      const othersHtml =
        others.length > 0
          ? '<div class="sec-head"><span>其他共享额度池</span><small>点击可查看详情（不切换当前会话模型）</small></div>' +
            others
              .map((pool) => {
                const p7 = pool.weekly?.remainingPct ?? 0;
                const p5 = pool.fiveHour?.remainingPct ?? 0;
                const h7 = resolveHealth(pool.weekly);
                const h5 = resolveHealth(pool.fiveHour);
                const ov = worstHealth(h5, h7);
                const mChips = (pool.models || [])
                  .map((m) => '<span class="chip">' + esc(typeof m === 'string' ? m : m.name) + '</span>')
                  .join('');
                return \`
                  <details class="other-pool">
                    <summary>
                      <div class="other-top">
                        <strong>\${esc(pool.name)}</strong>
                        <span class="h-pill health-\${ov}">\${pool.available ? '正常可用' : '耗尽'} · \${p5}% ▸ 展开</span>
                      </div>
                      <div class="slim-row">
                        <span>7d</span>
                        <div class="slim-tr"><div class="slim-fg health-\${h7}" style="width:\${p7}%"></div></div>
                        <strong>\${p7}%</strong>
                      </div>
                      <div class="slim-row">
                        <span>5h</span>
                        <div class="slim-tr"><div class="slim-fg health-\${h5}" style="width:\${p5}%"></div></div>
                        <strong>\${p5}%</strong>
                      </div>
                    </summary>
                    \${mChips ? '<div class="chips">' + mChips + '</div>' : ''}
                  </details>
                \`;
              })
              .join('')
          : '';

      board.innerHTML = \`
        <div class="qb-head">
          <div class="qb-head-l">
            <span>◔</span>
            <span class="qb-title">模型额度看板</span>
            <span class="plan-pill">\${esc(quota.planName || (quota.status === 'auth_required' ? 'agy 未登录' : 'T3 Code'))}</span>
            \${quota.isDemo ? '<span class="demo-pill">演示预览</span>' : ''}
          </div>
          <div class="qb-head-r">
            <button type="button" class="btn" data-act="refresh">↻ 刷新</button>
            <button type="button" class="btn" data-act="open-full" title="在浏览器打开完整版">↗</button>
            <button type="button" class="btn close" data-act="close" aria-label="关闭">✕</button>
          </div>
        </div>
        <div class="qb-body">
          <div class="meta-grid">
            <div class="meta-card"><span class="meta-lbl">数据更新时间</span><strong class="meta-val">\${fmtDateTime(quota.updatedAt || data?.collectedAt)}</strong></div>
            <div class="meta-card"><span class="meta-lbl">下次自动刷新</span><strong class="meta-val">\${esc(nextRefText)}</strong></div>
            <div class="meta-card"><span class="meta-lbl">当前额度重置</span><strong class="meta-val">\${esc(resetText)}</strong></div>
          </div>
          \${authHtml}
          \${primaryHtml}
          \${othersHtml}
        </div>
      \`;

      board.querySelectorAll('[data-act]').forEach((b) => {
        b.addEventListener('click', () => {
          const act = b.dataset.act;
          if (act === 'close') board.classList.remove('open');
          else if (act === 'copy-login') {
            navigator.clipboard?.writeText('agy login').catch(() => {});
            b.textContent = '已复制';
            setTimeout(() => { b.textContent = '复制 agy login'; }, 1500);
          } else if (act === 'refresh') {
            b.textContent = '刷新中...';
            sendBridge({ type: 'refresh' });
          } else if (act === 'recheck') sendBridge({ type: 'recheck' });
          else if (act === 'toggle-demo') sendBridge({ type: 'toggleDemo' });
          else if (act === 'open-full') sendBridge({ type: 'openFull' });
        });
      });
    }

    const timer = setInterval(() => {
      if (currentPayload) render(currentPayload);
    }, 15_000);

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

    sendBridge({ type: 'init' });
  }

  mount();
  return 'mounted:' + VERSION;
})();`;
}
