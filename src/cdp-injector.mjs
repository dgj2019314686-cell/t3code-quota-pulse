import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildInAppHudScript } from './hud-payload.mjs';

export const DEFAULT_CDP_PORT = 9229;

export function isLoopbackUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    return (
      u.hostname === '127.0.0.1' ||
      u.hostname === 'localhost' ||
      u.hostname === '[::1]' ||
      u.hostname === '::1'
    );
  } catch {
    return false;
  }
}

export function isTargetT3Page(target, { sidecarPort = 4733 } = {}) {
  if (!target || target.type !== 'page') return false;
  const url = String(target.url || '');
  const title = String(target.title || '');
  if (!target.webSocketDebuggerUrl || !isLoopbackUrl(target.webSocketDebuggerUrl)) return false;
  if (!url || url.startsWith('devtools://') || url.startsWith('chrome-extension://') || url === 'about:blank') {
    return false;
  }
  // Never inject into our own dashboard tab
  if (url.includes(`:${sidecarPort}/`) || url.endsWith(`:${sidecarPort}`)) {
    return false;
  }
  // Prefer T3 Code desktop / local server pages
  if (
    /127\.0\.0\.1:3773|localhost:3773|app\.t3\.codes|t3code|t3 code/i.test(url) ||
    /t3\s*code/i.test(title) ||
    url.startsWith('file://')
  ) {
    return true;
  }
  return false;
}

export async function listCdpTargets(cdpPort = DEFAULT_CDP_PORT, { timeoutMs = 1800 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`http://127.0.0.1:${cdpPort}/json/list`, {
      signal: controller.signal
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export class CdpSession {
  constructor(wsUrl, { onBindingCalled, onClose } = {}) {
    if (!isLoopbackUrl(wsUrl)) {
      throw new Error('Refusing non-loopback CDP WebSocket URL');
    }
    this.wsUrl = wsUrl;
    this.onBindingCalled = onBindingCalled;
    this.onClose = onClose;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.closed = false;
  }

  connect({ timeoutMs = 5000 } = {}) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      const timer = setTimeout(() => {
        try {
          ws.close();
        } catch {}
        reject(new Error('CDP WebSocket connection timed out'));
      }, timeoutMs);

      ws.addEventListener('open', () => {
        clearTimeout(timer);
        resolve(this);
      });

      ws.addEventListener('error', (ev) => {
        clearTimeout(timer);
        reject(new Error(ev?.message || 'CDP WebSocket error'));
      });

      ws.addEventListener('message', (ev) => {
        let msg;
        try {
          msg = JSON.parse(String(ev.data));
        } catch {
          return;
        }
        if (msg.id && this.pending.has(msg.id)) {
          const { res, rej, t } = this.pending.get(msg.id);
          clearTimeout(t);
          this.pending.delete(msg.id);
          if (msg.error) rej(new Error(msg.error.message || 'CDP error'));
          else res(msg.result);
        } else if (msg.method === 'Runtime.bindingCalled' && this.onBindingCalled) {
          this.onBindingCalled(msg.params);
        }
      });

      ws.addEventListener('close', () => {
        this.closed = true;
        for (const { rej, t } of this.pending.values()) {
          clearTimeout(t);
          rej(new Error('CDP connection closed'));
        }
        this.pending.clear();
        this.onClose?.();
      });
    });
  }

  send(method, params = {}, { timeoutMs = 8000 } = {}) {
    if (this.closed || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error('CDP WebSocket is not open'));
    }
    const id = this.nextId++;
    return new Promise((res, rej) => {
      const t = setTimeout(() => {
        this.pending.delete(id);
        rej(new Error(`CDP timeout: ${method}`));
      }, timeoutMs);
      this.pending.set(id, { res, rej, t });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    this.closed = true;
    try {
      this.ws?.close();
    } catch {}
  }
}

export function findT3CodeExecutable(explicitPath = '') {
  if (explicitPath && fs.existsSync(explicitPath)) return explicitPath;
  const candidates = [];

  if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    const progFiles = process.env.ProgramFiles || 'C:\\Program Files';
    candidates.push(
      path.join(localAppData, 'Programs', 't3code', 'T3 Code (Beta).exe'),
      path.join(localAppData, 'Programs', 't3code', 'T3 Code.exe'),
      path.join(localAppData, 'Programs', 'T3 Code', 'T3 Code.exe'),
      path.join(progFiles, 'T3 Code', 'T3 Code.exe')
    );
  } else if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/T3 Code (Beta).app/Contents/MacOS/T3 Code (Beta)',
      '/Applications/T3 Code.app/Contents/MacOS/T3 Code',
      path.join(os.homedir(), 'Applications', 'T3 Code (Beta).app', 'Contents', 'MacOS', 'T3 Code (Beta)')
    );
  }

  for (const cand of candidates) {
    if (fs.existsSync(cand)) return cand;
  }
  return null;
}

export function launchT3CodeWithCdp({ exePath = '', cdpPort = DEFAULT_CDP_PORT } = {}) {
  const resolved = findT3CodeExecutable(exePath);
  if (!resolved) {
    return {
      launched: false,
      error: '未自动找到 T3 Code 桌面端可执行文件，请使用 --t3-exe "<路径>" 手动指定。'
    };
  }
  const child = spawn(resolved, [`--remote-debugging-port=${cdpPort}`], {
    detached: true,
    stdio: 'ignore',
    windowsHide: false
  });
  child.unref();
  return { launched: true, exePath: resolved, cdpPort };
}

export class CdpHudBridge {
  constructor({
    cdpPort = DEFAULT_CDP_PORT,
    sidecarOrigin = 'http://127.0.0.1:4733',
    sidecarPort = 4733,
    getPayload,
    onAction,
    logger = console
  }) {
    this.cdpPort = cdpPort;
    this.sidecarOrigin = sidecarOrigin;
    this.sidecarPort = sidecarPort;
    this.getPayload = getPayload;
    this.onAction = onAction;
    this.logger = logger;
    this.sessions = new Map();
    this.scanTimer = null;
    this.pushTimer = null;
    this.running = false;
    this.hudSource = buildInAppHudScript({ sidecarOrigin });
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.scanAndAttach().catch(() => {});
    this.scanTimer = setInterval(() => {
      this.scanAndAttach().catch(() => {});
    }, 3000);
    this.scanTimer.unref?.();

    // Low-frequency periodic sync to all attached T3 Code windows (matches anti-abuse interval)
    this.pushTimer = setInterval(() => {
      if (this.sessions.size > 0) {
        this.broadcastLatest({ forceQuota: false }).catch(() => {});
      }
    }, 60_000);
    this.pushTimer.unref?.();
  }

  stop() {
    this.running = false;
    if (this.scanTimer) clearInterval(this.scanTimer);
    if (this.pushTimer) clearInterval(this.pushTimer);
    for (const sess of this.sessions.values()) {
      sess.close();
    }
    this.sessions.clear();
  }

  getStatus() {
    return {
      cdpPort: this.cdpPort,
      attachedCount: this.sessions.size,
      attachedTargets: Array.from(this.sessions.keys())
    };
  }

  async scanAndAttach() {
    const targets = await listCdpTargets(this.cdpPort);
    const matched = targets.filter((t) => isTargetT3Page(t, { sidecarPort: this.sidecarPort }));
    for (const target of matched) {
      if (this.sessions.has(target.id)) continue;
      await this.attachTarget(target);
    }
  }

  async attachTarget(target) {
    const session = new CdpSession(target.webSocketDebuggerUrl, {
      onBindingCalled: (params) => {
        if (params?.name === '__t3qpBridge') {
          this.handleBridgeMessage(params.payload).catch(() => {});
        }
      },
      onClose: () => {
        this.sessions.delete(target.id);
      }
    });

    try {
      await session.connect();
      this.sessions.set(target.id, session);

      await session.send('Runtime.enable');
      await session.send('Page.enable');
      await session.send('Runtime.addBinding', { name: '__t3qpBridge' });
      // Auto-reinject on page reload / navigation
      await session.send('Page.addScriptToEvaluateOnNewDocument', { source: this.hudSource });
      // Inject immediately into live page
      await session.send('Runtime.evaluate', { expression: this.hudSource, awaitPromise: false });

      this.logger.log(`[t3-quota-pulse][CDP] Attached HUD to T3 Code window: ${target.title || target.url}`);
      await this.pushToSession(session, { forceQuota: false });
    } catch (err) {
      session.close();
      this.sessions.delete(target.id);
      this.logger.warn(`[t3-quota-pulse][CDP] Attach failed for ${target.id}: ${err.message}`);
    }
  }

  async handleBridgeMessage(rawPayload) {
    let msg;
    try {
      msg = JSON.parse(String(rawPayload || '{}'));
    } catch {
      return;
    }
    if (!msg?.type) return;

    if (msg.type === 'init') {
      await this.broadcastLatest({ forceQuota: false });
      return;
    }
    if (this.onAction) {
      await this.onAction(msg);
    }
    if (msg.type === 'refresh' || msg.type === 'recheck' || msg.type === 'toggleDemo') {
      await this.broadcastLatest({ forceQuota: true, bypassCooldown: msg.type !== 'refresh' });
    } else if (msg.type === 'setLang' || msg.type === 'setColorMode') {
      await this.broadcastLatest({ forceQuota: false, bypassCooldown: false });
    }
  }

  async pushToSession(session, { forceQuota = false, bypassCooldown = false } = {}) {
    const payload = await this.getPayload({ forceQuota, bypassCooldown });
    const expr = `window.__T3QP_HUD__ && window.__T3QP_HUD__.update(${JSON.stringify(payload)});`;
    await session.send('Runtime.evaluate', { expression: expr, awaitPromise: false });
  }

  async broadcastLatest({ forceQuota = false, bypassCooldown = false } = {}) {
    if (this.sessions.size === 0) return;
    const payload = await this.getPayload({ forceQuota, bypassCooldown });
    const expr = `window.__T3QP_HUD__ && window.__T3QP_HUD__.update(${JSON.stringify(payload)});`;
    await Promise.allSettled(
      Array.from(this.sessions.values()).map((sess) =>
        sess.send('Runtime.evaluate', { expression: expr, awaitPromise: false })
      )
    );
  }
}
