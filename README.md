# T3 Quota Pulse

> 面向 **T3 Code** 的零侵入 **5 小时 & 每周（7 天）模型剩余额度** 精密仪表盘与轻量 Sidecar。

灵感来自 `antigravity-context-viewer` 的顶栏实时配额体验，专为 **T3 Code 桌面端 / Web 端** 重新打造：不修改 T3 Code 的 `app.asar`、不写入任何数据库、不触碰未公开私有接口，只依赖 **Node.js 22.5+ 内置模块（零 npm 依赖）** 与官方 `agy usage --json` 命令。

---

## 核心特性

- **双同心 SVG 弧形仪表盘（5H & 7D）**：外环显示剩余额度百分比，内虚线环显示周期剩余时间比例，一眼看出当前消耗是**宽裕、均衡还是偏紧**。
- **20 格精密刻度条 + 时间游标 + 实时倒计时**：直观呈现重置时间、倒计时与中文配速洞察。
- **多共享额度池即时切换**：支持鼠标点击或按数字键 `1`–`9` 切换不同模型共享池（如 `Gemini Models`、`Claude and GPT models`），并自动高亮 T3 Code 当前活跃会话正在使用的模型。
- **精密双主题（陶瓷浅色 / 曜石深色）**：支持跟随系统与手动三态切换，全程 `tabular-nums` 等宽数字零抖动。
- **迷你悬浮顶栏模式（`/?mode=bar`）& 浏览器版顶栏脚本（`/inject.user.js`）**：既能缩成一条 48px 悬浮胶囊条放在 T3 Code 桌面端上方，也能通过油猴脚本零侵入挂进浏览器版 T3 Code（`127.0.0.1:3773`）顶栏。
- **低频防风控保护**：默认 5 分钟自动刷新（最低限制 120 秒）+ 手动刷新 10 秒防抖冷却，遵循官方使用规范，避免高频轮询触发账号风控。

---

## 快速开始

### 环境要求

- **Node.js >= 22.5.0**（使用内置 `node:sqlite` 与原生 HTTP 服务，无需 `npm install`）
- 本机已安装官方 Antigravity CLI (`agy`)

### 1. 启动仪表盘

```bash
git clone https://github.com/dgj2019314686-cell/t3code-quota-pulse.git
cd t3code-quota-pulse
node bin/cli.mjs --open
```

Windows 用户也可以直接双击根目录下的 `start.bat`。

常用启动选项：

```bash
node bin/cli.mjs --open            # 启动并打开完整仪表盘 (http://127.0.0.1:4733)
node bin/cli.mjs --open --bar      # 直接以 48px 迷你悬浮顶栏模式打开
node bin/cli.mjs --port 4800       # 指定自定义本地端口
```

### 2. 登录官方 `agy` 以读取真实 5H / 7D 剩余额度

由于 T3 Code 将内部 Provider 登录目录与命令行隔离，首次使用需在终端执行一次官方登录：

```bash
agy login
```

完成浏览器授权后，回到仪表盘点击 **「我已登录，立即同步」**（或按快捷键 `R`），即可实时拉取账号真实的 5 小时与每周剩余额度。

> 尚未登录时，也可点击页面上的 **「预览仪表盘效果」**（或右上角设置弹窗中的开关）体验完整的双环仪表盘与多池切换交互。

---

## 快捷键

| 按键 | 功能 |
| :--- | :--- |
| `R` | 立即刷新额度 |
| `M` | 切换完整仪表盘 / 迷你悬浮顶栏模式 |
| `1` – `9` | 快速切换不同共享额度池 |

---

## 架构说明

```text
T3 Code (~/.t3/userdata/statev2.sqlite, 只读) ──┐
                                                ├──▶ src/server.mjs (127.0.0.1:4733) ──▶ Precision Bento HUD (public/)
官方 CLI (agy usage --json, 低频冷却保护) ───────┘                                    └──▶ /inject.user.js (T3 Web 顶栏脚本)
```

- **[bin/cli.mjs](bin/cli.mjs)**：命令行启动器（支持 `--port`、`--open`、`--bar`）。
- **[src/collector.mjs](src/collector.mjs)**：只读检测 T3 Code 当前活跃会话模型与已配置 Provider 实例。
- **[src/quota-adapter.mjs](src/quota-adapter.mjs)**：官方 `agy usage --json` 多结构解析器、5H/7D 配速计算与冷却保护。
- **[src/server.mjs](src/server.mjs)**：仅绑定本机回环地址的零依赖 Sidecar HTTP 服务。
- **[public/](public/)**：原生现代 Web 前端（SVG 双同心弧形仪表盘、Declarative Popover & Dialog、`light-dark()` 双主题、零外部框架）。

---

## 测试与开发

```bash
npm test    # 运行单元测试（quota 解析器与配速计算边界测试）
npm run check  # 自检本机 T3 Code 与 agy 连接状态
```

---

## 路线图

- [x] **路线 1**：零侵入本地 Sidecar + Precision Bento HUD + 迷你悬浮条 + T3 Web 顶栏注入脚本
- [ ] **路线 2A**：面向 T3 Code 桌面端的无损 CDP 热注入桥（不修改 `app.asar`、升级不失效）
- [ ] **多 Provider 额度扩展**：适配 Claude Code / Codex 5H & 7D 滚动限额

## License

MIT
