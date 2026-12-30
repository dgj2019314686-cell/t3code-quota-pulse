if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
  import('https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js').catch(() => {});
}
if (!('commandForElement' in HTMLButtonElement.prototype)) {
  import('https://esm.run/invokers-polyfill').catch(() => {});
}

const TOP_RING_C = 2 * Math.PI * 8.5;
const MINI_RING_C = 2 * Math.PI * 6.4;
const LANG_KEY = 't3qp-lang';
const COLOR_MODE_KEY = 't3qp-color-mode';
const params = new URLSearchParams(window.location.search);

const I18N = {
  en: {
    pageTitle: 'Model Quota Board · T3 Quota Pulse',
    boardTitle: 'Model Quota Board',
    checking: 'Checking',
    demoBadge: 'Demo Preview',
    capsuleTitle: '5H / 7D Quota Ring (click to expand in mini-bar mode)',
    langSwitchBtn: '中文',
    langSwitchTitle: 'Switch to Chinese (中文)',
    modeBarTitle: 'Toggle Mini Bar Mode (Shortcut M)',
    modeMiniBar: 'Mini Bar',
    modeFullBoard: 'Full Board',
    refreshBtn: '↻ Refresh',
    refreshTitle: 'Refresh now (Shortcut R)',
    themeTitle: 'Switch Theme (System / Light / Dark)',
    themeAria: 'Switch Theme',
    settingsTitle: 'Refresh, Language & Diagnostics',
    settingsAria: 'Open Settings',
    popoverAria: 'Model Quota Board Popover',
    closeAria: 'Close',
    settingsHeading: 'Settings & Data Source',
    languageLabel: 'Language / 界面语言',
    colorModeLabel: 'Color Rule (Green / Yellow / Red)',
    colorModePace: 'Burn Pace',
    colorModeRemaining: 'Remaining (70% / 40%)',
    refreshIntervalLabel: 'Auto-refresh interval (seconds, minimum 120s to avoid rate limits)',
    agyDirLabelHtml: 'Custom <code>ANTIGRAVITY_DATA_DIR</code> (leave blank for global agy login)',
    agyDirPlaceholder: 'Usually blank; run `agy login` in terminal',
    demoCheckLabel: 'Enable Demo Preview (try the board & 3-tier health colors before signing in)',
    customBgLabel: 'Custom board background color (blank follows Light Mint / Dark theme)',
    preset0: 'Follow Theme',
    preset1: 'Mint Light',
    preset2: 'Pure White',
    preset3: 'Ice Blue',
    preset4: 'Charcoal',
    preset5: 'Deep Navy',
    customColorTitle: 'Pick any color',
    boardWidthLabel: 'Board Width',
    capsuleScaleLabel: 'Header Pill Scale',
    themeLabel: 'Appearance Theme',
    themeSystem: 'System',
    themeLight: 'Light Mint',
    themeDark: 'Dark Slate',
    diagSummaryHtml: 'Inspect raw <code>agy usage --json</code> output',
    cancelBtn: 'Cancel',
    saveRefreshBtn: 'Save & Refresh',
    notSignedInShort: 'Sign in',
    notSignedInBadge: 'agy not signed in',
    authFallback: 'Run `agy login` in your terminal to sign in.',
    copyLogin: 'Copy agy login',
    recheckBtn: 'Signed in, Refresh',
    exitDemo: 'Exit Demo Preview',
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
    legendTitle: 'Health Color Legend',
    legendSafe: 'Healthy',
    legendWarn: 'Warning',
    legendDanger: 'Danger',
    legendRemainingSafe: '70–100%',
    legendRemainingWarn: '40–69%',
    legendRemainingDanger: '0–39%',
    metaUpdated: 'Last Updated',
    metaNextRefresh: 'Next Auto-Refresh',
    metaActiveReset: 'Active Quota Reset',
    timeMarkerPrefix: 'Time remaining marker ',
    refreshingParen: 'syncing',
    diagStatusLabel: 'Status',
    toastCopied: 'Copied: agy login',
    toastRechecked: 'Re-checked official agy status',
    toastDemoOn: 'Demo preview enabled',
    toastDemoOff: 'Switched back to live data',
    toastRefreshed: 'Refreshed',
    toastRefreshFailed: 'Refresh failed: ',
    toastSaved: 'Settings saved',
    toastLangSwitched: 'Language set to English',
    toastColorModePace: 'Color rule: Burn pace',
    toastColorModeRemaining: 'Color rule: Remaining quota (70% / 40%)'
  },
  zh: {
    pageTitle: '模型额度看板 · T3 Quota Pulse',
    boardTitle: '模型额度看板',
    checking: '检测中',
    demoBadge: '演示预览',
    capsuleTitle: '5H / 7D 额度环（迷你条模式下点击展开）',
    langSwitchBtn: 'EN',
    langSwitchTitle: 'Switch to English',
    modeBarTitle: '切换迷你条模式 (快捷键 M)',
    modeMiniBar: '迷你条',
    modeFullBoard: '完整看板',
    refreshBtn: '↻ 刷新',
    refreshTitle: '立即刷新 (快捷键 R)',
    themeTitle: '切换主题（跟随系统 / 浅色 / 深色）',
    themeAria: '切换主题',
    settingsTitle: '刷新、语言与原始诊断',
    settingsAria: '打开设置',
    popoverAria: '模型额度看板弹层',
    closeAria: '关闭',
    settingsHeading: '刷新与数据源设置',
    languageLabel: '界面语言 / Language',
    colorModeLabel: '颜色分级规则（绿 / 黄 / 红）',
    colorModePace: '按使用速度',
    colorModeRemaining: '按剩余额度（70% / 40%）',
    refreshIntervalLabel: '低频自动刷新间隔（秒，最低 120 秒防高频轮询风控）',
    agyDirLabelHtml: '自定义 <code>ANTIGRAVITY_DATA_DIR</code>（留空使用全局 agy 登录态）',
    agyDirPlaceholder: '一般留空，直接在终端执行 agy login',
    demoCheckLabel: '开启演示预览模式（未登录 agy 时体验看板样式与绿/橙/红状态）',
    customBgLabel: '自定义看板背景颜色（留空跟随浅色薄荷 / 暗灰深色）',
    preset0: '默认跟随主题',
    preset1: '薄荷浅绿',
    preset2: '纯净白',
    preset3: '冰蓝浅',
    preset4: '暗灰',
    preset5: '深海蓝',
    customColorTitle: '自选任意背景色',
    boardWidthLabel: '看板宽度',
    capsuleScaleLabel: '顶栏胶囊缩放',
    themeLabel: '外观主题',
    themeSystem: '跟随系统',
    themeLight: '浅色薄荷',
    themeDark: '暗灰深色',
    diagSummaryHtml: '查看官方 <code>agy usage --json</code> 原始返回',
    cancelBtn: '取消',
    saveRefreshBtn: '保存并刷新',
    notSignedInShort: '需登录',
    notSignedInBadge: 'agy 未登录',
    authFallback: '请在终端运行 agy login 完成登录。',
    copyLogin: '复制 agy login',
    recheckBtn: '我已登录，立即刷新',
    exitDemo: '退出演示预览',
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
    legendTitle: '健康色说明',
    legendSafe: '安全',
    legendWarn: '轻微不健康',
    legendDanger: '危险',
    legendRemainingSafe: '70–100%',
    legendRemainingWarn: '40–69%',
    legendRemainingDanger: '0–39%',
    metaUpdated: '数据更新时间',
    metaNextRefresh: '下次自动刷新',
    metaActiveReset: '当前额度重置',
    timeMarkerPrefix: '剩余时间位置 ',
    refreshingParen: '刷新中',
    diagStatusLabel: '状态',
    toastCopied: '已复制: agy login',
    toastRechecked: '已重新检测官方 agy 状态',
    toastDemoOn: '已开启演示预览',
    toastDemoOff: '已切回真实数据',
    toastRefreshed: '已刷新',
    toastRefreshFailed: '刷新失败: ',
    toastSaved: '设置已保存',
    toastLangSwitched: '已切换为中文',
    toastColorModePace: '已切换为：按使用速度区分颜色',
    toastColorModeRemaining: '已切换为：按剩余额度（70% / 40%）区分颜色'
  }
};

function getStoredLang() {
  try {
    const v = localStorage.getItem(LANG_KEY);
    return v === 'zh' ? 'zh' : v === 'en' ? 'en' : null;
  } catch {
    return null;
  }
}

function getStoredColorMode() {
  try {
    const v = localStorage.getItem(COLOR_MODE_KEY);
    return v === 'remaining' ? 'remaining' : v === 'pace' ? 'pace' : null;
  } catch {
    return null;
  }
}

const initialStoredLang = getStoredLang();
const initialStoredColorMode = getStoredColorMode();
const state = {
  lang: initialStoredLang || 'en',
  hasStoredLang: initialStoredLang !== null,
  lastServerLang: null,
  langChangedAt: 0,
  colorMode: initialStoredColorMode || 'pace',
  hasStoredColorMode: initialStoredColorMode !== null,
  lastServerColorMode: null,
  colorModeChangedAt: 0,
  data: null,
  nextRefreshMs: null,
  barMode: params.get('mode') === 'bar',
  embedMode: params.get('embed') === '1'
};

if (state.barMode) document.body.classList.add('mode-bar');
if (state.embedMode) document.body.classList.add('mode-embed');

function T() {
  return I18N[state.lang === 'zh' ? 'zh' : 'en'];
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
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function fmtShortReset(iso) {
  if (!iso) return '--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--';
  const p = (x) => String(x).padStart(2, '0');
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function fmtCountdown(ms, lang = state.lang) {
  if (ms === null || ms === undefined || !Number.isFinite(Number(ms))) return '--';
  const sec = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (lang === 'zh') {
    if (d > 0) return `${d}天${h}小时`;
    if (h > 0) return `${h}小时${m}分`;
    if (m > 0) return `${m}分${s}秒`;
    return `${s}秒`;
  }
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function fmtResetFooter(ms, timePct, lang = state.lang) {
  const cd = fmtCountdown(ms, lang);
  const tp = timePct ?? '--';
  return lang === 'zh'
    ? `${cd}后重置 · 剩余时间 ${tp}%`
    : `Resets in ${cd} · ${tp}% time left`;
}

function getPaceText(win, lang = state.lang) {
  if (!win) return '--';
  if (lang === 'zh') return win.paceLabelZh || win.paceLabel || '--';
  return win.paceLabelEn || win.paceLabel || '--';
}

function getStatusMsg(quota, lang = state.lang) {
  const t = I18N[lang === 'zh' ? 'zh' : 'en'];
  if (!quota) return t.authFallback;
  if (lang === 'zh') return quota.statusMessageZh || quota.statusMessage || t.authFallback;
  return quota.statusMessage || t.authFallback;
}

function resolveHealth(win, colorMode = state.colorMode) {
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

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('is-show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-show'), 2000);
}

function applyLangDom() {
  const t = T();
  document.documentElement.lang = state.lang === 'zh' ? 'zh-CN' : 'en';
  document.title = t.pageTitle;

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (key && t[key] !== undefined) el.textContent = t[key];
  });
  document.querySelectorAll('[data-i18n-html]').forEach((el) => {
    const key = el.dataset.i18nHtml;
    if (key && t[key] !== undefined) el.innerHTML = t[key];
  });
  document.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const key = el.dataset.i18nTitle;
    if (key && t[key] !== undefined) el.title = t[key];
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const key = el.dataset.i18nPlaceholder;
    if (key && t[key] !== undefined) el.placeholder = t[key];
  });
  document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    const key = el.dataset.i18nAria;
    if (key && t[key] !== undefined) el.setAttribute('aria-label', t[key]);
  });

  const btnLang = document.getElementById('btn-lang');
  if (btnLang) {
    btnLang.textContent = t.langSwitchBtn;
    btnLang.title = t.langSwitchTitle;
  }
  const modeLbl = document.getElementById('label-mode-bar');
  if (modeLbl) modeLbl.textContent = state.barMode ? t.modeFullBoard : t.modeMiniBar;

  document.querySelectorAll('[data-lang-set]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.langSet === state.lang);
  });
  document.querySelectorAll('[data-color-mode-set]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.colorModeSet === state.colorMode);
  });

  if (!state.data) {
    const badge = document.getElementById('top-plan-badge');
    if (badge) badge.textContent = t.checking;
  }
}

async function setLanguage(next, { syncServer = true, notify = false } = {}) {
  const normalized = next === 'zh' ? 'zh' : 'en';
  state.lang = normalized;
  state.hasStoredLang = true;
  state.lastServerLang = normalized;
  state.langChangedAt = Date.now();
  try { localStorage.setItem(LANG_KEY, normalized); } catch {}
  if (state.data) {
    state.data = {
      ...state.data,
      settings: { ...(state.data.settings || {}), language: normalized }
    };
  }
  applyLangDom();
  if (state.data) renderAll(state.data, { fromServer: false });
  if (notify) showToast(T().toastLangSwitched);
  if (syncServer) {
    try {
      await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language: normalized })
      });
    } catch {}
  }
}

async function setColorMode(next, { syncServer = true, notify = false } = {}) {
  const normalized = next === 'remaining' ? 'remaining' : 'pace';
  state.colorMode = normalized;
  state.hasStoredColorMode = true;
  state.lastServerColorMode = normalized;
  state.colorModeChangedAt = Date.now();
  try { localStorage.setItem(COLOR_MODE_KEY, normalized); } catch {}
  if (state.data) {
    state.data = {
      ...state.data,
      settings: { ...(state.data.settings || {}), colorMode: normalized }
    };
  }
  applyLangDom();
  if (state.data) renderAll(state.data, { fromServer: false });
  if (notify) {
    showToast(normalized === 'remaining' ? T().toastColorModeRemaining : T().toastColorModePace);
  }
  if (syncServer) {
    try {
      await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ colorMode: normalized })
      });
    } catch {}
  }
}

// Theme sync
const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
function getStoredTheme() {
  try {
    const v = localStorage.getItem('t3qp-color-scheme');
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}
function applyTheme(mode) {
  if (colorSchemeMeta) colorSchemeMeta.content = mode === 'light' || mode === 'dark' ? mode : 'light dark';
  try {
    if (mode === 'light' || mode === 'dark') localStorage.setItem('t3qp-color-scheme', mode);
    else localStorage.removeItem('t3qp-color-scheme');
  } catch {}
  document.getElementById('theme-glyph').textContent = mode === 'light' ? '☀' : mode === 'dark' ? '☾' : '◐';
  document.querySelectorAll('[data-theme-set]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.themeSet === mode);
  });
}
window.addEventListener('storage', (e) => {
  if (e.key === 't3qp-color-scheme') applyTheme(getStoredTheme());
  if (e.key === LANG_KEY) {
    const next = getStoredLang() || 'en';
    state.lang = next;
    state.lastServerLang = next;
    applyLangDom();
    if (state.data) renderAll(state.data, { fromServer: false });
  }
  if (e.key === COLOR_MODE_KEY) {
    const next = getStoredColorMode() || 'pace';
    state.colorMode = next;
    state.lastServerColorMode = next;
    applyLangDom();
    if (state.data) renderAll(state.data, { fromServer: false });
  }
});

// Web UI custom background color & sizing
const WEB_APPEAR_KEY = 't3qp-web-appear-v1';
function loadWebAppear() {
  try {
    const raw = localStorage.getItem(WEB_APPEAR_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return {
        bg: typeof p.bg === 'string' && /^#[0-9a-f]{6}$/i.test(p.bg) ? p.bg : '',
        width: Math.max(380, Math.min(760, Number(p.width) || 500)),
        scale: Math.max(80, Math.min(135, Number(p.scale) || 100))
      };
    }
  } catch {}
  return { bg: '', width: 500, scale: 100 };
}
let webAppear = loadWebAppear();
function applyWebAppear() {
  const root = document.documentElement;
  root.style.setProperty('--web-board-w', `${webAppear.width}px`);
  root.style.setProperty('--web-cap-scale', String(webAppear.scale / 100));
  if (webAppear.bg) {
    const m = webAppear.bg.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
    if (m) {
      const r = parseInt(m[1], 16);
      const g = parseInt(m[2], 16);
      const b = parseInt(m[3], 16);
      const isLight = 0.2126 * r + 0.7152 * g + 0.0722 * b >= 145;
      const shift = (d) => `rgb(${Math.max(0, Math.min(255, r + d))},${Math.max(0, Math.min(255, g + d))},${Math.max(0, Math.min(255, b + d))})`;
      if (colorSchemeMeta) colorSchemeMeta.content = isLight ? 'light' : 'dark';
      root.style.setProperty('--bg-page', webAppear.bg);
      root.style.setProperty('--bg-board', webAppear.bg);
      root.style.setProperty('--bg-topbar', shift(isLight ? -8 : 8));
      root.style.setProperty('--bg-card', shift(isLight ? 10 : 12));
      root.style.setProperty('--bg-subtle', shift(isLight ? -10 : 22));
    }
  } else {
    root.style.removeProperty('--bg-page');
    root.style.removeProperty('--bg-board');
    root.style.removeProperty('--bg-topbar');
    root.style.removeProperty('--bg-card');
    root.style.removeProperty('--bg-subtle');
    applyTheme(getStoredTheme());
  }
  const lblW = document.getElementById('lbl-web-w');
  const lblS = document.getElementById('lbl-web-scale');
  const inW = document.getElementById('input-web-w');
  const inS = document.getElementById('input-web-scale');
  const inC = document.getElementById('input-web-bg-color');
  if (lblW) lblW.textContent = `${webAppear.width}px`;
  if (lblS) lblS.textContent = `${webAppear.scale}%`;
  if (inW) inW.value = String(webAppear.width);
  if (inS) inS.value = String(webAppear.scale);
  if (inC && webAppear.bg) inC.value = webAppear.bg;
  document.querySelectorAll('[data-web-bg]').forEach((b) => {
    b.classList.toggle('active', b.dataset.webBg.toLowerCase() === webAppear.bg.toLowerCase());
  });
}
function saveWebAppear() {
  try { localStorage.setItem(WEB_APPEAR_KEY, JSON.stringify(webAppear)); } catch {}
}

// Top-layer helpers
let supportsDisplayTransition;
function canTransitionDisplay() {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) return false;
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransition;
}
function supportsTopLayerExit() {
  return Boolean(window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay());
}
async function closeTopLayer(el, isDialog, returnFocus) {
  if (!el) return;
  if (!supportsTopLayerExit()) {
    el.setAttribute('data-closing', '');
    const anims = el.getAnimations?.({ subtree: true }) || [];
    if (anims.length > 0) {
      await Promise.race([
        Promise.allSettled(anims.map((a) => a.finished)),
        new Promise((r) => setTimeout(r, 350))
      ]);
    }
    el.removeAttribute('data-closing');
  }
  if (isDialog) el.close?.();
  else el.hidePopover?.();
  returnFocus?.focus?.();
}

const barPopover = document.getElementById('bar-popover');
const hudCapsuleBtn = document.getElementById('btn-hud-capsule');
const settingsDialog = document.getElementById('settings-dialog');
const settingsTriggerBtn = document.getElementById('btn-settings');

barPopover?.addEventListener('toggle', (e) => {
  hudCapsuleBtn?.setAttribute('aria-expanded', String(e.newState === 'open'));
});
document.getElementById('btn-pop-close')?.addEventListener('click', (e) => {
  if (!supportsTopLayerExit()) {
    e.preventDefault();
    closeTopLayer(barPopover, false, hudCapsuleBtn);
  } else {
    requestAnimationFrame(() => hudCapsuleBtn?.focus?.());
  }
});
settingsDialog?.addEventListener('cancel', (e) => {
  if (!supportsTopLayerExit()) {
    e.preventDefault();
    closeTopLayer(settingsDialog, true, settingsTriggerBtn);
  }
});
settingsDialog?.addEventListener('click', (e) => {
  if (e.target === settingsDialog) closeTopLayer(settingsDialog, true, settingsTriggerBtn);
});
if (!('commandForElement' in HTMLButtonElement.prototype)) {
  hudCapsuleBtn?.addEventListener('click', () => barPopover?.togglePopover?.());
  settingsTriggerBtn?.addEventListener('click', () => settingsDialog?.showModal?.());
  document.getElementById('btn-dialog-close')?.addEventListener('click', () =>
    closeTopLayer(settingsDialog, true, settingsTriggerBtn)
  );
}

// ACV Renderers
function miniRingSvg(pct, health) {
  const f = pct == null ? 0 : Math.max(0, Math.min(1, pct / 100));
  const off = (MINI_RING_C * (1 - f)).toFixed(2);
  return `
    <svg class="mini-ring" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
      <circle class="ring-tr" cx="8" cy="8" r="6.4" />
      <circle class="ring-fg health-${health}" cx="8" cy="8" r="6.4" stroke-dasharray="${MINI_RING_C.toFixed(2)}" stroke-dashoffset="${off}" />
    </svg>
  `;
}

function segBarHtml(pct, timePct, health) {
  const t = T();
  const v = pct == null ? 0 : Math.max(0, Math.min(100, pct));
  let cells = '';
  for (let i = 0; i < 20; i += 1) {
    const fill = Math.max(0, Math.min(100, ((v - i * 5) / 5) * 100));
    cells += `<div class="seg-cell">${fill > 0 ? `<div class="seg-fill health-${health}" style="width:${fill}%"></div>` : ''}</div>`;
  }
  const tPct = timePct == null ? null : Math.max(0, Math.min(100, timePct));
  return `
    <div class="seg-bar">${cells}</div>
    <div class="pace-rail">
      <div class="pace-rail-fill health-${health}" style="width:${v}%"></div>
      ${tPct !== null ? `<div class="pace-marker" style="left:${tPct}%" title="${esc(t.timeMarkerPrefix)}${tPct}%"></div>` : ''}
    </div>
  `;
}

function buildBoardMarkup(data) {
  const t = T();
  const quota = data?.quota || {};
  const pools = Array.isArray(quota.pools) ? quota.pools : [];
  const primary = pools[0] || null;
  const others = pools.slice(1);
  const activeModelName = data?.activeModel?.modelDisplayName || primary?.models?.[0]?.name || 'Antigravity';

  const resetText = primary?.fiveHour?.resetAt
    ? `${fmtShortReset(primary.fiveHour.resetAt)} (${fmtCountdown(primary.fiveHour.msUntilReset)})`
    : '--';

  const authHtml =
    quota.status !== 'ok'
      ? `
        <div class="auth-box">
          <div>${esc(getStatusMsg(quota))}</div>
          <div class="auth-acts">
            ${quota.status === 'auth_required' ? `<button type="button" class="tb-btn" data-act="copy-login">${esc(t.copyLogin)}</button>` : ''}
            <button type="button" class="tb-btn primary" data-act="recheck">${esc(t.recheckBtn)}</button>
            <button type="button" class="tb-btn" data-act="toggle-demo">${esc(quota.isDemo ? t.exitDemo : t.demoPreview)}</button>
          </div>
        </div>
      `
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
        const isCur = activeLower && name && activeLower.includes(name.toLowerCase().replace(/^gemini\s+/, ''));
        return `
          <span class="chip ${isCur ? 'cur' : ''}">
            <span>${esc(name)}</span>
            ${m.efforts ? `<span class="chip-eff">(${esc(m.efforts)})</span>` : ''}
            ${m.badge ? `<span class="chip-tag">${esc(m.badge)}</span>` : ''}
          </span>
        `;
      })
      .join('');

    primaryHtml = `
      <div class="pool-card">
        <div class="pool-top">
          <div>
            <div class="pool-kicker">${esc(t.activeModelKicker)}</div>
            <div class="pool-model">${esc(activeModelName)}</div>
            <div class="pool-name">${esc(primary.name)}</div>
          </div>
          <div class="pills">
            <span class="h-pill health-${primary.available ? 'safe' : 'danger'}">${esc(primary.available ? t.available : t.exhausted)}</span>
            <span class="h-pill health-${overall}">${esc(t.pacePrefix)} · ${esc(getPaceText(w5))}</span>
          </div>
        </div>
        ${primary.notice ? `<div class="notice-box">Notice: ${esc(primary.notice)}</div>` : ''}

        <div class="win-blk">
          <div class="win-head">
            <span class="win-title">${miniRingSvg(w7.remainingPct, h7)} ${esc(t.weeklyQuota)}</span>
            <span class="win-val">${w7.remainingPct ?? '--'}% · ${fmtShortReset(w7.resetAt)} (${fmtCountdown(w7.msUntilReset)})</span>
          </div>
          ${segBarHtml(w7.remainingPct, w7.timeRemainingPct, h7)}
          <div class="win-foot">
            <span>${esc(fmtResetFooter(w7.msUntilReset, w7.timeRemainingPct))}</span>
            <span class="h-pill health-${h7}">${esc(getPaceText(w7))}</span>
          </div>
        </div>

        <div class="win-blk">
          <div class="win-head">
            <span class="win-title">${miniRingSvg(w5.remainingPct, h5)} ${esc(t.fiveHourQuota)}</span>
            <span class="win-val">${w5.remainingPct ?? '--'}% · ${fmtShortReset(w5.resetAt)} (${fmtCountdown(w5.msUntilReset)})</span>
          </div>
          ${segBarHtml(w5.remainingPct, w5.timeRemainingPct, h5)}
          <div class="win-foot">
            <span>${esc(fmtResetFooter(w5.msUntilReset, w5.timeRemainingPct))}</span>
            <span class="h-pill health-${h5}">${esc(getPaceText(w5))}</span>
          </div>
        </div>

        ${chipsHtml ? `<div class="chips">${chipsHtml}</div>` : ''}
      </div>
    `;
  }

  const othersHtml =
    others.length > 0
      ? `
        <div class="sec-head">
          <span>${esc(t.otherPoolsTitle)}</span>
          <small>${esc(t.otherPoolsHint)}</small>
        </div>
        ${others
          .map((pool) => {
            const p7 = pool.weekly?.remainingPct ?? 0;
            const p5 = pool.fiveHour?.remainingPct ?? 0;
            const h7 = resolveHealth(pool.weekly);
            const h5 = resolveHealth(pool.fiveHour);
            const ov = worstHealth(h5, h7);
            const mChips = (pool.models || [])
              .map((m) => `<span class="chip">${esc(typeof m === 'string' ? m : m.name)}</span>`)
              .join('');
            return `
              <details class="other-pool">
                <summary>
                  <div class="other-top">
                    <strong>${esc(pool.name)}</strong>
                    <span class="h-pill health-${ov}">${esc(pool.available ? t.available : t.exhausted)} · ${p5}% ▸ ${esc(t.expandLabel)}</span>
                  </div>
                  <div class="slim-row">
                    <span>7d</span>
                    <div class="slim-tr"><div class="slim-fg health-${h7}" style="width:${p7}%"></div></div>
                    <strong>${p7}%</strong>
                  </div>
                  <div class="slim-row">
                    <span>5h</span>
                    <div class="slim-tr"><div class="slim-fg health-${h5}" style="width:${p5}%"></div></div>
                    <strong>${p5}%</strong>
                  </div>
                </summary>
                ${mChips ? `<div class="chips">${mChips}</div>` : ''}
              </details>
            `;
          })
          .join('')}
      `
      : '';

  const isRemainingMode = state.colorMode === 'remaining';
  const legendStrip = `
    <div class="legend-strip">
      <span>${esc(t.legendTitle)} (${esc(isRemainingMode ? t.colorModeRemaining : t.colorModePace)})</span>
      <span class="legend-dots">
        <span class="l-dot"><i style="background:var(--c-safe)"></i>${esc(isRemainingMode ? t.legendRemainingSafe : t.legendSafe)}</span>
        <span class="l-dot"><i style="background:var(--c-warn)"></i>${esc(isRemainingMode ? t.legendRemainingWarn : t.legendWarn)}</span>
        <span class="l-dot"><i style="background:var(--c-danger)"></i>${esc(isRemainingMode ? t.legendRemainingDanger : t.legendDanger)}</span>
      </span>
    </div>
  `;

  return `
    <div class="meta-grid">
      <div class="meta-card">
        <span class="meta-lbl">${esc(t.metaUpdated)}</span>
        <strong class="meta-val">${fmtDateTime(quota.updatedAt || data?.collectedAt)}</strong>
      </div>
      <div class="meta-card">
        <span class="meta-lbl">${esc(t.metaNextRefresh)}</span>
        <strong class="meta-val" data-next-refresh="1">--</strong>
      </div>
      <div class="meta-card">
        <span class="meta-lbl">${esc(t.metaActiveReset)}</span>
        <strong class="meta-val">${esc(resetText)}</strong>
      </div>
    </div>
    ${authHtml}
    ${primaryHtml}
    ${othersHtml}
    ${legendStrip}
  `;
}

function wireBoard(container) {
  container.querySelectorAll('[data-act]').forEach((b) => {
    b.addEventListener('click', async () => {
      const t = T();
      const act = b.dataset.act;
      if (act === 'copy-login') {
        navigator.clipboard?.writeText('agy login').catch(() => {});
        showToast(t.toastCopied);
      } else if (act === 'recheck') {
        await patchSettings({ quotaDemoPreview: false }, t.toastRechecked);
      } else if (act === 'toggle-demo') {
        const next = !Boolean(state.data?.settings?.quotaDemoPreview);
        await patchSettings({ quotaDemoPreview: next }, next ? t.toastDemoOn : t.toastDemoOff);
      }
    });
  });
}

function renderAll(data, { fromServer = true } = {}) {
  state.data = data;
  const srvLang = data?.settings?.language;
  if (
    fromServer &&
    (srvLang === 'en' || srvLang === 'zh') &&
    srvLang !== state.lastServerLang &&
    Date.now() - state.langChangedAt > 2000
  ) {
    if (state.lastServerLang !== null || !state.hasStoredLang) {
      state.lang = srvLang;
      try { localStorage.setItem(LANG_KEY, srvLang); } catch {}
      applyLangDom();
    }
    state.lastServerLang = srvLang;
  }
  const srvColorMode = data?.settings?.colorMode;
  if (
    fromServer &&
    (srvColorMode === 'pace' || srvColorMode === 'remaining') &&
    srvColorMode !== state.lastServerColorMode &&
    Date.now() - state.colorModeChangedAt > 2000
  ) {
    if (state.lastServerColorMode !== null || !state.hasStoredColorMode) {
      state.colorMode = srvColorMode;
      try { localStorage.setItem(COLOR_MODE_KEY, srvColorMode); } catch {}
      applyLangDom();
    }
    state.lastServerColorMode = srvColorMode;
  }

  const t = T();
  state.nextRefreshMs = data.server?.nextQuotaRefreshAt ? Date.parse(data.server.nextQuotaRefreshAt) : null;

  const quota = data?.quota || {};
  const primary = quota.pools?.[0] || null;

  document.getElementById('top-plan-badge').textContent =
    quota.planName || (quota.status === 'auth_required' ? t.notSignedInBadge : 'T3 Code');
  document.getElementById('top-demo-badge').hidden = !quota.isDemo;

  const ringFg = document.getElementById('top-ring-fg');
  ringFg.setAttribute('stroke-dasharray', TOP_RING_C.toFixed(2));
  if (primary) {
    const p5 = primary.fiveHour?.remainingPct;
    const p7 = primary.weekly?.remainingPct;
    const overall = worstHealth(resolveHealth(primary.fiveHour), resolveHealth(primary.weekly));
    document.getElementById('hud-5h-val').textContent = `5h ${p5 ?? '--'}%`;
    document.getElementById('hud-7d-val').textContent = `7d ${p7 ?? '--'}%`;
    const frac = p5 != null ? Math.max(0, Math.min(1, p5 / 100)) : 0;
    ringFg.setAttribute('class', `ring-fg health-${overall}`);
    ringFg.setAttribute('stroke-dashoffset', (TOP_RING_C * (1 - frac)).toFixed(2));
  } else {
    document.getElementById('hud-5h-val').textContent = quota.status === 'auth_required' ? t.notSignedInShort : '5h --';
    document.getElementById('hud-7d-val').textContent = '7d --';
    ringFg.setAttribute('class', 'ring-fg health-unknown');
    ringFg.setAttribute('stroke-dashoffset', TOP_RING_C.toFixed(2));
  }

  const markup = buildBoardMarkup(data);
  const inlineEl = document.getElementById('inline-board');
  const popEl = document.getElementById('pop-board');
  inlineEl.innerHTML = markup;
  popEl.innerHTML = markup;
  wireBoard(inlineEl);
  wireBoard(popEl);

  // Sync settings modal
  const s = data.settings || {};
  const secInput = document.getElementById('input-refresh-sec');
  const dirInput = document.getElementById('input-agy-dir');
  if (document.activeElement !== secInput) secInput.value = String(s.refreshIntervalSec || 300);
  if (document.activeElement !== dirInput) dirInput.value = s.agyDataDir || '';
  document.getElementById('input-demo').checked = Boolean(s.quotaDemoPreview);
  document.getElementById('diag-pre').textContent = quota.rawPreview
    ? typeof quota.rawPreview === 'string'
      ? quota.rawPreview
      : JSON.stringify(quota.rawPreview, null, 2)
    : `${t.diagStatusLabel}: ${quota.status || 'unknown'}\n${getStatusMsg(quota)}`;

  tickCountdown();
}

function tickCountdown() {
  if (!state.nextRefreshMs) return;
  const t = T();
  const rem = state.nextRefreshMs - Date.now();
  const clock = fmtDateTime(new Date(state.nextRefreshMs).toISOString()).slice(6);
  const txt = rem <= 0 ? `${clock} (${t.refreshingParen})` : `${clock} (${fmtCountdown(rem)})`;
  document.querySelectorAll('[data-next-refresh]').forEach((el) => {
    el.textContent = txt;
  });
  if (rem <= 0) fetchQuota({ force: false });
}

let inFlight = false;
async function fetchQuota({ force = false, notify = false } = {}) {
  if (inFlight) return;
  inFlight = true;
  try {
    const res = await fetch(`/api/quota${force ? '?force=1' : ''}`);
    const data = await res.json();
    renderAll(data);
    if (notify) showToast(T().toastRefreshed);
  } catch (err) {
    showToast(`${T().toastRefreshFailed}${err.message}`);
  } finally {
    inFlight = false;
  }
}

async function patchSettings(patch, toastText) {
  await fetch('/api/settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch)
  });
  await fetchQuota({ force: true });
  if (toastText) showToast(toastText);
}

function toggleBarMode() {
  state.barMode = !state.barMode;
  document.body.classList.toggle('mode-bar', state.barMode);
  document.getElementById('label-mode-bar').textContent = state.barMode ? T().modeFullBoard : T().modeMiniBar;
}

document.getElementById('btn-lang')?.addEventListener('click', () => {
  setLanguage(state.lang === 'en' ? 'zh' : 'en', { syncServer: true, notify: true });
});
document.querySelectorAll('[data-lang-set]').forEach((btn) => {
  btn.addEventListener('click', () => {
    setLanguage(btn.dataset.langSet, { syncServer: true, notify: true });
  });
});
document.querySelectorAll('[data-color-mode-set]').forEach((btn) => {
  btn.addEventListener('click', () => {
    setColorMode(btn.dataset.colorModeSet, { syncServer: true, notify: true });
  });
});

document.getElementById('btn-mode-bar').addEventListener('click', toggleBarMode);
document.getElementById('btn-refresh').addEventListener('click', () => fetchQuota({ force: true, notify: true }));
document.getElementById('btn-theme').addEventListener('click', () => {
  const cur = getStoredTheme();
  const next = cur === 'system' ? 'light' : cur === 'light' ? 'dark' : 'system';
  applyTheme(next);
});
document.querySelectorAll('[data-theme-set]').forEach((btn) => {
  btn.addEventListener('click', () => {
    webAppear.bg = '';
    saveWebAppear();
    applyTheme(btn.dataset.themeSet);
    applyWebAppear();
  });
});

document.querySelectorAll('[data-web-bg]').forEach((btn) => {
  btn.addEventListener('click', () => {
    webAppear.bg = btn.dataset.webBg;
    saveWebAppear();
    applyWebAppear();
  });
});
document.getElementById('input-web-bg-color')?.addEventListener('input', (e) => {
  webAppear.bg = e.target.value;
  saveWebAppear();
  applyWebAppear();
});
document.getElementById('input-web-w')?.addEventListener('input', (e) => {
  webAppear.width = Number(e.target.value) || 500;
  saveWebAppear();
  applyWebAppear();
});
document.getElementById('input-web-scale')?.addEventListener('input', (e) => {
  webAppear.scale = Number(e.target.value) || 100;
  saveWebAppear();
  applyWebAppear();
});
document.getElementById('settings-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  await patchSettings(
    {
      refreshIntervalSec: Number(document.getElementById('input-refresh-sec').value) || 300,
      agyDataDir: document.getElementById('input-agy-dir').value.trim(),
      quotaDemoPreview: document.getElementById('input-demo').checked,
      language: state.lang,
      colorMode: state.colorMode
    },
    T().toastSaved
  );
  closeTopLayer(settingsDialog, true, settingsTriggerBtn);
});

window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (e.key === 'r' || e.key === 'R') {
    e.preventDefault();
    fetchQuota({ force: true, notify: true });
  } else if (e.key === 'm' || e.key === 'M') {
    e.preventDefault();
    toggleBarMode();
  }
});

applyLangDom();
applyTheme(getStoredTheme());
applyWebAppear();
fetchQuota({ force: true });
setInterval(tickCountdown, 1000);
