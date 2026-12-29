# Codex Inline

在 Windows 版 ChatGPT 的 Codex 输入框里显示上下文占用、缓存命中率、5 小时剩余额度和每周剩余额度。底栏 Σ 显示本会话自身累计 Tokens，含缓存输入，子代理另计。悬停上下文或额度可预览，单击固定，再点同一入口或按 Esc 收起。「历史」默认展示近 14 天的模型堆叠柱与区间排行。点柱子看当天，再点会话看消耗构成和子代理。返回保留上层筛选。历史页每次进入默认按 Tokens 降序。第四栏「周期」只按周额度画横条，左侧展示各主模型独用一周的估算和平均命中率。点任一横条展开右侧实际用量，再点收起。会话用量来自本地 Codex 日志，账号额度通过客户端原生服务查询，统计不发起模型请求。新会话显示上下文 0% 和 Σ 0，回到前台时复查额度。原生侧栏由 Codex 管理，历史面板读取最新会话标题。

**可选功能 · [原生优先，Luna 兜底命名的使用告知与开关](docs/luna.md)**

新安装默认关闭。开启后，只有检测到 Codex 桌面端的原生标题生成失败日志、匹配到新会话且标题仍是首问时，Inline 才将首问原文发送给 Luna 生成简体中文短标题，消耗账号额度，并写入 Codex 原生会话名称。只使用统计功能无需开启。

[本次实施与验收进度](docs/inline-progress.md) · [交互规格](docs/inline-usage-spec.md) · [额度刷新、统一启动与图标观察记录](docs/inline-refresh-launch-spec.md)

## 首次安装

在 Windows 上安装 Git、Node.js 22 以上及商店版 Codex。在项目根目录打开 PowerShell。首次安装需要联网获取固定版本的 Dashboard，脚本会应用 patches/dashboard-metrics.patch。现有本地工作目录和已打补丁的依赖可直接复用。

~~~powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Restore-Dashboard.ps1
node --test tests/*.test.mjs codex-dashboard/plugins/codex-dashboard/test/metrics.test.mjs
~~~

## 使用限制

本机任务栏已固定的 Inline 入口、桌面「Codex」和开始菜单「ChatGPT Inline」都通过 `InlineLauncher.exe` 启动，窗口统一归入 `com.openai.codex`。运行 `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Install-InlineLauncher.ps1` 可安装或修复桌面和开始菜单入口，并同步已有 Inline 固定项的图标。脚本按当前系统主题从商店安装包复制对应的官方图标，切换深浅主题后可重跑。脚本不会重新固定图标或修改官方通知维护的开始菜单快捷方式。

完全退出后直接点商店原生「ChatGPT」可能没有调试参数。此时启动器会复用现有进程，输出 `default-profile no-debug`，无法给它补加启动参数。商店原生入口冷启动尚未验证。

保留原账号、原配置、单实例和原任务栏图标。不要另建用户配置目录、另开测试客户端、固定额外图标、恢复独立悬浮窗或依赖手动选会话。避免常驻窗口轮询和重复命名请求。改动前确认是否有其他对话正在工作。

## 启动和检查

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

日常启动可运行以下命令。已配置桌面快捷方式的机器也可以从快捷方式启动。

~~~powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Start-Inline.ps1
Get-Content .\logs\inline-start.log -Tail 8
Get-Content .\logs\inline-error.txt -Tail 10
~~~

如普通版已驻留托盘，先确认没有进行中的任务，再通过托盘完全退出并使用上述入口。关窗口有时只会隐藏到托盘。**不要把 `-RestartId` 当成普通启动参数**。它用于上一次指定任务结束后的交接，在检测到窗口已隐藏时可能结束指定进程。其检查仅依据本地任务记录，不能保证所有活动都已保存。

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
| `codex-dashboard/` | 必需的上游源码，版本 0.1.7，提交 `fde0a8d`。直接导入其中的 metrics.mjs 和 dream.mjs。metrics.mjs 有本地改动，升级时保留 accounts()、sessions(account)、samples、quotaFor 及模型归属和合并逻辑。勿删除或单独挪走。 |
| `Open-Dashboard.cmd`、`Stop-Dashboard.cmd` | 独立浏览器仪表盘的手动入口。内嵌组件不需要启动该服务。 |
| `docs/`、`logs/` | 开发文档及本机运行记录。实机截图和日志未提交。截图与日志可能含私人信息，分享前检查。 |
| `research/` | 仅本地保存的参考仓库，运行时无需加载。Dream Skin 仅部分检出，另存有参考脚本文本。 |
| `legacy/` | 已停用的浮窗原型与旧快捷方式备份，仅本地保存。不要直接运行旧快捷方式。 |

### 统计口径与边界

- 本地数据根目录为 `CODEX_HOME`，默认是 `%USERPROFILE%\.codex`。Dashboard 的 SessionIndex 读取 sessions 和 archived_sessions。上下文取当前会话最近的有效采样，缓存为本会话累计缓存输入除以累计输入。额度显示本地记录的账户剩余比例，可能滞后。
- 周期页默认取最近 4 期，可自选范围。按周额度峰值的相邻增量分段，单一主模型区间中该模型的 Tokens 除以对应累计百分点再乘 100，累计至少 3 个百分点后显示。自动审批作为随附开销，混用、无本地样本和首条快照前的消耗不做分摊。估算受其他设备和日志延迟影响。命中率按有输入的周期取算术平均。
- 周期页按重置时间分段。仅当 5 小时与周窗口上次均已用至少 5%，且同一新快照显示两项均已用 0%，才判定提前恢复。5 小时快照仅用于辅助判定提前重置，常规结算只看周额度到期。各期已用为采样峰值，Token 为本机可读日志合计。日志缺失、删除或其他设备消耗可能影响完整性。
- 额度页排行以重置时间减窗口长度为起点，按本机记录的 tokens 排序。份额不等于官方额度消耗。上下文的首轮、读取、思考、写入为估算，读取包含无法细分的上下文增长。速度按有时间戳的回复文本计算。
- Guardian 通过顶层 parent_thread_id 归入主会话，其他子代理兼容 thread_spawn。上游 metrics.mjs 升级时还需保留首问、回复计时、压缩事件和父级解析。
- 切换视图依赖 DOM 变化，无需发新消息。新对话缺少采样时显示横线。若应用提示会话被其他实例占用，指标移到提示上方；这不会解除占用。收窄时依次精简数字、隐藏缓存和两个倒计时，最窄保留上下文。连一个百分比都放不下时让出原生按钮位置。
- 该实现依赖 Electron 的本机调试接口和页面结构，官方插件登记本身无法挂载底栏。端口仅应监听 `127.0.0.1`。同机其他进程仍可能访问该接口。不要开放到局域网。完全退出带调试参数的客户端才会关闭该端口。
- 页面组件在 `window.__codexInlineV2`。新版统计进程挂载时释放旧组件，检查输出 build=8 表示新版。修改 UI 后需要重启统计进程，普通启动会复用存量进程。无法由当前会话确定账号时不展示该账号的历史与额度。

## 迁移与验收记录

2026-12-26，官方版本 `26.1218.6710.0`。已更新桌面快捷方式的目标参数及工作目录、`%USERPROFILE%\.codex\config.toml` 中 `marketplaces.local-codex-dashboard` 的 source。以后移动工程还需要同步这两处。已安装的插件缓存与工程内上游源码是两份文件。

迁移后原主进程保持不变，统计进程已从新目录重启，实测 `mounted=true`、`ready=true`、`hasThread=true`。此前五条对话交叉测试中，包含只读对话，切换约 150–230 毫秒，数值与本地记录一致。这是历史测试结果，未覆盖每种窗口布局和新版客户端。

下一次修改后请依次验证：

1. 完全退出后从任务栏 Inline 固定项启动，检查是否已有组件和统计进程。再点一次，核对仍只有一个主进程、一个任务栏按钮和一个统计进程。商店原生「ChatGPT」入口的冷启动结果单独记录。
2. 在两条用量不同的历史对话间往返，无须发送消息。确认上下文和缓存随视图变化，空白对话不沿用上一条数据。
3. 检查详情弹层、Esc、模型选择、输入焦点和窄窗口。确认没有遮挡，且调试端口只绑定回环地址。

参考项目包括 [Codex Dashboard](https://github.com/Nobody0803102/codex-dashboard)、[agy-capsule](https://github.com/Lumidarin/agy-capsule)、[Codex Monitor](https://github.com/KevinKE93/Codex-Monitor) 和 [Codex Dream Skin](https://github.com/Fei-Away/Codex-Dream-Skin)。
