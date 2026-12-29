// Conditional polyfills per Modern Web Guidance
if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
  import('https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js').catch(() => {});
}
if (!('commandForElement' in HTMLButtonElement.prototype)) {
  import('https://esm.run/invokers-polyfill').catch(() => {});
}

const params = new URLSearchParams(window.location.search);

const state = {
  data: null,
  selectedPoolIndex: 0,
  nextRefreshMs: null,
  barMode: params.get('mode') === 'bar',
  embedMode: params.get('embed') === '1'
};

if (state.barMode) document.body.classList.add('mode-bar');
if (state.embedMode) document.body.classList.add('mode-embed');

// ==================== Helpers ====================
function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function fmtClockDateTime(iso) {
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

function fmtCountdown(ms) {
  if (ms === null || ms === undefined || !Number.isFinite(Number(ms))) return '--';
  const sec = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (d > 0) return `${d}天 ${h}小时`;
  if (h > 0) return `${h}小时 ${m}分`;
  if (m > 0) return `${m}分 ${s}秒`;
  return `${s}秒`;
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('is-show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-show'), 2200);
}

// ==================== Theme Sync ====================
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
  const glyph = document.getElementById('theme-glyph');
  if (glyph) glyph.textContent = mode === 'light' ? '☀' : mode === 'dark' ? '☾' : '◐';
  document.querySelectorAll('[data-theme-set]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.themeSet === mode);
  });
}

window.addEventListener('storage', (e) => {
  if (e.key === 't3qp-color-scheme') applyTheme(getStoredTheme());
});

// ==================== Top-Layer Exit Fallback ====================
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

// Close modal on backdrop click (light dismiss)
settingsDialog?.addEventListener('click', (e) => {
  if (e.target === settingsDialog) {
    closeTopLayer(settingsDialog, true, settingsTriggerBtn);
  }
});

if (!('commandForElement' in HTMLButtonElement.prototype)) {
  hudCapsuleBtn?.addEventListener('click', () => barPopover?.togglePopover?.());
  settingsTriggerBtn?.addEventListener('click', () => settingsDialog?.showModal?.());
  document.getElementById('btn-dialog-close')?.addEventListener('click', () =>
    closeTopLayer(settingsDialog, true, settingsTriggerBtn)
  );
}

// ==================== SVG 240° Dual-Ring Precision Gauge ====================
function polarToCartesian(cx, cy, r, angleDeg) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeArc(cx, cy, r, startAngle, endAngle) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${end.x.toFixed(2)} ${end.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${start.x.toFixed(2)} ${start.y.toFixed(2)}`;
}

// 240° arc sweeping from -120° to +120°
const OUTER_R = 82;
const INNER_R = 65;
const SWEEP_DEG = 240;
const OUTER_LEN = (2 * Math.PI * OUTER_R * SWEEP_DEG) / 360;
const INNER_LEN = (2 * Math.PI * INNER_R * SWEEP_DEG) / 360;
const OUTER_ARC_D = describeArc(112, 98, OUTER_R, -120, 120);
const INNER_ARC_D = describeArc(112, 98, INNER_R, -120, 120);

function gradientForStatus(status) {
  if (status === 'generous') return 'url(#grad-generous)';
  if (status === 'balanced') return 'url(#grad-balanced)';
  if (status === 'tight') return 'url(#grad-tight)';
  if (status === 'critical') return 'url(#grad-critical)';
  return 'url(#grad-unknown)';
}

function renderSegmentedHudBar(remainingPct, timeRemainingPct, status) {
  const pct = remainingPct == null ? 0 : Math.max(0, Math.min(100, remainingPct));
  const toneClass =
    status === 'critical'
      ? 'tone-critical'
      : status === 'tight'
        ? 'tone-tight'
        : status === 'balanced'
          ? 'tone-balanced'
          : '';

  const cells = [];
  for (let i = 0; i < 20; i += 1) {
    const fill = Math.max(0, Math.min(100, ((pct - i * 5) / 5) * 100));
    cells.push(
      `<div class="seg-cell">${fill > 0 ? `<div class="seg-cell-fill ${toneClass}" style="width:${fill}%"></div>` : ''}</div>`
    );
  }
  const timePct = timeRemainingPct == null ? null : Math.max(0, Math.min(100, timeRemainingPct));

  return `
    <div class="hud-bar-wrap">
      <div class="seg-bar">${cells.join('')}</div>
      <div class="time-rail">
        <div class="time-rail-fill" style="width:${timePct ?? 0}%"></div>
        ${timePct !== null ? `<div class="time-cursor" style="left:${timePct}%" title="时间剩余 ${timePct}%"></div>` : ''}
      </div>
    </div>
  `;
}

function renderHeroGaugeCard({ kicker, title, win, poolName }) {
  const w = win || {};
  const hasVal = w.remainingPct !== null && w.remainingPct !== undefined;
  const remRatio = hasVal ? Math.max(0, Math.min(1, w.remainingPct / 100)) : 0;
  const timeRatio = w.timeRemainingPct != null ? Math.max(0, Math.min(1, w.timeRemainingPct / 100)) : 0;
  const outerOffset = OUTER_LEN * (1 - remRatio);
  const innerOffset = INNER_LEN * (1 - timeRatio);
  const status = w.paceStatus || 'unknown';

  return `
    <div class="hero-top">
      <div>
        <span class="kicker">${escapeHtml(kicker)}</span>
        <h2>${escapeHtml(title)}</h2>
      </div>
      <span class="pace-badge pace-${escapeHtml(status)}">${escapeHtml(w.paceLabel || '待同步')}</span>
    </div>

    <div class="gauge-stage">
      <svg class="gauge-svg" viewBox="0 0 224 162" role="img" aria-label="${escapeHtml(title)}剩余 ${hasVal ? w.remainingPct + '%' : '未知'}">
        <path class="gauge-track-outer" d="${OUTER_ARC_D}" />
        <path
          class="gauge-fill-outer"
          d="${OUTER_ARC_D}"
          stroke="${gradientForStatus(status)}"
          stroke-dasharray="${OUTER_LEN.toFixed(2)}"
          stroke-dashoffset="${outerOffset.toFixed(2)}"
        />
        <path class="gauge-track-inner" d="${INNER_ARC_D}" />
        <path
          class="gauge-fill-inner"
          d="${INNER_ARC_D}"
          stroke-dasharray="${INNER_LEN.toFixed(2)}"
          stroke-dashoffset="${innerOffset.toFixed(2)}"
        />
      </svg>
      <div class="gauge-center">
        <div class="gauge-pct">${hasVal ? w.remainingPct : '--'}<small>%</small></div>
        <div class="gauge-sub">${escapeHtml(poolName || '剩余额度')}</div>
      </div>
    </div>

    <div class="gauge-legend">
      <span><i class="leg-dot" style="background:var(--emerald)"></i>外环 · 剩余额度 ${hasVal ? w.remainingPct + '%' : '--'}</span>
      <span><i class="leg-dot" style="background:var(--fg-muted)"></i>内环 · 剩余时间 ${w.timeRemainingPct != null ? w.timeRemainingPct + '%' : '--'}</span>
    </div>

    ${renderSegmentedHudBar(w.remainingPct, w.timeRemainingPct, status)}

    <div class="hero-footer">
      <div class="hero-stats">
        <span>重置时间 <strong>${fmtShortReset(w.resetAt)}</strong></span>
        <span data-reset-iso="${escapeHtml(w.resetAt || '')}">倒计时 <strong>${fmtCountdown(w.msUntilReset)}</strong></span>
      </div>
      <p class="hero-insight">${escapeHtml(w.insight || '连接官方 agy CLI 后实时计算消耗节奏')}</p>
    </div>
  `;
}

// ==================== Main Render ====================
function renderAll(data) {
  state.data = data;
  state.nextRefreshMs = data.server?.nextQuotaRefreshAt ? Date.parse(data.server.nextQuotaRefreshAt) : null;

  const quota = data.quota || {};
  const pools = Array.isArray(quota.pools) ? quota.pools : [];
  if (state.selectedPoolIndex >= pools.length) state.selectedPoolIndex = 0;
  const activePool = pools[state.selectedPoolIndex] || null;
  const activeModel = data.activeModel || null;

  // Header
  document.getElementById('top-plan-badge').textContent =
    quota.planName || (quota.status === 'auth_required' ? 'agy 未登录' : '待连接');
  document.getElementById('top-demo-badge').hidden = !quota.isDemo;
  document.getElementById('top-active-model').textContent = activeModel
    ? `T3 Code 当前模型 · ${activeModel.modelDisplayName}${activeModel.reasoningEffort ? ` (${activeModel.reasoningEffort})` : ''}`
    : '等待检测 T3 Code 活跃会话';

  // HUD capsule
  const p5 = activePool?.fiveHour?.remainingPct;
  const p7 = activePool?.weekly?.remainingPct;
  document.getElementById('hud-5h-val').textContent = p5 != null ? `${p5}%` : '--%';
  document.getElementById('hud-7d-val').textContent = p7 != null ? `${p7}%` : '--%';
  document.getElementById('hud-reset-val').textContent = activePool?.fiveHour?.resetAt
    ? `5H 重置 ${fmtCountdown(activePool.fiveHour.msUntilReset)}`
    : quota.status === 'auth_required'
      ? '需 agy login'
      : '重置 --';

  const dot = document.getElementById('hud-pulse-dot');
  dot.className = 'pulse-dot';
  if (!activePool) dot.classList.add('is-idle');
  else if (activePool.fiveHour?.paceStatus === 'critical') dot.classList.add('is-danger');
  else if (activePool.fiveHour?.paceStatus === 'tight') dot.classList.add('is-warn');

  // Auth banner
  const banner = document.getElementById('auth-banner');
  const demoBtn = document.getElementById('btn-toggle-demo');
  if (quota.status !== 'ok') {
    banner.hidden = false;
    document.getElementById('auth-banner-title').textContent = quota.isDemo
      ? '当前处于样式演示模式（非真实账号余量）'
      : '一键完成 agy 登录，开启真实 5 小时 / 一周剩余额度监控';
    document.getElementById('auth-banner-desc').textContent = quota.statusMessage || '';
    document.getElementById('auth-cmd-box').hidden = quota.status !== 'auth_required';
    demoBtn.textContent = quota.isDemo ? '退出演示（切回真实检测）' : '预览仪表盘效果';
  } else {
    banner.hidden = true;
  }

  // Hero Gauges
  document.getElementById('card-5h').innerHTML = renderHeroGaugeCard({
    kicker: '5-HOUR BURST WINDOW',
    title: '5 小时限额',
    win: activePool?.fiveHour || null,
    poolName: activePool?.name || '等待连接额度源'
  });

  document.getElementById('card-7d').innerHTML = renderHeroGaugeCard({
    kicker: '7-DAY ROLLING WINDOW',
    title: '每周限额',
    win: activePool?.weekly || null,
    poolName: activePool?.name || '等待连接额度源'
  });

  // Pool Switcher
  const poolListEl = document.getElementById('pool-list');
  if (pools.length > 0) {
    poolListEl.innerHTML = pools
      .map((pool, idx) => {
        const v5 = pool.fiveHour?.remainingPct ?? 0;
        const v7 = pool.weekly?.remainingPct ?? 0;
        return `
          <button type="button" class="pool-btn ${idx === state.selectedPoolIndex ? 'is-selected' : ''}" data-pool-idx="${idx}">
            <div class="pool-btn-top">
              <span class="pool-btn-name">${escapeHtml(pool.name)}</span>
              <span class="pace-badge pace-${escapeHtml(pool.fiveHour?.paceStatus || 'unknown')}" style="font-size:10.5px;padding:1px 7px">
                ${pool.available ? '可用' : '耗尽'}
              </span>
            </div>
            <div class="pool-mini-row">
              <span>5H</span>
              <div class="pool-mini-track"><div class="pool-mini-fill" style="width:${v5}%"></div></div>
              <span>${pool.fiveHour?.remainingPct ?? '--'}%</span>
            </div>
            <div class="pool-mini-row">
              <span>7D</span>
              <div class="pool-mini-track"><div class="pool-mini-fill" style="width:${v7}%"></div></div>
              <span>${pool.weekly?.remainingPct ?? '--'}%</span>
            </div>
          </button>
        `;
      })
      .join('');

    poolListEl.querySelectorAll('[data-pool-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextIdx = Number(btn.dataset.poolIdx);
        if (nextIdx !== state.selectedPoolIndex) {
          state.selectedPoolIndex = nextIdx;
          renderAll(state.data);
          showToast(`已切换至 ${pools[nextIdx]?.name}`);
        }
      });
    });
  } else {
    poolListEl.innerHTML = '<div class="empty-note">登录官方 <code>agy</code> CLI 或开启演示预览后，此处将列出所有共享额度池。</div>';
  }

  // Models Matrix
  const models = activePool?.models || [];
  document.getElementById('models-card-title').textContent = activePool ? `${activePool.name}` : '当前池模型矩阵';
  document.getElementById('models-count-chip').textContent = `${models.length} 个模型`;
  const noticeEl = document.getElementById('pool-notice');
  if (activePool?.notice) {
    noticeEl.hidden = false;
    noticeEl.textContent = `Notice: ${activePool.notice}`;
  } else {
    noticeEl.hidden = true;
  }

  const activeNameLower = (activeModel?.modelDisplayName || '').toLowerCase();
  document.getElementById('model-matrix').innerHTML =
    models.length > 0
      ? models
          .map((m) => {
            const name = typeof m === 'string' ? m : m.name;
            const isCurrent =
              activeNameLower &&
              name &&
              activeNameLower.includes(name.toLowerCase().replace(/^gemini\s+/, ''));
            return `
              <span class="model-pill ${isCurrent ? 'is-active' : ''}">
                ${isCurrent ? '<span class="pulse-dot" style="width:6px;height:6px"></span>' : ''}
                <span>${escapeHtml(name)}</span>
                ${m.efforts ? `<span class="model-eff">${escapeHtml(m.efforts)}</span>` : ''}
                ${m.badge ? `<span class="model-tag">${escapeHtml(m.badge)}</span>` : ''}
              </span>
            `;
          })
          .join('')
      : '<div class="empty-note">暂无同池模型列表</div>';

  // Telemetry meta card
  document.getElementById('meta-updated').textContent = fmtClockDateTime(quota.updatedAt || data.collectedAt);
  document.getElementById('meta-t3-model').textContent = activeModel?.modelDisplayName || '未检测到';
  const providers = data.configuredProviders || [];
  document.getElementById('meta-providers').textContent =
    providers.length > 0 ? `${providers.length} 个 (${providers.map((p) => p.driver).slice(0, 2).join(', ')})` : '0 个';

  // Mini-bar Popover content
  document.getElementById('pop-pool-name').textContent = activePool ? `${activePool.name} · 额度速览` : '模型额度速览';
  document.getElementById('pop-content').innerHTML = activePool
    ? `
      <div class="pop-row">
        <div class="pop-row-head">
          <span>5 小时限额</span>
          <span>${activePool.fiveHour?.remainingPct ?? '--'}% · ${fmtCountdown(activePool.fiveHour?.msUntilReset)}后重置</span>
        </div>
        ${renderSegmentedHudBar(activePool.fiveHour?.remainingPct, activePool.fiveHour?.timeRemainingPct, activePool.fiveHour?.paceStatus)}
      </div>
      <div class="pop-row">
        <div class="pop-row-head">
          <span>每周限额（7D）</span>
          <span>${activePool.weekly?.remainingPct ?? '--'}% · ${fmtCountdown(activePool.weekly?.msUntilReset)}后重置</span>
        </div>
        ${renderSegmentedHudBar(activePool.weekly?.remainingPct, activePool.weekly?.timeRemainingPct, activePool.weekly?.paceStatus)}
      </div>
    `
    : `<div class="empty-note">${escapeHtml(quota.statusMessage || '尚未连接额度源')}</div>`;

  // Sync Settings Modal inputs & diagnostics
  const s = data.settings || {};
  const secInput = document.getElementById('input-refresh-sec');
  const dirInput = document.getElementById('input-agy-dir');
  const demoInput = document.getElementById('input-demo');
  if (document.activeElement !== secInput) secInput.value = String(s.refreshIntervalSec || 300);
  if (document.activeElement !== dirInput) dirInput.value = s.agyDataDir || '';
  demoInput.checked = Boolean(s.quotaDemoPreview);
  document.getElementById('diag-pre').textContent = quota.rawPreview
    ? typeof quota.rawPreview === 'string'
      ? quota.rawPreview
      : JSON.stringify(quota.rawPreview, null, 2)
    : `当前状态: ${quota.status || 'unknown'}\n${quota.statusMessage || ''}`;

  tickCountdowns();
}

function tickCountdowns() {
  if (state.nextRefreshMs) {
    const rem = state.nextRefreshMs - Date.now();
    const el = document.getElementById('meta-next-refresh');
    if (el) {
      el.textContent = rem <= 0 ? '即将刷新...' : `${fmtCountdown(rem)} 后`;
    }
    if (rem <= 0) {
      fetchQuota({ force: false });
    }
  }

  document.querySelectorAll('[data-reset-iso]').forEach((el) => {
    const iso = el.dataset.resetIso;
    if (!iso) return;
    const ms = Math.max(0, Date.parse(iso) - Date.now());
    el.innerHTML = `倒计时 <strong>${fmtCountdown(ms)}</strong>`;
  });
}

// ==================== Fetching ====================
let inFlight = false;
async function fetchQuota({ force = false, notify = false } = {}) {
  if (inFlight) return;
  inFlight = true;
  const spinIcon = document.getElementById('ico-refresh');
  spinIcon?.classList.add('spinning');
  try {
    const res = await fetch(`/api/quota${force ? '?force=1' : ''}`);
    const data = await res.json();
    renderAll(data);
    if (notify) showToast(data.quota?.status === 'ok' ? '已刷新真实额度' : '状态已刷新');
  } catch (err) {
    showToast(`刷新失败: ${err.message}`);
  } finally {
    inFlight = false;
    setTimeout(() => spinIcon?.classList.remove('spinning'), 300);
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

// ==================== Events & Keyboard Shortcuts ====================
function toggleBarMode() {
  state.barMode = !state.barMode;
  document.body.classList.toggle('mode-bar', state.barMode);
  document.getElementById('label-mode-bar').textContent = state.barMode ? '完整面板' : '迷你条';
}

document.getElementById('btn-mode-bar').addEventListener('click', toggleBarMode);
document.getElementById('btn-refresh').addEventListener('click', () => fetchQuota({ force: true, notify: true }));

document.getElementById('btn-theme').addEventListener('click', () => {
  const cur = getStoredTheme();
  const next = cur === 'system' ? 'light' : cur === 'light' ? 'dark' : 'system';
  applyTheme(next);
  showToast(next === 'light' ? '已切至陶瓷浅色' : next === 'dark' ? '已切至曜石深色' : '已跟随系统主题');
});

document.querySelectorAll('[data-theme-set]').forEach((btn) => {
  btn.addEventListener('click', () => applyTheme(btn.dataset.themeSet));
});

document.getElementById('btn-copy-login').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText('agy login');
    showToast('已复制命令: agy login');
  } catch {
    showToast('请在终端输入: agy login');
  }
});

document.getElementById('btn-recheck-auth').addEventListener('click', () =>
  patchSettings({ quotaDemoPreview: false }, '已重新检测官方 agy 登录状态')
);

document.getElementById('btn-toggle-demo').addEventListener('click', () => {
  const next = !Boolean(state.data?.settings?.quotaDemoPreview);
  patchSettings({ quotaDemoPreview: next }, next ? '已开启仪表盘演示预览' : '已切回真实数据模式');
});

document.getElementById('settings-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  await patchSettings(
    {
      refreshIntervalSec: Number(document.getElementById('input-refresh-sec').value) || 300,
      agyDataDir: document.getElementById('input-agy-dir').value.trim(),
      quotaDemoPreview: document.getElementById('input-demo').checked
    },
    '设置已保存'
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
  } else if (e.key >= '1' && e.key <= '9') {
    const idx = Number(e.key) - 1;
    const pools = state.data?.quota?.pools || [];
    if (idx < pools.length) {
      state.selectedPoolIndex = idx;
      renderAll(state.data);
      showToast(`已切换至 ${pools[idx].name}`);
    }
  }
});

// Init
applyTheme(getStoredTheme());
document.getElementById('label-mode-bar').textContent = state.barMode ? '完整面板' : '迷你条';
fetchQuota({ force: true });
setInterval(tickCountdowns, 1000);
