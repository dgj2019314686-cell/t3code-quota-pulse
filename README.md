# T3 Quota Pulse

> 面向 **T3 Code 桌面端** 的 **5 小时 & 每周（7 天）模型剩余额度** 应用内顶栏 HUD 与独立 Sidecar 仪表盘。

灵感来自 `antigravity-context-viewer` 的顶栏实时配额体验，专为 **T3 Code** 打造：支持 **路线 2A（无损 CDP 热注入，直接显示在 T3 Code 桌面端应用内顶栏，完全不修改 `app.asar`）** 以及 **路线 1（独立 Web 精密仪表盘）**。

只依赖 **Node.js 22.5+ 内置模块（零 npm 依赖）** 与官方 `agy usage --json` 命令。

---

## 核心特性

- **直接显示在 T3 Code 桌面端应用内（路线 2A · CDP 零侵入热注入）**：
  - 顶栏复刻 `antigravity-context-viewer` 经典 **20px 环形进度圈 + 紧凑双行 `5h xx% / 7d xx%`**，透明贴合原生标题栏，点击 **0ms 瞬开** 同款「模型额度看板」；
  - **完全不改 `app.asar`**，T3 Code Beta 频繁自动更新也不会失效；
  - **100% 免疫 Electron CSP 限制**（通过 CDP `Runtime.addBinding` + 主动推送双向通信，无需跨域 fetch 或 iframe）；
  - 内置 `-webkit-app-region: no-drag`，支持按住左侧 `⋮⋮` **沿顶栏水平拖拽调整位置并记住偏移**，自动跟随 T3 Code 浅色薄荷 / 暗灰深色主题，刷新/重连自动保活。
- **三级健康状态色（安全绿 / 轻微不健康橙 / 危险红）**：
  - **安全绿色（`#18A878` / `#16A34A`）**：余量充足且配速均衡/宽裕（`diff >= -4%` 且余量 `> 35%`）；
  - **轻微不健康橙色（`#F59E0B`）**：余量偏低（`<= 35%`）或消耗偏快（`diff` 处于 `-20% ~ -5%`）；
  - **危险红色（`#EF4444`）**：余量告急（`<= 15%` / 已耗尽）或严重超耗（`diff < -20%`）。
- **20 格圆角分段进度条 + 预期时间游标 + 同池模型墙 + 其他共享额度池折叠展开**。
- **低频防风控保护**：默认 5 分钟自动刷新（最低限制 120 秒）+ 手动刷新 10 秒防抖冷却，只调用官方公开命令 `agy usage --json`。

---

## 快速开始

### 环境要求

- **Node.js >= 22.5.0**（使用内置 `node:sqlite`、原生 `WebSocket` 与 `http`，无需 `npm install`）
- 本机已安装官方 Antigravity CLI (`agy`)

### 方式一：直接在 T3 Code 桌面端应用内显示（推荐 · 路线 2A）

1. 先**完全退出**当前运行中的 T3 Code 桌面端（包括系统托盘图标，否则 Electron 单实例锁会复用旧进程而无法开启本地调试端口）。
2. 双击根目录下的 **`launch-t3code.bat`**（或在终端运行）：
   ```bash
   node bin/cli.mjs --launch-t3
   ```
3. T3 Code 启动后，顶栏会自动出现 **`5H / 7D` 实时额度胶囊**，点击即可在应用内展开双同心仪表盘；按住胶囊左侧 `⋮⋮` 可沿顶栏自由左右拖动调整位置。

#### 一键创建桌面快捷方式（Windows）

在 PowerShell 中运行一次：

```powershell
powershell -ExecutionPolicy Bypass -File .\create-desktop-shortcut.ps1
```

会在桌面生成使用 T3 Code 原版图标的 **`T3 Code (Quota HUD)`** 快捷方式，以后双击它就和打开原版 T3 Code 一样顺手。

### 方式二：独立 Web 仪表盘 / 迷你悬浮条（路线 1）

```bash
node bin/cli.mjs --open            # 启动并打开完整仪表盘 (http://127.0.0.1:4733)
node bin/cli.mjs --open --bar      # 直接以 48px 迷你悬浮顶栏模式打开
node bin/cli.mjs --attach          # 附着到已带 --remote-debugging-port=9229 启动的 T3 Code
```

### 启用真实 5H / 7D 剩余额度

由于 T3 Code 将内部 Provider 登录目录与命令行隔离，首次使用需在终端执行一次官方登录：

```bash
agy login
```

完成浏览器授权后，在 T3 Code 应用内胶囊面板或网页仪表盘点 **「刷新」**，即可实时显示你账号真实的 5 小时与每周剩余额度。

> 未登录前可点击 **「预览效果 / 预览仪表盘效果」** 立即体验完整双环仪表盘与多池切换。

---

## 架构说明

```text
T3 Code (~/.t3/userdata/statev2.sqlite, 只读) ──┐
                                                ├──▶ src/server.mjs (127.0.0.1:4733)
官方 CLI (agy usage --json, 低频冷却保护) ───────┘         │
                                                          ├──▶ src/cdp-injector.mjs ──(CDP 双向通道)──▶ T3 Code 桌面端顶栏 Shadow DOM HUD
                                                          ├──▶ public/ (完整 Precision Bento Web 面板)
                                                          └──▶ /inject.user.js (浏览器版 T3 Web 顶栏脚本)
```

- **[bin/cli.mjs](bin/cli.mjs)**：统一 CLI 启动器（`--launch-t3`、`--attach`、`--open`、`--bar`、`--cdp-port`、`--port`）。
- **[src/hud-payload.mjs](src/hud-payload.mjs)**：注入到 T3 Code 桌面端的自包含 Shadow DOM 顶栏胶囊与双环下拉仪表盘。
- **[src/cdp-injector.mjs](src/cdp-injector.mjs)**：基于 Node 原生 `WebSocket` 的零依赖 CDP 注入器与多窗口守护桥。
- **[src/quota-adapter.mjs](src/quota-adapter.mjs)**：官方 `agy usage --json` 多结构解析器、5H/7D 配速计算与冷却保护。
- **[src/collector.mjs](src/collector.mjs)**：只读感知 T3 Code 当前活跃会话模型与已配置 Provider 实例。
- **[launch-t3code.bat](launch-t3code.bat)** / **[create-desktop-shortcut.ps1](create-desktop-shortcut.ps1)**：Windows 一键启动器与桌面快捷方式脚本。

---

## 测试

```bash
npm test       # 运行配额解析、配速计算与模拟 CDP 全链路注入单元测试
npm run check  # 自检本机 T3 Code 与 agy 连接状态
```

## License

MIT
