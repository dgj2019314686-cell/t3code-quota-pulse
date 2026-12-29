#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { startServer } from '../src/server.mjs';

const args = process.argv.slice(2);

if (args.includes('-h') || args.includes('--help')) {
  console.log(`
T3 Quota Pulse — 5H / 7D Model Quota HUD for T3 Code

Usage:
  node bin/cli.mjs [options]

Options:
  --port <number>   Port to bind on 127.0.0.1 (default: 4733)
  --open            Open the dashboard in your default browser on startup
  --bar             Open directly in compact Mini-Bar HUD mode (/?mode=bar)
  --version         Print version and exit
  -h, --help        Show this help message
`);
  process.exit(0);
}

if (args.includes('--version')) {
  console.log('1.0.0');
  process.exit(0);
}

let port = Number(process.env.PORT || process.env.T3_QP_PORT || 4733);
const portIdx = args.indexOf('--port');
if (portIdx !== -1 && args[portIdx + 1]) {
  const parsed = Number(args[portIdx + 1]);
  if (Number.isInteger(parsed) && parsed > 0 && parsed < 65536) {
    port = parsed;
  }
}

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

const { origin } = await startServer({ port });
const targetUrl = barMode ? `${origin}/?mode=bar` : origin;
console.log(`[t3-quota-pulse] Ready -> ${targetUrl}`);

if (shouldOpen) {
  openBrowser(targetUrl);
}
