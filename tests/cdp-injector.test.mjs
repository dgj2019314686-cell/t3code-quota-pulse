import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import test from 'node:test';
import { CdpHudBridge, isLoopbackUrl, isTargetT3Page } from '../src/cdp-injector.mjs';
import { buildInAppHudScript, HUD_PAYLOAD_VERSION } from '../src/hud-payload.mjs';

test('buildInAppHudScript generates syntactically valid bilingual JavaScript defaulting to English', () => {
  const code = buildInAppHudScript({ sidecarOrigin: 'http://127.0.0.1:4733' });
  assert.ok(code.includes(HUD_PAYLOAD_VERSION));
  assert.ok(code.includes('-webkit-app-region:no-drag'));
  assert.ok(code.includes('__t3qpBridge'));
  assert.ok(code.includes('capsuleRight'));
  assert.ok(code.includes('qb-resize-bar'));
  assert.ok(code.includes('resize-grip'));
  assert.ok(code.includes("lang: 'en'"));
  assert.ok(code.includes("colorMode: 'pace'"));
  assert.ok(code.includes("type: 'setColorMode'"));
  assert.ok(code.includes('pct >= 70'));
  assert.ok(code.includes('pct >= 40'));
  assert.ok(code.includes('Model Quota Board'));
  assert.ok(code.includes('模型额度看板'));
  assert.ok(code.includes("type: 'setLang'"));
  // Syntax check via Function constructor (does not execute)
  assert.doesNotThrow(() => new Function(code));
});

test('isLoopbackUrl enforces loopback-only CDP connections', () => {
  assert.equal(isLoopbackUrl('ws://127.0.0.1:9229/devtools/page/1'), true);
  assert.equal(isLoopbackUrl('http://localhost:9229/json/list'), true);
  assert.equal(isLoopbackUrl('ws://[::1]:9229/devtools/page/1'), true);
  assert.equal(isLoopbackUrl('ws://192.168.1.10:9229/devtools/page/1'), false);
  assert.equal(isLoopbackUrl('ws://evil.example.com:9229/devtools/page/1'), false);
  assert.equal(isLoopbackUrl('not-a-url'), false);
});

test('isTargetT3Page selects T3 Code pages and excludes DevTools and self dashboard', () => {
  assert.equal(
    isTargetT3Page(
      {
        type: 'page',
        title: 'T3 Code (Beta)',
        url: 'http://127.0.0.1:3773/',
        webSocketDebuggerUrl: 'ws://127.0.0.1:9229/devtools/page/AAA'
      },
      { sidecarPort: 4733 }
    ),
    true
  );

  // Exclude DevTools
  assert.equal(
    isTargetT3Page(
      {
        type: 'page',
        title: 'DevTools',
        url: 'devtools://devtools/bundled/inspector.html',
        webSocketDebuggerUrl: 'ws://127.0.0.1:9229/devtools/page/BBB'
      },
      { sidecarPort: 4733 }
    ),
    false
  );

  // Exclude our own Sidecar web UI
  assert.equal(
    isTargetT3Page(
      {
        type: 'page',
        title: 'T3 Quota Pulse',
        url: 'http://127.0.0.1:4733/',
        webSocketDebuggerUrl: 'ws://127.0.0.1:9229/devtools/page/CCC'
      },
      { sidecarPort: 4733 }
    ),
    false
  );

  // Reject non-loopback debugger URL
  assert.equal(
    isTargetT3Page(
      {
        type: 'page',
        title: 'T3 Code',
        url: 'http://127.0.0.1:3773/',
        webSocketDebuggerUrl: 'ws://10.0.0.5:9229/devtools/page/DDD'
      },
      { sidecarPort: 4733 }
    ),
    false
  );
});

// Minimal RFC 6455 mock WebSocket server to verify real end-to-end CDP handshake + injection + binding roundtrip
function sendWsTextFrame(socket, text) {
  const payload = Buffer.from(text, 'utf8');
  let header;
  if (payload.length < 126) {
    header = Buffer.from([0x81, payload.length]);
  } else if (payload.length < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(payload.length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(payload.length), 2);
  }
  socket.write(Buffer.concat([header, payload]));
}

function parseMaskedFrames(buf, onText) {
  let offset = 0;
  while (offset + 2 <= buf.length) {
    const b1 = buf[offset + 1];
    const masked = (b1 & 0x80) !== 0;
    let len = b1 & 0x7f;
    let cursor = offset + 2;
    if (len === 126) {
      if (cursor + 2 > buf.length) break;
      len = buf.readUInt16BE(cursor);
      cursor += 2;
    } else if (len === 127) {
      if (cursor + 8 > buf.length) break;
      len = Number(buf.readBigUInt64BE(cursor));
      cursor += 8;
    }
    const maskLen = masked ? 4 : 0;
    if (cursor + maskLen + len > buf.length) break;
    const mask = masked ? buf.subarray(cursor, cursor + 4) : null;
    cursor += maskLen;
    const data = Buffer.from(buf.subarray(cursor, cursor + len));
    if (mask) {
      for (let i = 0; i < data.length; i += 1) data[i] ^= mask[i % 4];
    }
    const opcode = buf[offset] & 0x0f;
    if (opcode === 1) onText(data.toString('utf8'));
    offset = cursor + len;
  }
  return buf.subarray(offset);
}

test('CdpHudBridge attaches to mock CDP target, injects HUD, pushes payload, and handles binding actions', async () => {
  const receivedMethods = [];
  const receivedActions = [];
  let wsSocket = null;

  const mockServer = http.createServer((req, res) => {
    if (req.url === '/json/list') {
      const addr = mockServer.address();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify([
          {
            id: 'PAGE-T3-1',
            type: 'page',
            title: 'T3 Code (Beta)',
            url: 'http://127.0.0.1:3773/',
            webSocketDebuggerUrl: `ws://127.0.0.1:${addr.port}/devtools/page/PAGE-T3-1`
          }
        ])
      );
      return;
    }
    res.writeHead(404);
    res.end();
  });

  mockServer.on('upgrade', (req, socket) => {
    wsSocket = socket;
    const key = req.headers['sec-websocket-key'];
    const accept = crypto
      .createHash('sha1')
      .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
      .digest('base64');
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
    );

    let acc = Buffer.alloc(0);
    socket.on('data', (chunk) => {
      acc = Buffer.concat([acc, chunk]);
      acc = parseMaskedFrames(acc, (text) => {
        const msg = JSON.parse(text);
        receivedMethods.push(msg.method);
        sendWsTextFrame(socket, JSON.stringify({ id: msg.id, result: { ok: true } }));
      });
    });
  });

  await new Promise((r) => mockServer.listen(0, '127.0.0.1', r));
  const cdpPort = mockServer.address().port;

  const bridge = new CdpHudBridge({
    cdpPort,
    sidecarOrigin: 'http://127.0.0.1:4733',
    sidecarPort: 4733,
    logger: { log() {}, warn() {} },
    getPayload: async () => ({
      ok: true,
      quota: { status: 'ok', pools: [{ name: 'Gemini Models', fiveHour: { remainingPct: 44 }, weekly: { remainingPct: 86 } }] }
    }),
    onAction: async (msg) => {
      receivedActions.push(msg);
    }
  });

  try {
    await bridge.scanAndAttach();
    assert.equal(bridge.getStatus().attachedCount, 1);
    assert.ok(receivedMethods.includes('Runtime.addBinding'));
    assert.ok(receivedMethods.includes('Page.addScriptToEvaluateOnNewDocument'));
    assert.ok(receivedMethods.filter((m) => m === 'Runtime.evaluate').length >= 2);

    // Simulate user clicking "toggleDemo" and switching language inside the injected T3 Code HUD
    sendWsTextFrame(
      wsSocket,
      JSON.stringify({
        method: 'Runtime.bindingCalled',
        params: { name: '__t3qpBridge', payload: JSON.stringify({ type: 'toggleDemo' }) }
      })
    );
    sendWsTextFrame(
      wsSocket,
      JSON.stringify({
        method: 'Runtime.bindingCalled',
        params: { name: '__t3qpBridge', payload: JSON.stringify({ type: 'setLang', lang: 'zh' }) }
      })
    );
    sendWsTextFrame(
      wsSocket,
      JSON.stringify({
        method: 'Runtime.bindingCalled',
        params: { name: '__t3qpBridge', payload: JSON.stringify({ type: 'setColorMode', colorMode: 'remaining' }) }
      })
    );
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(receivedActions.length, 3);
    assert.equal(receivedActions[0].type, 'toggleDemo');
    assert.equal(receivedActions[1].type, 'setLang');
    assert.equal(receivedActions[1].lang, 'zh');
    assert.equal(receivedActions[2].type, 'setColorMode');
    assert.equal(receivedActions[2].colorMode, 'remaining');
  } finally {
    bridge.stop();
    try { wsSocket?.destroy(); } catch {}
    await new Promise((r) => mockServer.close(r));
  }
});
