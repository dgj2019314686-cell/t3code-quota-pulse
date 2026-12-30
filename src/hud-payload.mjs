export const HUD_PAYLOAD_VERSION = '2a-acv-1.6.0';

/**
 * Antigravity-Context-Viewer-styled Shadow DOM HUD injected into T3 Code Desktop via CDP.
 *
 * v1.5.0:
 *   - Bilingual EN / ZH UI with English as default; 1-click switch in board header & Appearance panel
 *   - Syncs language preference cleanly across HUD & Web Dashboard without forcing extra CLI calls
 *   - Keeps free-movable 2D capsule & board drag, bottom resize bar, custom bg/scale/size,
 *     opaque high-contrast hover, and 3-tier health colors (safe green / warn orange / danger red)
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
  const PREFS_KEY = 't3qp-inapp-prefs-v3';

  if (window.__T3QP_HUD__ && window.__T3QP_HUD__.version === VERSION && document.getElementById(HOST_ID)) {
    return 'already-mounted';
  }
  if (window.__T3QP_HUD__ && typeof window.__T3QP_HUD__.destroy === 'function') {
    try { window.__T3QP_HUD__.destroy(); } catch {}
  }
  // Clean up any leftover top-band style from older 1.3.0 builds
  const oldBand = document.getElementById(BAND_STYLE_ID);
  if (oldBand) oldBand.remove();

  const DEFAULT_PREFS = {
    lang: 'en',              // 'en' | 'zh' (default English)
    colorMode: 'pace',       // 'pace' | 'remaining' (70-100 green / 40-69 yellow / 0-39 red)
    capsuleRight: 156,
    capsuleTop: 5,
    boardRight: null,        // null = auto-align under capsule
    boardTop: null,
    capsuleScale: 100,       // 80..135 (%)
    boardWidth: 472,         // 380..680 (px)
    boardMaxHeight: 620,     // 420..860 (px)
    customBg: '',            // '' = follow host theme; or '#rrggbb'
    bgOpacity: 97            // 65..100 (%)
  };

  let hasStoredLang = false;
  let hasStoredColorMode = false;

  function clampNum(v, min, max, fallback) {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Math.round(n)));
  }

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        hasStoredLang = p.lang === 'en' || p.lang === 'zh';
        hasStoredColorMode = p.colorMode === 'pace' || p.colorMode === 'remaining';
        return {
          lang: p.lang === 'zh' ? 'zh' : 'en',
          colorMode: p.colorMode === 'remaining' ? 'remaining' : 'pace',
          capsuleRight: clampNum(p.capsuleRight, 8, 2400, DEFAULT_PREFS.capsuleRight),
          capsuleTop: clampNum(p.capsuleTop, 2, 1200, DEFAULT_PREFS.capsuleTop),
          boardRight: p.boardRight === null || p.boardRight === undefined ? null : clampNum(p.boardRight, 8, 2400, 16),
          boardTop: p.boardTop === null || p.boardTop === undefined ? null : clampNum(p.boardTop, 8, 1200, 44),
          capsuleScale: clampNum(p.capsuleScale, 80, 135, DEFAULT_PREFS.capsuleScale),
          boardWidth: clampNum(p.boardWidth, 380, 680, DEFAULT_PREFS.boardWidth),
          boardMaxHeight: clampNum(p.boardMaxHeight, 420, 860, DEFAULT_PREFS.boardMaxHeight),
          customBg: typeof p.customBg === 'string' && /^#[0-9a-f]{6}$/i.test(p.customBg) ? p.customBg : '',
          bgOpacity: clampNum(p.bgOpacity, 65, 100, DEFAULT_PREFS.bgOpacity)
        };
      }
    } catch {}
    return { ...DEFAULT_PREFS };
  }

  function savePrefs(prefs) {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch {}
  }

  const I18N = {
    en: {
      dragTitle: 'Drag to move freely',
      triggerTitle: 'Click to toggle Model Quota Board (5H / 7D)',
      boardTitle: 'Model Quota Board',
      dragHeadTitle: 'Drag header to move board freely',
      notSignedInShort: 'Sign in',
      notSignedInBadge: 'agy not signed in',
      demoPill: 'Demo',
      langSwitchBtn: '中文',
      langSwitchTitle: 'Switch to Chinese (中文)',
      appearBtn: '⚙ Style',
      refreshBtn: '↻ Refresh',
      refreshingBtn: 'Syncing...',
      closeAria: 'Close',
      appearTitle: 'Appearance & Sizing',
      resetBtn: 'Reset',
      langLabel: 'Language',
      colorModeLabel: 'Color Rule',
      colorModePace: 'Burn Pace',
      colorModeRemaining: 'Remaining (70/40)',
      colorModeRemainingHint: '70–100% Green · 40–69% Yellow · 0–39% Red',
      colorModePaceHint: 'Based on burn speed vs. window time',
      bgColorLabel: 'Background Color (auto contrast)',
      followHost: 'Follow Host',
      customColorTitle: 'Pick any background color',
      opacityLabel: 'Background Opacity',
      capsuleScaleLabel: 'Header Pill Scale',
      boardWidthLabel: 'Board Width',
      boardHeightLabel: 'Board Max Height',
      metaUpdated: 'Last Updated',
      metaNextRefresh: 'Next Refresh',
      metaActiveReset: 'Active Reset',
      authFallback: 'Run agy login in your terminal to sign in.',
      copyLogin: 'Copy agy login',
      copied: 'Copied',
      recheckBtn: 'Signed in, Refresh',
      exitDemo: 'Exit Demo',
      demoPreview: 'Demo Preview',
      activeModelKicker: 'Active Session Model',
      available: 'Available',
      exhausted: 'Exhausted',
      pacePrefix: 'Pace',
      weeklyQuota: 'Weekly Quota',
      fiveHourQuota: '5-Hour Quota',
      otherPoolsTitle: 'Other Shared Quota Pools',
      otherPoolsHint: 'Click to inspect (keeps active model)',
      expandLabel: 'Expand',
      footerMoveHint: 'Drag ⋮⋮ or header to move freely',
      resizeLabel: 'Resize ↘',
      resizeTitle: 'Drag to resize board',
      timeMarkerPrefix: 'Time remaining marker ',
      presets: ['Follow Host Default', 'Mint Light', 'Pure White', 'Ice Blue', 'Charcoal', 'Deep Navy']
    },
    zh: {
      dragTitle: '按住自由拖动移动位置',
      triggerTitle: '点击展开模型额度看板 (5H / 7D)',
      boardTitle: '模型额度看板',
      dragHeadTitle: '按住标题栏可自由拖动看板',
      notSignedInShort: '需登录',
      notSignedInBadge: 'agy 未登录',
      demoPill: '演示',
      langSwitchBtn: 'EN',
      langSwitchTitle: 'Switch to English',
      appearBtn: '⚙ 外观',
      refreshBtn: '↻ 刷新',
      refreshingBtn: '刷新中...',
      closeAria: '关闭',
      appearTitle: '外观与尺寸设置',
      resetBtn: '恢复默认',
      langLabel: '界面语言',
      colorModeLabel: '颜色分级规则',
      colorModePace: '按使用速度',
      colorModeRemaining: '按剩余额度 (70/40)',
      colorModeRemainingHint: '70–100% 绿 · 40–69% 黄 · 0–39% 红',
      colorModePaceHint: '按相对时间窗口消耗速度动态分级',
      bgColorLabel: '背景颜色（自动适配文字对比度）',
      followHost: '跟随宿主',
      customColorTitle: '自选任意背景色',
      opacityLabel: '背景不透明度',
      capsuleScaleLabel: '顶部胶囊缩放',
      boardWidthLabel: '看板宽度',
      boardHeightLabel: '看板最大高度',
      metaUpdated: '数据更新时间',
      metaNextRefresh: '下次自动刷新',
      metaActiveReset: '当前额度重置',
      authFallback: '请在终端运行 agy login 完成登录。',
      copyLogin: '复制 agy login',
      copied: '已复制',
      recheckBtn: '我已登录，刷新',
      exitDemo: '退出演示',
      demoPreview: '演示预览',
      activeModelKicker: '当前会话模型',
      available: '正常可用',
      exhausted: '额度耗尽',
      pacePrefix: '节奏',
      weeklyQuota: '每周限额',
      fiveHourQuota: '5小时限额',
      otherPoolsTitle: '其他共享额度池',
      otherPoolsHint: '点击可查看详情（不切换当前会话模型）',
      expandLabel: '展开',
      footerMoveHint: '拖动顶部 ⋮⋮ 或标题栏可自由移动',
      resizeLabel: '缩放 ↘',
      resizeTitle: '按住拖动缩放看板大小',
      timeMarkerPrefix: '剩余时间位置 ',
      presets: ['跟随宿主默认', '薄荷浅绿', '纯净白', '冰蓝浅', '暗灰', '深海蓝']
    }
  };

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

  function fmtCountdown(ms, lang) {
    if (ms === null || ms === undefined || !Number.isFinite(Number(ms))) return '--';
    const sec = Math.max(0, Math.floor(ms / 1000));
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (lang === 'zh') {
      if (d > 0) return d + '天' + h + '小时';
      if (h > 0) return h + '小时' + m + '分';
      if (m > 0) return m + '分' + s + '秒';
      return s + '秒';
    }
    if (d > 0) return d + 'd ' + h + 'h';
    if (h > 0) return h + 'h ' + m + 'm';
    if (m > 0) return m + 'm ' + s + 's';
    return s + 's';
  }

  function fmtInDuration(ms, lang) {
    const cd = fmtCountdown(ms, lang);
    if (cd === '--') return '--';
    return lang === 'zh' ? cd + '后' : 'in ' + cd;
  }

  function fmtResetFooter(ms, timePct, lang) {
    const cd = fmtCountdown(ms, lang);
    const tp = timePct ?? '--';
    return lang === 'zh'
      ? cd + '后重置 · 剩余时间 ' + tp + '%'
      : 'Resets in ' + cd + ' · ' + tp + '% time left';
  }

  function getPaceText(win, lang) {
    if (!win) return '--';
    if (lang === 'zh') return win.paceLabelZh || win.paceLabel || '--';
    return win.paceLabelEn || win.paceLabel || '--';
  }

  function getStatusMsg(quota, lang, t) {
    if (!quota) return t.authFallback;
    if (lang === 'zh') return quota.statusMessageZh || quota.statusMessage || t.authFallback;
    return quota.statusMessage || t.authFallback;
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

  function resolveHealth(win, colorMode) {
    const pct = win?.remainingPct;
    if (colorMode === 'remaining') {
      if (pct === null || pct === undefined) return 'unknown';
      if (pct >= 70) return 'safe';
      if (pct >= 40) return 'warn';
      return 'danger';
    }
    const h = win?.healthLevel;
    if (h === 'safe' || h === 'warn' || h === 'danger') return h;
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

  function segBarHtml(pct, timePct, health, markerPrefix) {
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
      (tPct !== null ? '<div class="pace-marker" style="left:' + tPct + '%" title="' + markerPrefix + tPct + '%"></div>' : '') +
      '</div>'
    );
  }

  const BG_PRESET_HEXES = ['', '#edfbf3', '#ffffff', '#eef6ff', '#181818', '#111827'];

  function mount() {
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', mount, { once: true });
      return;
    }
    const existing = document.getElementById(HOST_ID);
    if (existing) existing.remove();

    let prefs = loadPrefs();

    const host = document.createElement('div');
    host.id = HOST_ID;
    host.style.cssText = 'position:fixed;z-index:2147483000;-webkit-app-region:no-drag;pointer-events:auto;';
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
          --bg-pill: rgba(24, 24, 27, 0.88);
          --bg-pill-hover: rgba(38, 38, 43, 0.95);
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
          --board-w: 460px;
          --board-mh: 620px;
          color: var(--fg);
        }
        :host([data-theme="light"]) {
          --bg-board: #edfbf3;
          --bg-card: #f8fefa;
          --bg-subtle: #e5f6ec;
          --bg-pill: rgba(247, 254, 250, 0.9);
          --bg-pill-hover: rgba(232, 248, 239, 0.96);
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

        /* Movable ACV Topbar Ring Capsule */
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
          transform-origin: right top;
          transition: background-color 0.15s ease, border-color 0.15s ease;
        }
        .capsule:hover {
          background: var(--bg-pill-hover);
          border-color: var(--border-strong);
        }
        .drag {
          width: 14px;
          height: 22px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          color: var(--fg-muted);
          opacity: 0.65;
          font-size: 11px;
          cursor: move;
          flex-shrink: 0;
        }
        .capsule:hover .drag { opacity: 1; }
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
          white-space: nowrap;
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
          white-space: nowrap;
        }
        .dual-lines strong { font-size: 11.5px; font-weight: 700; color: var(--fg); }
        .dual-lines span { font-size: 10.5px; color: var(--fg-sec); }

        /* Movable & Resizable ACV Quota Board */
        .board {
          position: fixed;
          width: min(var(--board-w), calc(100vw - 24px));
          max-height: min(var(--board-mh), calc(100vh - 28px));
          display: none;
          flex-direction: column;
          border-radius: 14px;
          background: var(--bg-board);
          color: var(--fg);
          border: 1px solid var(--border-strong);
          box-shadow: var(--shadow);
          backdrop-filter: blur(18px);
          font-size: 12.5px;
          line-height: 1.45;
          font-variant-numeric: tabular-nums;
          overflow: hidden;
          -webkit-app-region: no-drag;
        }
        .board.open { display: flex; animation: qbIn 0.16s ease-out; }
        @keyframes qbIn {
          from { opacity: 0; transform: translateY(-6px) scale(0.985); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }

        /* Single-line crisp header (draggable to move board) */
        .qb-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
          padding: 10px 12px;
          background: var(--bg-board);
          border-bottom: 1px solid var(--border);
          flex-shrink: 0;
          cursor: move;
        }
        .qb-head-l {
          display: flex;
          align-items: center;
          gap: 6px;
          min-width: 0;
          flex: 1 1 auto;
          overflow: hidden;
        }
        .qb-title {
          font-size: 13px;
          font-weight: 700;
          white-space: nowrap;
        }
        .plan-pill {
          font-size: 10.5px;
          font-weight: 600;
          padding: 2px 7px;
          border-radius: 999px;
          background: var(--bg-card);
          border: 1px solid var(--border-strong);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          max-width: 124px;
        }
        .demo-pill {
          font-size: 10.5px;
          font-weight: 700;
          padding: 2px 7px;
          border-radius: 999px;
          background: var(--c-warn-soft);
          color: var(--c-warn-text);
          border: 1px solid var(--c-warn-border);
          white-space: nowrap;
          flex-shrink: 0;
        }
        .qb-head-r {
          display: flex;
          align-items: center;
          gap: 4px;
          flex-shrink: 0;
        }
        .btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 3px;
          height: 26px;
          padding: 0 7px;
          border-radius: 8px;
          border: 1px solid var(--border);
          background: var(--bg-card);
          color: var(--fg);
          font: inherit;
          font-size: 11px;
          line-height: 1;
          white-space: nowrap;
          flex-shrink: 0;
          cursor: pointer;
        }
        .btn:hover { background: var(--bg-hover); border-color: var(--border-strong); }
        .btn.active { border-color: var(--c-safe); color: var(--c-safe-text); background: var(--c-safe-soft); }
        .btn.primary { background: var(--c-safe); border-color: var(--c-safe); color: #fff; font-weight: 600; }
        .btn.close { border-color: transparent; background: transparent; width: 26px; padding: 0; }

        .qb-scroll {
          flex: 1 1 auto;
          overflow: auto;
          padding: 13px 14px 14px;
          display: flex;
          flex-direction: column;
          gap: 11px;
        }

        /* Clean footer bar holding dedicated resize handle (never overlaps buttons) */
        .qb-resize-bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 4px 10px;
          border-top: 1px solid var(--border);
          background: var(--bg-board);
          font-size: 10.5px;
          color: var(--fg-muted);
          flex-shrink: 0;
        }
        .resize-grip {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          cursor: nwse-resize;
          padding: 2px 5px;
          border-radius: 5px;
          color: var(--fg-sec);
          white-space: nowrap;
        }
        .resize-grip:hover { background: var(--bg-hover); color: var(--fg); }

        /* Appearance Panel */
        .appear-card {
          background: var(--bg-card);
          border: 1px solid var(--border-strong);
          border-radius: 12px;
          padding: 12px 13px;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .ap-title { font-size: 12px; font-weight: 700; display: flex; justify-content: space-between; align-items: center; gap: 8px; }
        .ap-row { display: flex; flex-direction: column; gap: 5px; font-size: 11.5px; color: var(--fg-sec); }
        .ap-row-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
        .ap-row input[type="range"] { width: 100%; accent-color: var(--c-safe); cursor: pointer; margin: 0; }
        .lang-seg { display: grid; grid-template-columns: repeat(2, 1fr); gap: 5px; }
        .lang-opt {
          height: 27px;
          border-radius: 7px;
          border: 1px solid var(--border);
          background: var(--bg-subtle);
          color: var(--fg-sec);
          font: inherit;
          font-size: 11.5px;
          cursor: pointer;
        }
        .lang-opt.active {
          background: var(--c-safe);
          border-color: var(--c-safe);
          color: #fff;
          font-weight: 600;
        }
        .swatches { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
        .swatch {
          width: 22px;
          height: 22px;
          border-radius: 6px;
          border: 1.5px solid var(--border-strong);
          cursor: pointer;
          padding: 0;
        }
        .swatch.active { outline: 2px solid var(--c-safe); outline-offset: 1px; }
        .swatch-auto { background: linear-gradient(135deg, #edfbf3 50%, #181818 50%); }
        .color-pick {
          width: 28px;
          height: 22px;
          border: 1px solid var(--border-strong);
          border-radius: 6px;
          padding: 0;
          background: transparent;
          cursor: pointer;
        }

        /* 3 Meta cards: clean 2-line values so countdown never clips */
        .meta-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 7px; }
        .meta-card {
          background: var(--bg-card);
          border: 1px solid var(--border);
          border-radius: 10px;
          padding: 8px 9px;
          display: flex;
          flex-direction: column;
          gap: 2px;
          min-width: 0;
        }
        .meta-lbl { font-size: 10.5px; color: var(--fg-muted); white-space: nowrap; }
        .meta-val { font-size: 11.5px; font-weight: 700; line-height: 1.25; }
        .meta-sub { font-size: 10.5px; color: var(--fg-sec); line-height: 1.2; }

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
        .pills { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; justify-content: flex-end; }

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
        .win-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 6px; flex-wrap: wrap; }
        .win-title { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; white-space: nowrap; }
        .win-val { font-weight: 700; font-size: 12px; white-space: nowrap; }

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
          <span class="drag" id="drag" title="Drag to move freely">⋮⋮</span>
          <button class="trigger" id="trigger" type="button" title="Click to toggle Model Quota Board (5H / 7D)">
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
    let showAppearPanel = false;
    let lastServerLang = null;
    let langChangedAt = 0;
    let lastServerColorMode = null;
    let colorModeChangedAt = 0;

    function applyAppearanceTokens() {
      const hostDark = detectHostDark();
      const rgb = hexToRgb(prefs.customBg);
      const alpha = (prefs.bgOpacity / 100).toFixed(2);

      host.style.setProperty('--cap-scale', String(prefs.capsuleScale / 100));
      host.style.setProperty('--board-w', prefs.boardWidth + 'px');
      host.style.setProperty('--board-mh', prefs.boardMaxHeight + 'px');

      if (rgb) {
        const isLightBg = rgbLum(rgb.r, rgb.g, rgb.b) >= 145;
        const pillAlpha = Math.max(0.75, Math.min(0.98, prefs.bgOpacity / 100));
        const hoverDelta = isLightBg ? -12 : 16;
        const hr = Math.max(0, Math.min(255, Math.round(rgb.r + hoverDelta)));
        const hg = Math.max(0, Math.min(255, Math.round(rgb.g + hoverDelta)));
        const hb = Math.max(0, Math.min(255, Math.round(rgb.b + hoverDelta)));
        host.setAttribute('data-theme', isLightBg ? 'light' : 'dark');
        host.style.setProperty('--bg-board', 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',' + alpha + ')');
        host.style.setProperty('--bg-pill', 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',' + pillAlpha.toFixed(2) + ')');
        host.style.setProperty('--bg-pill-hover', 'rgba(' + hr + ',' + hg + ',' + hb + ',' + Math.min(1, pillAlpha + 0.04).toFixed(2) + ')');
        host.style.setProperty('--bg-card', shiftRgb(rgb.r, rgb.g, rgb.b, isLightBg ? 10 : 12));
        host.style.setProperty('--bg-subtle', shiftRgb(rgb.r, rgb.g, rgb.b, isLightBg ? -10 : 22));
      } else {
        host.setAttribute('data-theme', hostDark ? 'dark' : 'light');
        host.style.removeProperty('--bg-board');
        host.style.removeProperty('--bg-pill');
        host.style.removeProperty('--bg-pill-hover');
        host.style.removeProperty('--bg-card');
        host.style.removeProperty('--bg-subtle');
      }
    }

    function applyPositions() {
      const maxCapR = Math.max(12, window.innerWidth - 130);
      const maxCapT = Math.max(12, window.innerHeight - 44);
      const capR = clampNum(prefs.capsuleRight, 8, maxCapR, 156);
      const capT = clampNum(prefs.capsuleTop, 2, maxCapT, 5);
      host.style.right = capR + 'px';
      host.style.top = capT + 'px';

      const bW = Math.min(prefs.boardWidth, window.innerWidth - 24);
      const maxBR = Math.max(12, window.innerWidth - bW - 12);
      const maxBT = Math.max(12, window.innerHeight - 160);
      const bR = prefs.boardRight !== null ? clampNum(prefs.boardRight, 12, maxBR, 16) : clampNum(capR, 12, maxBR, 16);
      const bT = prefs.boardTop !== null ? clampNum(prefs.boardTop, 8, maxBT, 44) : clampNum(capT + Math.round(34 * (prefs.capsuleScale / 100)) + 4, 8, maxBT, 44);
      board.style.right = bR + 'px';
      board.style.top = bT + 'px';
    }

    applyAppearanceTokens();
    applyPositions();

    const themeObs = new MutationObserver(() => applyAppearanceTokens());
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] });

    const onWinResize = () => applyPositions();
    window.addEventListener('resize', onWinResize);

    // Free 2D drag for the capsule via ⋮⋮ handle
    drag.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startY = e.clientY;
      const startR = prefs.capsuleRight;
      const startT = prefs.capsuleTop;
      const onMove = (ev) => {
        prefs.capsuleRight = clampNum(startR - (ev.clientX - startX), 8, Math.max(12, window.innerWidth - 130), startR);
        prefs.capsuleTop = clampNum(startT + (ev.clientY - startY), 2, Math.max(12, window.innerHeight - 44), startT);
        // Re-align board under capsule when user moves the capsule
        prefs.boardRight = null;
        prefs.boardTop = null;
        applyPositions();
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
      if (board.classList.contains('open')) applyPositions();
    });

    const onOutsideClick = (e) => {
      if (!host.contains(e.target)) board.classList.remove('open');
    };
    document.addEventListener('click', onOutsideClick);

    function wireBoardDragAndResize() {
      // Drag board by its header
      const head = board.querySelector('.qb-head');
      if (head) {
        head.addEventListener('pointerdown', (e) => {
          if (e.target.closest('button')) return;
          e.preventDefault();
          const startX = e.clientX;
          const startY = e.clientY;
          const curR = parseFloat(board.style.right) || 16;
          const curT = parseFloat(board.style.top) || 44;
          const onMove = (ev) => {
            const bW = Math.min(prefs.boardWidth, window.innerWidth - 24);
            prefs.boardRight = clampNum(curR - (ev.clientX - startX), 12, Math.max(12, window.innerWidth - bW - 12), curR);
            prefs.boardTop = clampNum(curT + (ev.clientY - startY), 8, Math.max(12, window.innerHeight - 120), curT);
            applyPositions();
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

      // Dedicated bottom-right resize grip inside footer bar
      const grip = board.querySelector('#resize-grip');
      if (grip) {
        grip.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const startX = e.clientX;
          const startY = e.clientY;
          const startW = prefs.boardWidth;
          const startH = prefs.boardMaxHeight;
          const startR = parseFloat(board.style.right) || 16;
          const onMove = (ev) => {
            const dx = ev.clientX - startX;
            const dy = ev.clientY - startY;
            const nextW = clampNum(startW + dx, 380, 680, startW);
            const appliedDx = nextW - startW;
            prefs.boardWidth = nextW;
            prefs.boardRight = clampNum(startR - appliedDx, 12, Math.max(12, window.innerWidth - nextW - 12), startR);
            prefs.boardMaxHeight = clampNum(startH + dy, 420, 860, startH);
            applyAppearanceTokens();
            applyPositions();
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
    }

    function setLang(next) {
      const normalized = next === 'zh' ? 'zh' : 'en';
      prefs.lang = normalized;
      hasStoredLang = true;
      lastServerLang = normalized;
      langChangedAt = Date.now();
      savePrefs(prefs);
      if (currentPayload) {
        currentPayload = {
          ...currentPayload,
          settings: { ...(currentPayload.settings || {}), language: normalized }
        };
      }
      sendBridge({ type: 'setLang', lang: normalized });
      if (currentPayload) render(currentPayload, false);
    }

    function setColorMode(next) {
      const normalized = next === 'remaining' ? 'remaining' : 'pace';
      prefs.colorMode = normalized;
      hasStoredColorMode = true;
      lastServerColorMode = normalized;
      colorModeChangedAt = Date.now();
      savePrefs(prefs);
      if (currentPayload) {
        currentPayload = {
          ...currentPayload,
          settings: { ...(currentPayload.settings || {}), colorMode: normalized }
        };
      }
      sendBridge({ type: 'setColorMode', colorMode: normalized });
      if (currentPayload) render(currentPayload, false);
    }

    function render(data, fromServer = true) {
      currentPayload = data;
      const srvLang = data?.settings?.language;
      if (
        fromServer &&
        (srvLang === 'en' || srvLang === 'zh') &&
        srvLang !== lastServerLang &&
        Date.now() - langChangedAt > 2000
      ) {
        if (lastServerLang !== null || !hasStoredLang) {
          prefs.lang = srvLang;
          savePrefs(prefs);
        }
        lastServerLang = srvLang;
      }
      const srvColorMode = data?.settings?.colorMode;
      if (
        fromServer &&
        (srvColorMode === 'pace' || srvColorMode === 'remaining') &&
        srvColorMode !== lastServerColorMode &&
        Date.now() - colorModeChangedAt > 2000
      ) {
        if (lastServerColorMode !== null || !hasStoredColorMode) {
          prefs.colorMode = srvColorMode;
          savePrefs(prefs);
        }
        lastServerColorMode = srvColorMode;
      }

      const lang = prefs.lang === 'zh' ? 'zh' : 'en';
      const colorMode = prefs.colorMode === 'remaining' ? 'remaining' : 'pace';
      const t = I18N[lang];
      drag.title = t.dragTitle;
      trigger.title = t.triggerTitle;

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
        const overall = worstHealth(resolveHealth(primary.fiveHour, colorMode), resolveHealth(primary.weekly, colorMode));
        t5.textContent = '5h ' + (p5 ?? '--') + '%';
        t7.textContent = '7d ' + (p7 ?? '--') + '%';
        const frac = p5 != null ? Math.max(0, Math.min(1, p5 / 100)) : 0;
        topRingFg.setAttribute('class', 'ring-fg health-' + overall);
        topRingFg.setAttribute('stroke-dashoffset', (TOP_RING_C * (1 - frac)).toFixed(2));
      } else {
        t5.textContent = quota.status === 'auth_required' ? t.notSignedInShort : '5h --';
        t7.textContent = '7d --';
        topRingFg.setAttribute('class', 'ring-fg health-unknown');
        topRingFg.setAttribute('stroke-dashoffset', TOP_RING_C.toFixed(2));
      }

      const updatedIso = quota.updatedAt || data?.collectedAt;
      const updatedStr = fmtDateTime(updatedIso);
      const nextRefMs = data?.server?.nextQuotaRefreshAt ? Date.parse(data.server.nextQuotaRefreshAt) : null;
      const nextRefClock = nextRefMs ? fmtDateTime(new Date(nextRefMs).toISOString()).slice(6) : '--';
      const nextRefRemain = nextRefMs ? fmtInDuration(Math.max(0, nextRefMs - Date.now()), lang) : '';
      const resetClock = primary?.fiveHour?.resetAt ? fmtShortReset(primary.fiveHour.resetAt) : '--';
      const resetRemain = primary?.fiveHour?.resetAt ? fmtInDuration(primary.fiveHour.msUntilReset, lang) : '';

      const swatchesHtml = BG_PRESET_HEXES.map(
        (hex, idx) =>
          '<button type="button" class="swatch ' +
          (hex === '' ? 'swatch-auto ' : '') +
          (prefs.customBg.toLowerCase() === hex.toLowerCase() ? 'active' : '') +
          '" data-bg-hex="' +
          hex +
          '" title="' +
          esc(t.presets[idx] || hex) +
          '"' +
          (hex ? ' style="background:' + hex + '"' : '') +
          '></button>'
      ).join('');

      const appearHtml = showAppearPanel
        ? \`
          <div class="appear-card">
            <div class="ap-title">
              <span>\${esc(t.appearTitle)}</span>
              <button type="button" class="btn" data-act="reset-prefs">\${esc(t.resetBtn)}</button>
            </div>
            <div class="ap-row">
              <div class="ap-row-head"><span>\${esc(t.langLabel)}</span><span>\${lang === 'zh' ? '中文' : 'English'}</span></div>
              <div class="lang-seg">
                <button type="button" class="lang-opt \${lang === 'en' ? 'active' : ''}" data-set-lang="en">English</button>
                <button type="button" class="lang-opt \${lang === 'zh' ? 'active' : ''}" data-set-lang="zh">中文</button>
              </div>
            </div>
            <div class="ap-row">
              <div class="ap-row-head"><span>\${esc(t.colorModeLabel)}</span><span>\${esc(colorMode === 'remaining' ? t.colorModeRemainingHint : t.colorModePaceHint)}</span></div>
              <div class="lang-seg">
                <button type="button" class="lang-opt \${colorMode === 'pace' ? 'active' : ''}" data-set-color-mode="pace">\${esc(t.colorModePace)}</button>
                <button type="button" class="lang-opt \${colorMode === 'remaining' ? 'active' : ''}" data-set-color-mode="remaining">\${esc(t.colorModeRemaining)}</button>
              </div>
            </div>
            <div class="ap-row">
              <div class="ap-row-head"><span>\${esc(t.bgColorLabel)}</span><span>\${esc(prefs.customBg || t.followHost)}</span></div>
              <div class="swatches">
                \${swatchesHtml}
                <input type="color" class="color-pick" id="in-bg-color" value="\${prefs.customBg || (detectHostDark() ? '#181818' : '#edfbf3')}" title="\${esc(t.customColorTitle)}"/>
              </div>
            </div>
            <div class="ap-row">
              <div class="ap-row-head"><span>\${esc(t.opacityLabel)}</span><span id="lbl-op">\${prefs.bgOpacity}%</span></div>
              <input type="range" id="in-op" min="65" max="100" step="1" value="\${prefs.bgOpacity}"/>
            </div>
            <div class="ap-row">
              <div class="ap-row-head"><span>\${esc(t.capsuleScaleLabel)}</span><span id="lbl-cs">\${prefs.capsuleScale}%</span></div>
              <input type="range" id="in-cs" min="80" max="135" step="5" value="\${prefs.capsuleScale}"/>
            </div>
            <div class="ap-row">
              <div class="ap-row-head"><span>\${esc(t.boardWidthLabel)}</span><span id="lbl-bw">\${prefs.boardWidth}px</span></div>
              <input type="range" id="in-bw" min="380" max="680" step="10" value="\${prefs.boardWidth}"/>
            </div>
            <div class="ap-row">
              <div class="ap-row-head"><span>\${esc(t.boardHeightLabel)}</span><span id="lbl-bh">\${prefs.boardMaxHeight}px</span></div>
              <input type="range" id="in-bh" min="420" max="860" step="10" value="\${prefs.boardMaxHeight}"/>
            </div>
          </div>
        \`
        : '';

      const authHtml =
        quota.status !== 'ok'
          ? '<div class="auth-box">' +
            '<div>' + esc(getStatusMsg(quota, lang, t)) + '</div>' +
            '<div class="auth-acts">' +
            (quota.status === 'auth_required' ? '<button class="btn" type="button" data-act="copy-login">' + esc(t.copyLogin) + '</button>' : '') +
            '<button class="btn primary" type="button" data-act="recheck">' + esc(t.recheckBtn) + '</button>' +
            '<button class="btn" type="button" data-act="toggle-demo">' + esc(quota.isDemo ? t.exitDemo : t.demoPreview) + '</button>' +
            '</div></div>'
          : '';

      let primaryHtml = '';
      if (primary) {
        const w7 = primary.weekly || {};
        const w5 = primary.fiveHour || {};
        const h7 = resolveHealth(w7, colorMode);
        const h5 = resolveHealth(w5, colorMode);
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
                <div class="pool-kicker">\${esc(t.activeModelKicker)}</div>
                <div class="pool-model">\${esc(activeModelName)}</div>
                <div class="pool-name">\${esc(primary.name)}</div>
              </div>
              <div class="pills">
                <span class="h-pill health-\${primary.available ? 'safe' : 'danger'}">\${esc(primary.available ? t.available : t.exhausted)}</span>
                <span class="h-pill health-\${overall}">\${esc(t.pacePrefix)} · \${esc(getPaceText(w5, lang))}</span>
              </div>
            </div>
            \${primary.notice ? '<div class="notice-box">Notice: ' + esc(primary.notice) + '</div>' : ''}

            <div class="win-blk">
              <div class="win-head">
                <span class="win-title">\${miniRingSvg(w7.remainingPct, h7)} \${esc(t.weeklyQuota)}</span>
                <span class="win-val">\${w7.remainingPct ?? '--'}% · \${fmtShortReset(w7.resetAt)} (\${fmtCountdown(w7.msUntilReset, lang)})</span>
              </div>
              \${segBarHtml(w7.remainingPct, w7.timeRemainingPct, h7, t.timeMarkerPrefix)}
              <div class="win-foot">
                <span>\${esc(fmtResetFooter(w7.msUntilReset, w7.timeRemainingPct, lang))}</span>
                <span class="h-pill health-\${h7}">\${esc(getPaceText(w7, lang))}</span>
              </div>
            </div>

            <div class="win-blk">
              <div class="win-head">
                <span class="win-title">\${miniRingSvg(w5.remainingPct, h5)} \${esc(t.fiveHourQuota)}</span>
                <span class="win-val">\${w5.remainingPct ?? '--'}% · \${fmtShortReset(w5.resetAt)} (\${fmtCountdown(w5.msUntilReset, lang)})</span>
              </div>
              \${segBarHtml(w5.remainingPct, w5.timeRemainingPct, h5, t.timeMarkerPrefix)}
              <div class="win-foot">
                <span>\${esc(fmtResetFooter(w5.msUntilReset, w5.timeRemainingPct, lang))}</span>
                <span class="h-pill health-\${h5}">\${esc(getPaceText(w5, lang))}</span>
              </div>
            </div>

            \${chipsHtml ? '<div class="chips">' + chipsHtml + '</div>' : ''}
          </div>
        \`;
      }

      const othersHtml =
        others.length > 0
          ? '<div class="sec-head"><span>' + esc(t.otherPoolsTitle) + '</span><small>' + esc(t.otherPoolsHint) + '</small></div>' +
            others
              .map((pool) => {
                const p7 = pool.weekly?.remainingPct ?? 0;
                const p5 = pool.fiveHour?.remainingPct ?? 0;
                const h7 = resolveHealth(pool.weekly, colorMode);
                const h5 = resolveHealth(pool.fiveHour, colorMode);
                const ov = worstHealth(h5, h7);
                const mChips = (pool.models || [])
                  .map((m) => '<span class="chip">' + esc(typeof m === 'string' ? m : m.name) + '</span>')
                  .join('');
                return \`
                  <details class="other-pool">
                    <summary>
                      <div class="other-top">
                        <strong>\${esc(pool.name)}</strong>
                        <span class="h-pill health-\${ov}">\${esc(pool.available ? t.available : t.exhausted)} · \${p5}% ▸ \${esc(t.expandLabel)}</span>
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
        <div class="qb-head" title="\${esc(t.dragHeadTitle)}">
          <div class="qb-head-l">
            <span>◔</span>
            <span class="qb-title">\${esc(t.boardTitle)}</span>
            <span class="plan-pill">\${esc(quota.planName || (quota.status === 'auth_required' ? t.notSignedInBadge : 'T3 Code'))}</span>
            \${quota.isDemo ? '<span class="demo-pill">' + esc(t.demoPill) + '</span>' : ''}
          </div>
          <div class="qb-head-r">
            <button type="button" class="btn" data-act="toggle-lang" title="\${esc(t.langSwitchTitle)}">\${esc(t.langSwitchBtn)}</button>
            <button type="button" class="btn \${showAppearPanel ? 'active' : ''}" data-act="toggle-appear">\${esc(t.appearBtn)}</button>
            <button type="button" class="btn" data-act="refresh">\${esc(t.refreshBtn)}</button>
            <button type="button" class="btn close" data-act="close" aria-label="\${esc(t.closeAria)}">✕</button>
          </div>
        </div>
        <div class="qb-scroll">
          \${appearHtml}
          <div class="meta-grid">
            <div class="meta-card">
              <span class="meta-lbl">\${esc(t.metaUpdated)}</span>
              <strong class="meta-val">\${esc(updatedStr.slice(0, 5))}</strong>
              <span class="meta-sub">\${esc(updatedStr.slice(6) || '--')}</span>
            </div>
            <div class="meta-card">
              <span class="meta-lbl">\${esc(t.metaNextRefresh)}</span>
              <strong class="meta-val">\${esc(nextRefClock)}</strong>
              <span class="meta-sub">\${esc(nextRefRemain || '--')}</span>
            </div>
            <div class="meta-card">
              <span class="meta-lbl">\${esc(t.metaActiveReset)}</span>
              <strong class="meta-val">\${esc(resetClock)}</strong>
              <span class="meta-sub">\${esc(resetRemain || '--')}</span>
            </div>
          </div>
          \${authHtml}
          \${primaryHtml}
          \${othersHtml}
        </div>
        <div class="qb-resize-bar">
          <span>\${esc(t.footerMoveHint)}</span>
          <span class="resize-grip" id="resize-grip" title="\${esc(t.resizeTitle)}">\${esc(t.resizeLabel)}</span>
        </div>
      \`;

      board.querySelectorAll('[data-act]').forEach((b) => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          const act = b.dataset.act;
          if (act === 'close') board.classList.remove('open');
          else if (act === 'toggle-lang') {
            setLang(lang === 'en' ? 'zh' : 'en');
          } else if (act === 'toggle-appear') {
            showAppearPanel = !showAppearPanel;
            render(currentPayload, false);
          } else if (act === 'reset-prefs') {
            const keepLang = prefs.lang;
            const keepColorMode = prefs.colorMode;
            prefs = { ...DEFAULT_PREFS, lang: keepLang, colorMode: keepColorMode };
            savePrefs(prefs);
            applyAppearanceTokens();
            applyPositions();
            render(currentPayload, false);
          } else if (act === 'copy-login') {
            navigator.clipboard?.writeText('agy login').catch(() => {});
            b.textContent = t.copied;
            setTimeout(() => { b.textContent = t.copyLogin; }, 1500);
          } else if (act === 'refresh') {
            b.textContent = t.refreshingBtn;
            sendBridge({ type: 'refresh' });
          } else if (act === 'recheck') sendBridge({ type: 'recheck' });
          else if (act === 'toggle-demo') sendBridge({ type: 'toggleDemo' });
        });
      });

      board.querySelectorAll('[data-set-lang]').forEach((b) => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          setLang(b.dataset.setLang);
        });
      });

      board.querySelectorAll('[data-set-color-mode]').forEach((b) => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          setColorMode(b.dataset.setColorMode);
        });
      });

      board.querySelectorAll('[data-bg-hex]').forEach((b) => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          prefs.customBg = b.dataset.bgHex;
          savePrefs(prefs);
          applyAppearanceTokens();
          render(currentPayload, false);
        });
      });

      const colorIn = board.querySelector('#in-bg-color');
      colorIn?.addEventListener('input', (e) => {
        prefs.customBg = e.target.value;
        savePrefs(prefs);
        applyAppearanceTokens();
      });

      const bindRange = (id, lblId, key, unit, reposition) => {
        const el = board.querySelector(id);
        const lbl = board.querySelector(lblId);
        if (!el) return;
        el.addEventListener('input', () => {
          prefs[key] = Number(el.value);
          if (lbl) lbl.textContent = prefs[key] + unit;
          applyAppearanceTokens();
          if (reposition) applyPositions();
        });
        el.addEventListener('change', () => savePrefs(prefs));
      };
      bindRange('#in-op', '#lbl-op', 'bgOpacity', '%', false);
      bindRange('#in-cs', '#lbl-cs', 'capsuleScale', '%', true);
      bindRange('#in-bw', '#lbl-bw', 'boardWidth', 'px', true);
      bindRange('#in-bh', '#lbl-bh', 'boardMaxHeight', 'px', false);

      wireBoardDragAndResize();
      applyPositions();
    }

    const timer = setInterval(() => {
      if (currentPayload) render(currentPayload, false);
    }, 15_000);

    window.__T3QP_HUD__ = {
      version: VERSION,
      update: (data) => render(data, true),
      destroy() {
        clearInterval(timer);
        themeObs.disconnect();
        window.removeEventListener('resize', onWinResize);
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
