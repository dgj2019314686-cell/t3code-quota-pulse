export const HUD_PAYLOAD_VERSION = '2a-acv-1.3.0';

/**
 * Generates an Antigravity-Context-Viewer-styled Shadow DOM HUD injected into
 * T3 Code's Electron renderer via CDP.
 *
 * New in 1.3.0:
 *   - Dedicated top space docking modes (zero React DOM mutation):
 *       1. 'header-slot': reserves a real gap inside T3 Code's top header bar and anchors into it
 *       2. 'top-band':    carves out a dedicated slim top bar above the entire app viewport
 *       3. 'float':       free floating capsule draggable horizontally along the top edge
 *   - Custom size controls: capsule scale (80%-135%), board width (360-680px), board maxHeight (420-860px),
 *     plus direct drag-to-resize handle on the bottom-left corner of the expanded board
 *   - Custom background color & opacity: 6 presets + native color picker + opacity slider + auto WCAG text contrast
 *   - 3-tier health colors: safe (green), warn (orange), danger (red)
 */
export function buildInAppHudScript({ sidecarOrigin = 'http://127.0.0.1:4733' } = {}) {
  const versionLiteral = JSON.stringify(HUD_PAYLOAD_VERSION);
  const originLiteral = JSON.stringify(sidecarOrigin);

  return `(function () {
  'use strict';
  const VERSION = ${versionLiteral};
  const SIDECAR_ORIGIN = ${originLiteral};
  const HOST_ID = 't3qp-inapp-hud-host';
  const BAND_STYLE_ID = 't3qp-inapp-dock-style';
  const PREFS_KEY = 't3qp-inapp-prefs-v2';

  if (window.__T3QP_HUD__ && window.__T3QP_HUD__.version === VERSION && document.getElementById(HOST_ID)) {
    return 'already-mounted';
  }
  if (window.__T3QP_HUD__ && typeof window.__T3QP_HUD__.destroy === 'function') {
    try { window.__T3QP_HUD__.destroy(); } catch {}
  }

  const DEFAULT_PREFS = {
    dockMode: 'header-slot', // 'header-slot' | 'top-band' | 'float'
    floatRight: 156,
    capsuleScale: 100,       // 80..135 (%)
    boardWidth: 448,         // 360..680 (px)
    boardMaxHeight: 620,     // 420..860 (px)
    customBg: '',            // '' = follow host theme; or '#rrggbb'
    bgOpacity: 97            // 65..100 (%)
  };

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          dockMode: ['header-slot', 'top-band', 'float'].includes(parsed.dockMode) ? parsed.dockMode : DEFAULT_PREFS.dockMode,
          floatRight: clampNum(parsed.floatRight, 12, 1200, DEFAULT_PREFS.floatRight),
          capsuleScale: clampNum(parsed.capsuleScale, 80, 135, DEFAULT_PREFS.capsuleScale),
          boardWidth: clampNum(parsed.boardWidth, 360, 680, DEFAULT_PREFS.boardWidth),
          boardMaxHeight: clampNum(parsed.boardMaxHeight, 420, 860, DEFAULT_PREFS.boardMaxHeight),
          customBg: typeof parsed.customBg === 'string' && /^#[0-9a-f]{6}$/i.test(parsed.customBg) ? parsed.customBg : '',
          bgOpacity: clampNum(parsed.bgOpacity, 65, 100, DEFAULT_PREFS.bgOpacity)
        };
      }
    } catch {}
    return { ...DEFAULT_PREFS };
  }

  function savePrefs(prefs) {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch {}
  }

  function clampNum(v, min, max, fallback) {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Math.round(n)));
  }

  function esc(str) {
    return String(str ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function hexToRgb(hex) {
    const m = String(hex || '').trim().match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
    if (!m) return null;
    return { r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16) };
  }

  function rgbLum(r, g, b) {
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function shiftRgb(r, g, b, delta) {
    const c = (x) => Math.max(0, Math.min(255, Math.round(x + delta)));
    return 'rgb(' + c(r) + ',' + c(g) + ',' + c(b) + ')';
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
      if (m) return rgbLum(Number(m[1]), Number(m[2]), Number(m[3])) < 128;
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
      '<div class="pace-rail-fill health-' + health + '" style="width:' + v + '%"></div>' +
      (tPct !== null ? '<div class="pace-marker" style="left:' + tPct + '%" title="剩余时间位置 ' + tPct + '%"></div>' : '') +
      '</div>'
    );
  }

  // Locate T3 Code's top header flex bar without touching React's child DOM tree
  function findHostHeaderBar() {
    const candidates = document.querySelectorAll('header, [role="banner"], [class*="titlebar"], [class*="header"], [class*="topbar"]');
    let best = null;
    let bestScore = -1;

    const scoreEl = (el) => {
      if (!el || el.id === HOST_ID || el.closest('#' + HOST_ID)) return -1;
      const rect = el.getBoundingClientRect();
      if (rect.top < -4 || rect.top > 18) return -1;
      if (rect.height < 28 || rect.height > 64) return -1;
      if (rect.width < Math.min(360, window.innerWidth * 0.45)) return -1;
      const st = getComputedStyle(el);
      if (st.display !== 'flex' && st.display !== 'grid') return -1;
      if (st.visibility === 'hidden' || st.opacity === '0') return -1;
      let sc = rect.width;
      if (rect.right >= window.innerWidth - 20) sc += 500;
      if (el.tagName === 'HEADER') sc += 300;
      if (el.children.length >= 2) sc += 200;
      return sc;
    };

    candidates.forEach((el) => {
      const sc = scoreEl(el);
      if (sc > bestScore) { bestScore = sc; best = el; }
    });

    if (!best) {
      // Fallback scan of shallow top-of-viewport flex bars
      const allDivs = document.querySelectorAll('body > div div');
      for (let i = 0; i < Math.min(allDivs.length, 160); i += 1) {
        const sc = scoreEl(allDivs[i]);
        if (sc > bestScore) { bestScore = sc; best = allDivs[i]; }
      }
    }
    return best;
  }

  const BG_PRESETS = [
    { label: '默认', hex: '' },
    { label: '薄荷浅绿', hex: '#edfbf3' },
    { label: '纯净白', hex: '#ffffff' },
    { label: '冰蓝浅', hex: '#eef6ff' },
    { label: '暗灰', hex: '#181818' },
    { label: '深海蓝', hex: '#111827' }
  ];

  function mount() {
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', mount, { once: true });
      return;
    }
    const existing = document.getElementById(HOST_ID);
    if (existing) existing.remove();

    let prefs = loadPrefs();
    let reservedHeaderEl = null;
    let reservedOrigPadRight = '';
    let bandStyleEl = null;

    const host = document.createElement('div');
    host.id = HOST_ID;
    host.style.cssText = 'position:fixed;top:4px;right:156px;z-index:2147483000;-webkit-app-region:no-drag;pointer-events:auto;';
    document.body.appendChild(host);

    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = \`
      <style>
        :host {
          all: initial;
          font-family: "Segoe UI", system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
          --bg-board: #181818;
          --bg-card: #1f1f22;
          --bg-subtle: #27272b;
          --bg-pill: rgba(24, 24, 27, 0.72);
          --bg-band: #141416;
          --bg-hover: rgba(255, 255, 255, 0.08);
          --fg: #ececef;
          --fg-sec: rgba(255, 255, 255, 0.7);
          --fg-muted: rgba(255, 255, 255, 0.5);
          --border: rgba(255, 255, 255, 0.1);
          --border-strong: rgba(255, 255, 255, 0.17);
          --track: rgba(255, 255, 255, 0.14);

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
          --cap-scale: 1;
          --board-w: 448px;
          --board-mh: 620px;
          color: var(--fg);
        }
        :host([data-theme="light"]) {
          --bg-board: #edfbf3;
          --bg-card: #f7fefa;
          --bg-subtle: #e5f6ec;
          --bg-pill: rgba(247, 254, 250, 0.85);
          --bg-band: #e2f6ea;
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

        /* Dedicated Top Band mode (full-width reserved header strip) */
        :host([data-dock="top-band"]) .wrap {
          width: 100%;
          height: 100%;
          padding: 0 14px;
          background: var(--bg-band);
          border-bottom: 1px solid var(--border);
          justify-content: space-between;
          backdrop-filter: blur(12px);
        }
        .band-label {
          display: none;
          align-items: center;
          gap: 7px;
          font-size: 11.5px;
          font-weight: 600;
          color: var(--fg-sec);
        }
        :host([data-dock="top-band"]) .band-label { display: inline-flex; }

        /* ACV Topbar Ring Capsule */
        .capsule {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          height: 30px;
          padding: 0 9px 0 5px;
          border-radius: 9px;
          background: var(--bg-pill);
          color: var(--fg);
          border: 1px solid var(--border);
          backdrop-filter: blur(10px);
          font-variant-numeric: tabular-nums;
          transform: scale(var(--cap-scale));
          transform-origin: right center;
          transition: background-color 0.15s ease, border-color 0.15s ease;
        }
        .capsule:hover {
          background: var(--bg-hover);
          border-color: var(--border-strong);
        }
        .drag {
          width: 12px;
          height: 22px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          color: var(--fg-muted);
          opacity: 0.5;
          font-size: 10px;
          cursor: grab;
        }
        :host([data-dock="top-band"]) .drag,
        :host([data-dock="header-slot"]) .drag {
          display: none;
        }
        .capsule:hover .drag { opacity: 0.95; }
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

        /* ACV Quota Board Drawer (Resizable & Custom Background) */
        .board {
          position: fixed;
          top: 42px;
          right: 14px;
          width: min(var(--board-w), calc(100vw - 24px));
          max-height: min(var(--board-mh), calc(100vh - 56px));
          overflow: auto;
          border-radius: 14px;
          background: var(--bg-board);
          color: var(--fg);
          border: 1px solid var(--border-strong);
          box-shadow: var(--shadow);
          backdrop-filter: blur(18px);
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
          z-index: 3;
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
        .btn.active { border-color: var(--c-safe); color: var(--c-safe-text); background: var(--c-safe-soft); }
        .btn.primary { background: var(--c-safe); border-color: var(--c-safe); color: #fff; font-weight: 600; }
        .btn.close { border-color: transparent; background: transparent; padding: 0 7px; }

        .qb-body { padding: 13px 15px 18px; display: flex; flex-direction: column; gap: 11px; position: relative; }

        /* Appearance / Dock Customizer Drawer inside Board */
        .appear-card {
          background: var(--bg-card);
          border: 1px solid var(--border-strong);
          border-radius: 12px;
          padding: 12px 13px;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .ap-title { font-size: 12px; font-weight: 700; display: flex; justify-content: space-between; align-items: center; }
        .ap-row { display: flex; flex-direction: column; gap: 5px; font-size: 11.5px; color: var(--fg-sec); }
        .ap-row-head { display: flex; justify-content: space-between; align-items: center; }
        .ap-row input[type="range"] { width: 100%; accent-color: var(--c-safe); cursor: pointer; }
        .dock-group { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; }
        .dock-btn {
          padding: 5px 6px;
          border-radius: 8px;
          border: 1px solid var(--border);
          background: var(--bg-subtle);
          color: var(--fg-sec);
          font: inherit;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
        }
        .dock-btn.active {
          background: var(--c-safe-soft);
          border-color: var(--c-safe-border);
          color: var(--c-safe-text);
        }
        .swatches { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
        .swatch {
          width: 22px;
          height: 22px;
          border-radius: 6px;
          border: 1.5px solid var(--border-strong);
          cursor: pointer;
          padding: 0;
          position: relative;
        }
        .swatch.active { outline: 2px solid var(--c-safe); outline-offset: 1px; }
        .swatch-auto {
          background: linear-gradient(135deg, #edfbf3 50%, #181818 50%);
        }
        .color-pick {
          width: 26px;
          height: 22px;
          border: 1px solid var(--border-strong);
          border-radius: 6px;
          padding: 0;
          background: transparent;
          cursor: pointer;
        }

        /* Bottom-left resize grip */
        .resize-grip {
          position: sticky;
          bottom: 4px;
          left: 4px;
          width: 18px;
          height: 18px;
          margin-top: -8px;
          cursor: nesw-resize;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          color: var(--fg-muted);
          opacity: 0.6;
          font-size: 12px;
        }
        .resize-grip:hover { opacity: 1; color: var(--fg); }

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
        <span class="band-label" id="band-label">◔ T3 Code 模型额度专属栏</span>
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
    const capsule = shadow.getElementById('capsule');
    const trigger = shadow.getElementById('trigger');
    const drag = shadow.getElementById('drag');
    const topRingFg = shadow.getElementById('top-ring-fg');

    let currentPayload = null;
    let showAppearPanel = false;

    function clearReservedSpace() {
      if (reservedHeaderEl) {
        try { reservedHeaderEl.style.paddingRight = reservedOrigPadRight; } catch {}
        reservedHeaderEl = null;
        reservedOrigPadRight = '';
      }
      if (bandStyleEl) {
        bandStyleEl.remove();
        bandStyleEl = null;
      }
    }

    function applyAppearanceTokens() {
      const hostDark = detectHostDark();
      const rgb = hexToRgb(prefs.customBg);
      const alpha = (prefs.bgOpacity / 100).toFixed(2);

      // Sizing CSS vars
      host.style.setProperty('--cap-scale', String(prefs.capsuleScale / 100));
      host.style.setProperty('--board-w', prefs.boardWidth + 'px');
      host.style.setProperty('--board-mh', prefs.boardMaxHeight + 'px');

      if (rgb) {
        const isLightBg = rgbLum(rgb.r, rgb.g, rgb.b) >= 145;
        host.setAttribute('data-theme', isLightBg ? 'light' : 'dark');
        host.style.setProperty('--bg-board', 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',' + alpha + ')');
        host.style.setProperty('--bg-band', 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',' + alpha + ')');
        host.style.setProperty('--bg-pill', 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',' + Math.min(0.95, prefs.bgOpacity / 100).toFixed(2) + ')');
        host.style.setProperty('--bg-card', shiftRgb(rgb.r, rgb.g, rgb.b, isLightBg ? 10 : 12));
        host.style.setProperty('--bg-subtle', shiftRgb(rgb.r, rgb.g, rgb.b, isLightBg ? -10 : 22));
      } else {
        host.setAttribute('data-theme', hostDark ? 'dark' : 'light');
        host.style.removeProperty('--bg-board');
        host.style.removeProperty('--bg-band');
        host.style.removeProperty('--bg-pill');
        host.style.removeProperty('--bg-card');
        host.style.removeProperty('--bg-subtle');
      }
    }

    function applyDockLayout() {
      clearReservedSpace();
      host.setAttribute('data-dock', prefs.dockMode);

      const scale = prefs.capsuleScale / 100;
      const capW = Math.round((capsule.offsetWidth || 96) * scale);
      const capH = Math.round(30 * scale);

      if (prefs.dockMode === 'top-band') {
        const bandH = Math.max(36, capH + 8);
        host.style.top = '0px';
        host.style.left = '0px';
        host.style.right = '0px';
        host.style.height = bandH + 'px';
        board.style.top = bandH + 6 + 'px';

        // Reserve dedicated top strip above the app root cleanly
        bandStyleEl = document.createElement('style');
        bandStyleEl.id = BAND_STYLE_ID;
        bandStyleEl.textContent =
          'html { box-sizing: border-box !important; } ' +
          'body { padding-top: ' + bandH + 'px !important; box-sizing: border-box !important; } ' +
          '#root, #app, main { max-height: calc(100vh - ' + bandH + 'px); }';
        document.head.appendChild(bandStyleEl);
        return;
      }

      host.style.left = 'auto';
      host.style.height = 'auto';

      if (prefs.dockMode === 'header-slot') {
        const headerEl = findHostHeaderBar();
        if (headerEl) {
          const rect = headerEl.getBoundingClientRect();
          const st = getComputedStyle(headerEl);
          const origPad = parseFloat(st.paddingRight) || 0;
          const reserveW = capW + 16;

          reservedHeaderEl = headerEl;
          reservedOrigPadRight = headerEl.style.paddingRight;
          headerEl.style.paddingRight = Math.round(origPad + reserveW) + 'px';

          const topPos = Math.max(2, Math.round(rect.top + (rect.height - capH) / 2));
          // Sit cleanly inside the newly reserved slot just left of original paddingRight (e.g. window buttons)
          const rightPos = Math.max(10, Math.round(window.innerWidth - rect.right + origPad + 8));
          host.style.top = topPos + 'px';
          host.style.right = rightPos + 'px';
          board.style.top = Math.round(rect.bottom + 6) + 'px';
          return;
        }
      }

      // Fallback / 'float' mode
      host.style.top = '5px';
      host.style.right = prefs.floatRight + 'px';
      board.style.top = '42px';
    }

    function syncAllLayout() {
      applyAppearanceTokens();
      applyDockLayout();
    }

    syncAllLayout();
    const themeObs = new MutationObserver(() => applyAppearanceTokens());
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] });

    const onWinResize = () => applyDockLayout();
    window.addEventListener('resize', onWinResize);

    // Drag to reposition in float mode
    drag.addEventListener('pointerdown', (e) => {
      if (prefs.dockMode !== 'float') return;
      e.preventDefault();
      const startX = e.clientX;
      const startRight = prefs.floatRight;
      const onMove = (ev) => {
        prefs.floatRight = clampNum(startRight - (ev.clientX - startX), 12, window.innerWidth - 160, 156);
        host.style.right = prefs.floatRight + 'px';
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        savePrefs(prefs);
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

    function wireBoardResizeGrip() {
      const grip = board.querySelector('#resize-grip');
      if (!grip) return;
      grip.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const startX = e.clientX;
        const startY = e.clientY;
        const startW = prefs.boardWidth;
        const startH = prefs.boardMaxHeight;
        const onMove = (ev) => {
          // Board is anchored on the right -> dragging left expands width
          prefs.boardWidth = clampNum(startW + (startX - ev.clientX), 360, 680, startW);
          prefs.boardMaxHeight = clampNum(startH + (ev.clientY - startY), 420, 860, startH);
          applyAppearanceTokens();
          const wLbl = board.querySelector('#lbl-bw');
          const hLbl = board.querySelector('#lbl-bh');
          const wIn = board.querySelector('#in-bw');
          const hIn = board.querySelector('#in-bh');
          if (wLbl) wLbl.textContent = prefs.boardWidth + 'px';
          if (hLbl) hLbl.textContent = prefs.boardMaxHeight + 'px';
          if (wIn) wIn.value = String(prefs.boardWidth);
          if (hIn) hIn.value = String(prefs.boardMaxHeight);
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          savePrefs(prefs);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    }

    function render(data) {
      currentPayload = data;
      const quota = data?.quota || {};
      const pools = Array.isArray(quota.pools) ? quota.pools : [];
      const primary = pools[0] || null;
      const others = pools.slice(1);
      const activeModelName = data?.activeModel?.modelDisplayName || primary?.models?.[0]?.name || 'Antigravity';

      const t5 = shadow.getElementById('t5');
      const t7 = shadow.getElementById('t7');
      const bandLbl = shadow.getElementById('band-label');
      if (bandLbl) {
        bandLbl.textContent = '◔ ' + (quota.planName || 'T3 Code') + ' · ' + activeModelName;
      }

      if (primary) {
        const p5 = primary.fiveHour?.remainingPct;
        const p7 = primary.weekly?.remainingPct;
        const overall = worstHealth(resolveHealth(primary.fiveHour), resolveHealth(primary.weekly));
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

      const swatchesHtml = BG_PRESETS.map(
        (sw) =>
          '<button type="button" class="swatch ' +
          (sw.hex === '' ? 'swatch-auto ' : '') +
          (prefs.customBg.toLowerCase() === sw.hex.toLowerCase() ? 'active' : '') +
          '" data-bg-hex="' +
          sw.hex +
          '" title="' +
          sw.label +
          '"' +
          (sw.hex ? ' style="background:' + sw.hex + '"' : '') +
          '></button>'
      ).join('');

      const appearHtml = showAppearPanel
        ? \`
          <div class="appear-card">
            <div class="ap-title">
              <span>外观、尺寸与顶部留位设置</span>
              <button type="button" class="btn" data-act="reset-prefs">恢复默认</button>
            </div>
            <div class="ap-row">
              <span>顶部显示位置（单独留空位不遮挡按钮）</span>
              <div class="dock-group">
                <button type="button" class="dock-btn \${prefs.dockMode === 'header-slot' ? 'active' : ''}" data-dock-set="header-slot">顶栏专属空槽</button>
                <button type="button" class="dock-btn \${prefs.dockMode === 'top-band' ? 'active' : ''}" data-dock-set="top-band">顶部独立空带</button>
                <button type="button" class="dock-btn \${prefs.dockMode === 'float' ? 'active' : ''}" data-dock-set="float">自由悬浮拖动</button>
              </div>
            </div>
            <div class="ap-row">
              <div class="ap-row-head"><span>背景颜色（自动适配文字对比度）</span><span>\${prefs.customBg || '跟随宿主'}</span></div>
              <div class="swatches">
                \${swatchesHtml}
                <input type="color" class="color-pick" id="in-bg-color" value="\${prefs.customBg || (detectHostDark() ? '#181818' : '#edfbf3')}" title="自定义任意背景色"/>
              </div>
            </div>
            <div class="ap-row">
              <div class="ap-row-head"><span>背景不透明度</span><span id="lbl-op">\${prefs.bgOpacity}%</span></div>
              <input type="range" id="in-op" min="65" max="100" step="1" value="\${prefs.bgOpacity}"/>
            </div>
            <div class="ap-row">
              <div class="ap-row-head"><span>顶栏框缩放大小</span><span id="lbl-cs">\${prefs.capsuleScale}%</span></div>
              <input type="range" id="in-cs" min="80" max="135" step="5" value="\${prefs.capsuleScale}"/>
            </div>
            <div class="ap-row">
              <div class="ap-row-head"><span>看板宽度（也可拖左下角缩放）</span><span id="lbl-bw">\${prefs.boardWidth}px</span></div>
              <input type="range" id="in-bw" min="360" max="680" step="8" value="\${prefs.boardWidth}"/>
            </div>
            <div class="ap-row">
              <div class="ap-row-head"><span>看板最大高度</span><span id="lbl-bh">\${prefs.boardMaxHeight}px</span></div>
              <input type="range" id="in-bh" min="420" max="860" step="10" value="\${prefs.boardMaxHeight}"/>
            </div>
          </div>
        \`
        : '';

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
            <button type="button" class="btn \${showAppearPanel ? 'active' : ''}" data-act="toggle-appear" title="自定义大小、背景色与顶部留位">⚙ 外观</button>
            <button type="button" class="btn" data-act="refresh">↻ 刷新</button>
            <button type="button" class="btn close" data-act="close" aria-label="关闭">✕</button>
          </div>
        </div>
        <div class="qb-body">
          \${appearHtml}
          <div class="meta-grid">
            <div class="meta-card"><span class="meta-lbl">数据更新时间</span><strong class="meta-val">\${fmtDateTime(quota.updatedAt || data?.collectedAt)}</strong></div>
            <div class="meta-card"><span class="meta-lbl">下次自动刷新</span><strong class="meta-val">\${esc(nextRefText)}</strong></div>
            <div class="meta-card"><span class="meta-lbl">当前额度重置</span><strong class="meta-val">\${esc(resetText)}</strong></div>
          </div>
          \${authHtml}
          \${primaryHtml}
          \${othersHtml}
          <div class="resize-grip" id="resize-grip" title="按住拖动自由调整看板大小">↙</div>
        </div>
      \`;

      // Wire action buttons
      board.querySelectorAll('[data-act]').forEach((b) => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          const act = b.dataset.act;
          if (act === 'close') board.classList.remove('open');
          else if (act === 'toggle-appear') {
            showAppearPanel = !showAppearPanel;
            render(currentPayload);
          } else if (act === 'reset-prefs') {
            prefs = { ...DEFAULT_PREFS };
            savePrefs(prefs);
            syncAllLayout();
            render(currentPayload);
          } else if (act === 'copy-login') {
            navigator.clipboard?.writeText('agy login').catch(() => {});
            b.textContent = '已复制';
            setTimeout(() => { b.textContent = '复制 agy login'; }, 1500);
          } else if (act === 'refresh') {
            b.textContent = '刷新中...';
            sendBridge({ type: 'refresh' });
          } else if (act === 'recheck') sendBridge({ type: 'recheck' });
          else if (act === 'toggle-demo') sendBridge({ type: 'toggleDemo' });
        });
      });

      // Wire dock selector
      board.querySelectorAll('[data-dock-set]').forEach((b) => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          prefs.dockMode = b.dataset.dockSet;
          savePrefs(prefs);
          syncAllLayout();
          render(currentPayload);
        });
      });

      // Wire swatches & color picker
      board.querySelectorAll('[data-bg-hex]').forEach((b) => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          prefs.customBg = b.dataset.bgHex;
          savePrefs(prefs);
          applyAppearanceTokens();
          render(currentPayload);
        });
      });
      const colorIn = board.querySelector('#in-bg-color');
      colorIn?.addEventListener('input', (e) => {
        prefs.customBg = e.target.value;
        savePrefs(prefs);
        applyAppearanceTokens();
      });

      // Wire range sliders
      const bindRange = (id, lblId, key, unit, relayout) => {
        const el = board.querySelector(id);
        const lbl = board.querySelector(lblId);
        if (!el) return;
        el.addEventListener('input', () => {
          prefs[key] = Number(el.value);
          if (lbl) lbl.textContent = prefs[key] + unit;
          applyAppearanceTokens();
          if (relayout) applyDockLayout();
        });
        el.addEventListener('change', () => savePrefs(prefs));
      };
      bindRange('#in-op', '#lbl-op', 'bgOpacity', '%', false);
      bindRange('#in-cs', '#lbl-cs', 'capsuleScale', '%', true);
      bindRange('#in-bw', '#lbl-bw', 'boardWidth', 'px', false);
      bindRange('#in-bh', '#lbl-bh', 'boardMaxHeight', 'px', false);

      wireBoardResizeGrip();
      applyDockLayout();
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
        window.removeEventListener('resize', onWinResize);
        document.removeEventListener('click', onOutsideClick);
        clearReservedSpace();
        host.remove();
      }
    };

    sendBridge({ type: 'init' });
  }

  mount();
  return 'mounted:' + VERSION;
})();`;
}
