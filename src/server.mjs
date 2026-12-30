import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CdpHudBridge, DEFAULT_CDP_PORT } from './cdp-injector.mjs';
import { collectT3ActiveContext } from './collector.mjs';
import { buildDemoQuotaSnapshot, QuotaAdapter } from './quota-adapter.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const STATE_DIR = path.join(ROOT_DIR, '.t3-qp-state');
const SETTINGS_PATH = path.join(STATE_DIR, 'settings.json');

const DEFAULT_SETTINGS = {
  refreshIntervalSec: 300,
  agyDataDir: process.env.T3_QP_AGY_DATA_DIR || '',
  quotaDemoPreview: false,
  language: 'en',
  colorMode: 'pace'
};

function normalizeLang(v, fallback = 'en') {
  return v === 'zh' ? 'zh' : v === 'en' ? 'en' : fallback;
}

function normalizeColorMode(v, fallback = 'pace') {
  return v === 'remaining' ? 'remaining' : v === 'pace' ? 'pace' : fallback;
}

function loadSettings() {
  try {
    if (fs.existsSync(SETTINGS_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf8'));
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        refreshIntervalSec: Math.max(120, Math.min(1800, Number(parsed?.refreshIntervalSec) || 300)),
        language: normalizeLang(parsed?.language, DEFAULT_SETTINGS.language),
        colorMode: normalizeColorMode(parsed?.colorMode, DEFAULT_SETTINGS.colorMode)
      };
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_SETTINGS };
}

function saveSettings(patch) {
  const current = loadSettings();
  const next = {
    refreshIntervalSec: Math.max(
      120,
      Math.min(1800, Number(patch?.refreshIntervalSec ?? current.refreshIntervalSec) || 300)
    ),
    agyDataDir:
      typeof patch?.agyDataDir === 'string' ? patch.agyDataDir.trim() : current.agyDataDir,
    quotaDemoPreview:
      typeof patch?.quotaDemoPreview === 'boolean'
        ? patch.quotaDemoPreview
        : current.quotaDemoPreview,
    language: normalizeLang(patch?.language, current.language),
    colorMode: normalizeColorMode(patch?.colorMode, current.colorMode)
  };
  fs.mkdirSync(STATE_DIR, { recursive: true });
  fs.writeFileSync(SETTINGS_PATH, JSON.stringify(next, null, 2), 'utf8');
  return next;
}

function openExternalUrl(url) {
  const platform = process.platform;
  if (platform === 'win32') {
    spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  } else if (platform === 'darwin') {
    spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
  } else {
    spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
  }
}

function isAllowedOrigin(origin) {
  if (!origin) return false;
  return /^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i.test(origin);
}

function applyCors(req, res) {
  const origin = req.headers.origin;
  if (isAllowedOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
}

function sendJson(req, res, statusCode, payload) {
  applyCors(req, res);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > 64 * 1024) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8').trim();
        resolve(text ? JSON.parse(text) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function buildTampermonkeyScript(origin) {
  return `// ==UserScript==
// @name         T3 Quota Pulse — 5H / 7D Topbar HUD
// @namespace    t3code-quota-pulse
// @version      1.1.0
// @description  在浏览器版 T3 Code (127.0.0.1:3773) 顶栏挂载精密 5H / 7D 剩余额度胶囊，点击弹出仪表盘
// @match        http://127.0.0.1:3773/*
// @match        http://localhost:3773/*
// @grant        none
// ==/UserScript==

(function () {
  'use strict';
  const SIDECAR = ${JSON.stringify(origin)};
  const HOST_ID = 't3qp-topbar-hud-host';
  if (document.getElementById(HOST_ID)) return;

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.cssText = 'position:fixed;top:7px;right:122px;z-index:2147483000;';
  document.body.appendChild(host);

  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = \`
    <style>
      :host { all: initial; font-family: "Inter", "Segoe UI", system-ui, sans-serif; }
      .pill {
        display: inline-flex; align-items: center; gap: 8px;
        height: 29px; padding: 0 11px; border-radius: 999px;
        background: rgba(16, 19, 25, 0.88); color: #f1f5f9;
        border: 1px solid rgba(255, 255, 255, 0.12);
        box-shadow: 0 6px 18px rgba(0, 0, 0, 0.3);
        backdrop-filter: blur(12px); font-size: 11.5px; font-weight: 600;
        font-variant-numeric: tabular-nums; cursor: pointer;
        transition: border-color .16s ease, transform .16s ease;
      }
      .pill:hover { border-color: rgba(52, 211, 153, 0.55); transform: translateY(-0.5px); }
      @media (prefers-color-scheme: light) {
        .pill {
          background: rgba(255, 255, 255, 0.92); color: #0f172a;
          border-color: rgba(15, 23, 42, 0.12);
          box-shadow: 0 4px 14px rgba(15, 23, 42, 0.08);
        }
      }
      .pulse { width: 7px; height: 7px; border-radius: 50%; background: #10b981; box-shadow: 0 0 8px rgba(16,185,129,.7); }
      .drawer {
        position: fixed; top: 44px; right: 14px; width: 520px; height: 640px; max-height: 85vh;
        border-radius: 18px; overflow: hidden; display: none;
        border: 1px solid rgba(255, 255, 255, 0.14);
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45); background: #090b0f;
      }
      .drawer.open { display: block; }
      iframe { width: 100%; height: 100%; border: 0; }
    </style>
    <button class="pill" id="btn" title="点击展开 T3 Quota Pulse 5H / 7D 仪表盘">
      <span class="pulse"></span>
      <span id="txt">5H -- · 7D --</span>
    </button>
    <div class="drawer" id="drawer"><iframe id="frame" src=""></iframe></div>
  \`;

  const btn = shadow.getElementById('btn');
  const txt = shadow.getElementById('txt');
  const drawer = shadow.getElementById('drawer');
  const frame = shadow.getElementById('frame');

  btn.addEventListener('click', () => {
    if (!frame.src) frame.src = SIDECAR + '/?embed=1';
    drawer.classList.toggle('open');
  });
  document.addEventListener('click', (e) => {
    if (!host.contains(e.target)) drawer.classList.remove('open');
  });

  async function pull() {
    try {
      const d = await (await fetch(SIDECAR + '/api/quota')).json();
      const p = d.quota?.pools?.[0];
      if (p) {
        txt.textContent = \`5H \${p.fiveHour?.remainingPct ?? '--'}% · 7D \${p.weekly?.remainingPct ?? '--'}%\`;
      } else {
        txt.textContent = d.quota?.status === 'auth_required' ? '请先 agy login' : '额度待同步';
      }
    } catch {
      txt.textContent = 'Pulse 离线';
    }
  }
  pull();
  setInterval(pull, 60000);
})();
`;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml'
};

export function createAppServer({
  host = '127.0.0.1',
  port = Number(process.env.PORT || process.env.T3_QP_PORT || 4733),
  userdataDir = process.env.T3_USERDATA_DIR || path.join(os.homedir(), '.t3', 'userdata'),
  enableCdp = false,
  cdpPort = DEFAULT_CDP_PORT
} = {}) {
  const quotaAdapter = new QuotaAdapter({ userdataDir, stateDir: STATE_DIR });
  let settings = loadSettings();
  let cdpBridge = null;
  const origin = `http://${host}:${port}`;

  async function buildQuotaPayload({ forceQuota = false, bypassCooldown = false } = {}) {
    const t3 = collectT3ActiveContext({ userdataDir });
    const quota = settings.quotaDemoPreview
      ? buildDemoQuotaSnapshot(Date.now())
      : await quotaAdapter.fetch({
          force: forceQuota,
          bypassCooldown,
          agyDataDir: settings.agyDataDir,
          minCacheMs: settings.refreshIntervalSec * 1000
        });

    return {
      ok: true,
      collectedAt: new Date().toISOString(),
      t3Connected: t3.connected,
      activeModel: t3.activeModel,
      configuredProviders: t3.configuredProviders,
      quota,
      settings,
      cdp: cdpBridge ? { enabled: true, ...cdpBridge.getStatus() } : { enabled: false, cdpPort, attachedCount: 0 },
      server: {
        origin,
        nextQuotaRefreshAt: new Date(
          (quotaAdapter.lastFetchedAt || Date.now()) + settings.refreshIntervalSec * 1000
        ).toISOString()
      }
    };
  }

  function applySettingsUpdate(patch) {
    const prev = settings;
    settings = saveSettings(patch);
    const dataChanged =
      settings.refreshIntervalSec !== prev.refreshIntervalSec ||
      settings.agyDataDir !== prev.agyDataDir ||
      settings.quotaDemoPreview !== prev.quotaDemoPreview;
    if (dataChanged) {
      quotaAdapter.invalidate();
    }
    if (cdpBridge) {
      cdpBridge
        .broadcastLatest({ forceQuota: dataChanged, bypassCooldown: dataChanged })
        .catch(() => {});
    }
    return settings;
  }

  if (enableCdp) {
    cdpBridge = new CdpHudBridge({
      cdpPort,
      sidecarOrigin: origin,
      sidecarPort: port,
      getPayload: buildQuotaPayload,
      onAction: async (msg) => {
        if (msg.type === 'toggleDemo') {
          settings = saveSettings({ quotaDemoPreview: !settings.quotaDemoPreview });
          quotaAdapter.invalidate();
        } else if (msg.type === 'recheck') {
          settings = saveSettings({ quotaDemoPreview: false });
          quotaAdapter.invalidate();
        } else if (msg.type === 'setLang' && (msg.lang === 'en' || msg.lang === 'zh')) {
          settings = saveSettings({ language: msg.lang });
        } else if (
          msg.type === 'setColorMode' &&
          (msg.colorMode === 'pace' || msg.colorMode === 'remaining')
        ) {
          settings = saveSettings({ colorMode: msg.colorMode });
        } else if (msg.type === 'openFull') {
          openExternalUrl(origin);
        }
      }
    });
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', origin);
      const pathname = url.pathname;

      if (req.method === 'OPTIONS') {
        applyCors(req, res);
        res.writeHead(204);
        res.end();
        return;
      }

      if (pathname === '/api/health') {
        sendJson(req, res, 200, {
          ok: true,
          name: 't3code-quota-pulse',
          version: '1.1.0',
          host,
          port,
          cdp: cdpBridge ? { enabled: true, ...cdpBridge.getStatus() } : { enabled: false, cdpPort, attachedCount: 0 }
        });
        return;
      }

      if (pathname === '/api/auth-status' && req.method === 'GET') {
        const status = await quotaAdapter.checkLoginStatus({ agyDataDir: settings.agyDataDir });
        sendJson(req, res, 200, { ok: true, ...status });
        return;
      }

      if ((pathname === '/api/quota' || pathname === '/api/snapshot') && req.method === 'GET') {
        const forceQuota = url.searchParams.get('force') === '1' || url.searchParams.get('forceQuota') === '1';
        const payload = await buildQuotaPayload({ forceQuota });
        sendJson(req, res, 200, payload);
        return;
      }

      if (pathname === '/api/settings' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const next = applySettingsUpdate(body);
        sendJson(req, res, 200, { ok: true, settings: next });
        return;
      }

      if (pathname === '/inject.user.js' && req.method === 'GET') {
        applyCors(req, res);
        res.writeHead(200, {
          'Content-Type': 'application/javascript; charset=utf-8',
          'Cache-Control': 'no-store'
        });
        res.end(buildTampermonkeyScript(origin));
        return;
      }

      const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      const safePath = path.resolve(PUBLIC_DIR, relPath);
      if (!safePath.startsWith(PUBLIC_DIR) || !fs.existsSync(safePath) || fs.statSync(safePath).isDirectory()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }
      const ext = path.extname(safePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': 'no-store'
      });
      fs.createReadStream(safePath).pipe(res);
    } catch (err) {
      sendJson(req, res, 500, { ok: false, error: String(err?.message || err) });
    }
  });

  return { server, host, port, origin, cdpBridge };
}

export function startServer(options = {}) {
  const { server, host, port, origin, cdpBridge } = createAppServer(options);
  return new Promise((resolve, reject) => {
    server.on('error', (err) => {
      if (err?.code === 'EADDRINUSE') {
        reject(new Error(`Port ${port} is already in use. Try --port ${port + 1}`));
        return;
      }
      reject(err);
    });
    server.listen(port, host, () => {
      if (cdpBridge) cdpBridge.start();
      resolve({ server, host, port, origin, cdpBridge });
    });
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const { origin } = await startServer();
  console.log(`[t3-quota-pulse] Running at ${origin}`);
}
