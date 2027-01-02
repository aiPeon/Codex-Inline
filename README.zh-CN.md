# Codex Inline · [v0.2.0](CHANGELOG.md)
[English](README.md) · [测试与贡献](CONTRIBUTING.md) · [第三方依赖](THIRD_PARTY.md)

为 Windows 版 Codex 提供两个可独立开关的功能，**星球模型选择器**和**状态栏用量统计**。

双击 [Inline-Features.cmd](Inline-Features.cmd)，输入编号并回车。选择保存在本机，运行中的 Inline 会自动应用。

| 1 · 默认 | 2 | 3 | 4 |
| --- | --- | --- | --- |
| 两项全开 | 只开星球菜单 | 只开用量统计 | 两项全关 |

关闭星球菜单即可使用原生选择器。两项全关时后台仍在运行，Luna 命名另行设置。环境变量 `CODEX_INLINE_ORBIT=0` 会强制关闭星球菜单。

## 模型选择器美化 · Orbit

点击输入框旁的模型按钮打开卡片。图中选中的是 Terra「高」档，左右分别是 Luna 和 Sol。

<p align="center"><img src="docs/demo/orbit-picker.png" width="400" alt="Terra 选择卡片，中央为地球，两侧为月球和太阳，底部为四个思考档位和持续模式按钮"></p>

| 操作 | 怎么做 |
| --- | --- |
| 调整思考强度 | 按住中央天体或上下空白，左拖降低，右拖提高，松手应用。也可直接点击或横拖底部档位图标。 |
| 切换模型 | 在天体区滚动滚轮，或点击左右邻星。也可以按住邻星向中间拖。从中央起拖，即使拖到边缘也只会调档。 |
| 查看其他版本 | 点击顶部模型名称，打开原生菜单。 |
| 持续模式 | **目前只有 Astra 能点击 ∞ 开启或关闭持续模式**。Sol、Terra 和 Luna 的灰色 ∞ 仅支持悬停预览。 |
| 收起卡片 | 轻点中央天体或按 Esc。 |

### 四个模型的强度预览

下图以轻度、中、高、Max 四档为例，实际档位跟随原生菜单。

![Astra 从深空逐渐形成螺旋星系，开启持续模式后变为黑洞](docs/demo/orbit-astra.png)

![Sol 从暗红色太阳逐渐变亮，持续模式仅预览蓝色日冕](docs/demo/orbit-sol.png)

![Terra 从夜晚的城市灯火过渡到完整白昼，持续模式仅预览流浪地球](docs/demo/orbit-terra.png)

![Luna 从暗月过渡到满月，持续模式仅预览银蓝月晕](docs/demo/orbit-luna.png)

## 状态栏用量统计

在模型按钮旁查看上下文占用、缓存命中率、会话累计 Tokens、5 小时和每周剩余额度。切换会话即可更新，无需发送消息。

![模拟输入框内的真实额度面板，展示两个额度窗口和会话排行](docs/demo/quota.png)

**为什么底栏显示 1K，排行却显示 1.4K？** 图中使用模拟数据。主会话审查代码消耗 1,000 Tokens，测试子代理另用 400。底栏 Σ 只算主会话，历史和排行把子代理归回主会话。同一响应同时出现在活动和归档日志里只计算一次。

悬停预览，单击固定，按 Esc 收起。「历史」默认展示近 14 天，可按日期、模型、会话逐层查看。「周期」按周额度重置时间分段，点横条查看模型用量。统计不调用模型。

这是独立的社区实验项目，与 OpenAI 无隶属关系。依赖 Electron 本机调试接口、页面结构和客户端内部服务，升级后可能失效。**仅在可信机器上运行**，同机进程可能访问调试接口。

**可选功能 · [原生优先，Luna 兜底命名的使用告知与开关](docs/luna.md)**

新安装默认关闭。开启后，只有检测到 Codex 桌面端的原生标题生成失败日志、匹配到新会话且标题仍是首问时，Inline 才将首问原文发送给 Luna 生成简体中文短标题，消耗账号额度，并写入 Codex 原生会话名称。只使用统计功能无需开启。

[本次实施与验收进度](docs/inline-progress.md) · [交互规格](docs/inline-usage-spec.md) · [额度刷新、统一启动与图标观察记录](docs/inline-refresh-launch-spec.md)

## 首次安装

安装 Git、Windows PowerShell 和 Node.js 22 以上版本，无需 npm install。先审阅脚本，再逐条执行，任一步失败即停止。克隆后即可离线运行演示和测试。演示使用临时目录，无需账号或桌面客户端。

~~~powershell
git clone https://github.com/aiPeon/Codex-Inline.git
Set-Location Codex-Inline
node examples/demo.mjs
~~~

预期底栏 1,000 Tokens、缓存命中率 75%，历史合计 1,400 Tokens。演示同时检查账号隔离和归档去重。

## 可选浏览器仪表盘

运行 `Open-Dashboard.cmd` 打开本机面板，无需启动桌面调试。可选近期会话，查看速度、缓存、上下文、用量和配额。日、周、月按 UTC+8 汇总，周一为每周起点。支持简体中文、繁体中文和英文。请勿分享随机访问地址。关闭标签页后服务仍运行，使用 `Stop-Dashboard.cmd` 停止。

## 可选快捷方式

先备份原快捷方式。运行 `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Install-InlineLauncher.ps1` 可安装或修复桌面和开始菜单入口，并同步已有 Inline 固定项的图标。脚本按当前系统主题从商店安装包复制对应的官方图标，切换深浅主题后可重跑。脚本不会重新固定图标或修改官方通知维护的开始菜单快捷方式。

完全退出后直接点商店原生「ChatGPT」可能没有调试参数。此时启动器会复用现有进程，输出 `default-profile no-debug`，无法给它补加启动参数。在商店版 26.1218.6710.0 上已验证原生冷启动，结果为 `default-profile no-debug`。

## 启动和检查

安装并登录 Microsoft Store 版客户端。保存任务并通过托盘完全退出，再用普通用户执行以下命令。环境变量会让本次新启动的进程关闭 Luna。

~~~powershell
$env:INLINE_LUNA = '0'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Start-Inline.ps1
~~~

需要 Windows、已安装的 `OpenAI.Codex` 商店应用、Windows PowerShell 和 Node.js 22 以上。开发环境使用 Node.js 26。无需 npm install。以下命令在普通桌面用户的 PowerShell 运行。受限沙箱可能看不见桌面进程或无法连接本机端口。

~~~powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Start-Inline.ps1 -Check
~~~

| 检查结果 | 含义 |
| --- | --- |
| `stopped` | 未发现运行中的客户端。 |
| `default-profile no-debug` | 普通版已运行，未开启本机调试接口。重复启动不会生成第二个实例。 |
| `window=… worker=… loopback=127.0.0.1` | 已识别主进程和本机端口。worker 为空说明未找到统计进程。 |
| `mounted:true`、`ready:true` | 已挂入页面并收到数据。查看已有对话时还应检查 `hasThread:true`。 |

故障排查时可在本机查看日志，分享前删除私人信息。

~~~powershell
Get-Content .\logs\inline-start.log -Tail 8
Get-Content .\logs\inline-error.txt -Tail 10
~~~

如普通版已驻留托盘，先确认没有进行中的任务，再通过托盘完全退出并使用上述入口。关窗口有时只会隐藏到托盘。**不要把 `-RestartId` 当成普通启动参数**。它用于上一次指定任务结束后的交接，在检测到窗口已隐藏时可能结束指定进程。其检查仅依据本地任务记录，不能保证所有活动都已保存。

完全退出客户端后，从商店原入口启动即可停用。卸载时移除 Inline 快捷方式，如有 `legacy/shortcuts` 备份，先恢复原快捷方式再删除仓库目录。已经写入的标题会保留。

## 实现与文件

| 路径 | 用途 |
| --- | --- |
| `Start-Inline.ps1` | 识别官方应用、复用默认实例、校验随机回环端口的所属进程、启动一个统计进程。 |
| `src/inline-worker.mjs` | 通过本机 CDP 连接官方页面，监听日志变化，按会话 ID 返回指标。另有定时刷新和断线检查。 |
| `src/inline-ui.mjs` | 输入框底栏组件、详情弹层、切换监听。优先使用输入框所属会话 ID，再读取选中侧栏项。拒绝旧会话迟到的响应。 |
| `src/cycles.mjs`、`src/cycle-ui.mjs` | 从同账号额度快照重建周期，按响应去重并汇总模型用量。依赖 metrics.mjs 的 windows 索引。 |
| `src/labels.mjs` | 仅在历史面板缺少原生标题时生成临时名称。 |
| `src/usage.mjs`、`src/history-ui.mjs`、`src/inline.css` | 本地统计与账号隔离、历史视图、底栏及面板样式。 |
| `tests/usage.test.mjs`、`tests/inline-smoke.mjs` | 模拟日志测试及当前会话内的交互测试。后者要求唯一宿主和 CODEX_THREAD_ID 匹配，会操作用量面板。 |
| `src/inline-check.mjs` | 查询组件状态，以及一次性交接时检查任务结束状态。 |
| `src/TaskWin.cs` | 统一管理 Inline 快捷方式和主窗口的 AppUserModelID，写入后读回校验。 |
| `src/metrics.mjs`、`src/desktop.mjs` | 增量索引本机会话和归档，按账号合并，筛选桌面页面并执行状态检查。 |
| `src/panel-server.mjs`、`src/panel-stats.mjs`、`src/panel.mjs` | 本地浏览器服务、统计汇总及三语面板。 |
| `Open-Dashboard.cmd`、`Stop-Dashboard.cmd` | 独立浏览器仪表盘的手动入口。内嵌组件不需要启动该服务。 |
| `docs/`、`logs/` | 开发文档及本机运行记录。实机截图和日志未提交。截图与日志可能含私人信息，分享前检查。 |
| `research/` | 仅本地保存的参考仓库，运行时无需加载。Dream Skin 仅部分检出，另存有参考脚本文本。 |
| `legacy/` | 已停用的浮窗原型与旧快捷方式备份，仅本地保存。不要直接运行旧快捷方式。 |

### 统计口径与边界

- 本地数据根目录为 `CODEX_HOME`，默认是 `%USERPROFILE%\.codex`。内置 SessionIndex 读取 sessions 和 archived_sessions。上下文取当前会话最近的有效采样，缓存为本会话累计缓存输入除以累计输入。额度取桌面服务和本地记录中各窗口最新的采样，可能滞后。
- 周期页默认取最近 4 期，可自选范围。按周额度峰值的相邻增量分段，单一主模型区间中该模型的 Tokens 除以对应累计百分点再乘 100，累计至少 3 个百分点后显示。自动审批作为随附开销，混用、无本地样本和首条快照前的消耗不做分摊。估算受其他设备和日志延迟影响。命中率按有输入的周期取算术平均。
- 周期页按重置时间分段。若周重置时刻向后移动超过一分钟，且推算出的新周期起点落在前后两次采样之间，则识别为提前重置。各期已用为采样峰值，Token 为本机可读日志合计。日志缺失、删除或其他设备消耗可能影响完整性。
- 额度页排行以重置时间减窗口长度为起点，按本机记录的 tokens 排序。份额不等于官方额度消耗。上下文的首轮、读取、思考、写入为估算，读取包含无法细分的上下文增长。速度按有时间戳的回复文本计算。
- Guardian 通过顶层 parent_thread_id 归入主会话，其他子代理兼容 thread_spawn。内置索引记录首问、回复计时、压缩事件和父级解析。
- 切换视图依赖 DOM 变化，无需发新消息。新对话缺少采样时显示横线。若应用提示会话被其他实例占用，指标移到提示上方；这不会解除占用。收窄时依次精简数字、隐藏缓存和两个倒计时，最窄保留上下文。连一个百分比都放不下时让出原生按钮位置。
- 该实现依赖 Electron 的本机调试接口和页面结构，官方插件登记本身无法挂载底栏。端口仅应监听 `127.0.0.1`。同机其他进程仍可能访问该接口。不要开放到局域网。完全退出带调试参数的客户端才会关闭该端口。
- 页面组件在 `window.__codexInlineV2`。新版统计进程挂载时释放旧组件，本次核验为 build 13。修改 UI 后需要重启统计进程，普通启动会复用存量进程。无法由当前会话确定账号时不展示该账号的历史与额度。

## 历史记录（仅适用于当时的本机配置）

2026-12-29，商店版 `26.1218.6710.0`、Node.js `26.13.1`，关闭 Luna。已验证 Inline 冷启动、重复启动复用同一统计进程、仅监听回环地址、切换两条已有对话和打开空白对话。界面测试记录见[更新记录](CHANGELOG.md)。

2026-12-26，官方版本 `26.1218.6710.0`。当时原主进程保持不变，统计进程已从新目录重启，实测 `mounted=true`、`ready=true`、`hasThread=true`。此前五条对话交叉测试中，包含只读对话，切换约 150–230 毫秒，数值与本地记录一致。这是历史测试结果，未覆盖每种窗口布局和新版客户端。

手动回归步骤

1. 完全退出后从任务栏 Inline 固定项启动，检查是否已有组件和统计进程。再点一次，核对仍只有一个主进程、一个任务栏按钮和一个统计进程。商店原生「ChatGPT」入口的冷启动结果单独记录。
2. 在两条用量不同的历史对话间往返，无须发送消息。确认上下文和缓存随视图变化，空白对话不沿用上一条数据。
3. 检查详情弹层、Esc、模型选择、输入焦点和窄窗口。确认没有遮挡，且调试端口只绑定回环地址。

参考项目包括 [Codex Dashboard](https://github.com/Nobody0803102/codex-dashboard)、[agy-capsule](https://github.com/Lumidarin/agy-capsule)、[Codex Monitor](https://github.com/KevinKE93/Codex-Monitor) 和 [Codex Dream Skin](https://github.com/Fei-Away/Codex-Dream-Skin)。

## 维护与许可

见[测试和贡献指南](CONTRIBUTING.md)、[更新记录](CHANGELOG.md)及[发布检查表](docs/release.md)。原有迁移、交互及实机测试记录保留在 [docs](docs/) 中，历史结论仅针对当时版本。

原创部分采用 [MIT](LICENSE)。外部应用及图标各自遵循原有条款，详见[第三方说明](THIRD_PARTY.md)。
