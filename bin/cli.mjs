#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { DEFAULT_CDP_PORT, launchT3CodeWithCdp, listCdpTargets } from '../src/cdp-injector.mjs';
import { startServer } from '../src/server.mjs';

const args = process.argv.slice(2);

if (args.includes('-h') || args.includes('--help')) {
  console.log(`
T3 Quota Pulse — 5H / 7D Model Quota HUD for T3 Code (Desktop In-App + Web Sidecar)

Usage:
  node bin/cli.mjs [options]

Modes:
  --launch-t3            Launch T3 Code Desktop with --remote-debugging-port and inject HUD into its titlebar (Route 2A)
  --attach               Attach HUD to an already running T3 Code Desktop started with --remote-debugging-port
  --open                 Open the standalone Web dashboard in your browser
  --bar                  Open directly in compact 48px Mini-Bar mode (/?mode=bar)

Options:
  --port <number>        Local Sidecar port on 127.0.0.1 (default: 4733)
  --cdp-port <number>    CDP debugging port for T3 Code Desktop (default: ${DEFAULT_CDP_PORT})
  --t3-exe <path>        Explicit path to T3 Code executable (auto-detected by default)
  --version              Print version and exit
  -h, --help             Show this help message
`);
  process.exit(0);
}

if (args.includes('--version')) {
  console.log('1.1.0');
  process.exit(0);
}

function readArgValue(flag) {
  const idx = args.indexOf(flag);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : null;
}

let port = Number(process.env.PORT || process.env.T3_QP_PORT || 4733);
const portArg = readArgValue('--port');
if (portArg) {
  const parsed = Number(portArg);
  if (Number.isInteger(parsed) && parsed > 0 && parsed < 65536) port = parsed;
}

let cdpPort = Number(process.env.T3_QP_CDP_PORT || DEFAULT_CDP_PORT);
const cdpArg = readArgValue('--cdp-port');
if (cdpArg) {
  const parsed = Number(cdpArg);
  if (Number.isInteger(parsed) && parsed > 0 && parsed < 65536) cdpPort = parsed;
}

const t3ExeArg = readArgValue('--t3-exe') || '';
const launchT3 = args.includes('--launch-t3');
const attachCdp = launchT3 || args.includes('--attach');
const shouldOpen = args.includes('--open');
const barMode = args.includes('--bar');

function openBrowser(url) {
  const platform = process.platform;
  if (platform === 'win32') {
    spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  } else if (platform === 'darwin') {
    spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
  } else {
    spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
  }
}

let serverInfo;
const explicitPort = Boolean(portArg);
for (let offset = 0; offset < (explicitPort ? 1 : 10); offset += 1) {
  const tryPort = port + offset;
  try {
    serverInfo = await startServer({ port: tryPort, enableCdp: attachCdp, cdpPort });
    port = tryPort;
    break;
  } catch (err) {
    const isInUse = /already in use/i.test(String(err?.message || ''));
    if (!isInUse || explicitPort || offset === 9) {
      console.error(`[t3-quota-pulse] Startup failed: ${err.message}`);
      process.exit(1);
    }
  }
}

const { origin, cdpBridge } = serverInfo;
const targetUrl = barMode ? `${origin}/?mode=bar` : origin;
console.log(`[t3-quota-pulse] Web dashboard -> ${targetUrl}`);

if (attachCdp) {
  console.log(`[t3-quota-pulse] Route 2A CDP watcher active on 127.0.0.1:${cdpPort} (no app.asar patched)`);
}

if (launchT3) {
  const existingTargets = await listCdpTargets(cdpPort);
  if (existingTargets.length > 0) {
    console.log(`[t3-quota-pulse] Detected T3 Code already running with CDP on port ${cdpPort}; attaching directly...`);
    await cdpBridge.scanAndAttach();
  } else {
    const res = launchT3CodeWithCdp({ exePath: t3ExeArg, cdpPort });
    if (!res.launched) {
      console.error(`[t3-quota-pulse] ${res.error}`);
    } else {
      console.log(`[t3-quota-pulse] Launching T3 Code Desktop: ${res.exePath}`);
      // Wait up to 9s for CDP endpoint to appear and confirm attach
      let attached = false;
      for (let i = 0; i < 9; i += 1) {
        await new Promise((r) => setTimeout(r, 1000));
        await cdpBridge.scanAndAttach();
        if (cdpBridge.getStatus().attachedCount > 0) {
          attached = true;
          break;
        }
      }
      if (attached) {
        console.log('[t3-quota-pulse] SUCCESS: 5H / 7D Quota HUD injected into T3 Code Desktop titlebar!');
      } else {
        console.log('');
        console.log('[t3-quota-pulse] 未检测到 CDP 端口 (127.0.0.1:' + cdpPort + ')。');
        console.log('  最常见原因：电脑里已经有一个未带调试端口的 T3 Code 窗口（或后台托盘）在运行，');
        console.log('  Electron 单实例锁会把新启动的请求转给旧窗口，导致无法开启调试端口。');
        console.log('  解决办法：先完全退出当前的 T3 Code 桌面端（包括右下角托盘图标），然后重新双击 launch-t3code.bat！');
        console.log('  （本守护进程仍在后台等待，一旦 T3 Code 带调试端口启动会自动挂载顶栏胶囊。）');
        console.log('');
      }
    }
  }
}

if (shouldOpen) {
  openBrowser(targetUrl);
}
