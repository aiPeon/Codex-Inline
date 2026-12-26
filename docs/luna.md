# Luna 兜底命名使用告知

**新安装默认关闭。** 关闭时，Inline 的额度统计、历史和周期面板仍可使用。升级前使用过自动命名的用户也需要主动开启，已有的标题会保留。

## 仅在原生报错后接管

Inline 监听当前 Windows 桌面主进程的本地 Codex 日志。仅当启动后出现 `[ThreadMetadataGenerationService] Failed to generate thread title` 时才考虑调用 Luna。**没有错误日志就不调用，不按时间补跑，也不重试。** 关闭开关不影响 Codex 自己生成标题。

当前报错没有会话 ID。Inline 用日志时间与当前账号已知主会话的 UUIDv7 创建时间做近似匹配，仅处理相差不超过 1.5 秒且唯一匹配的活动会话。事件最多保留 15 秒以便接收稍晚出现的会话信息，过期直接丢弃。匹配可能有误差。并发开聊、切换窗口、日志延迟或客户端改版都可能导致跳过。索引无法读取或标题已变时也会跳过。

如果标题一直未更新，可在 Windows 的 `%LOCALAPPDATA%\Codex\Logs` 或商店应用包的 `LocalCache\Local\Codex\Logs` 搜索上述错误。已知 Windows 报告见 [openai/codex #70173](https://github.com/openai/codex/issues/70173)。桌面日志只在本地匹配，不加入模型提示。

## 开启前请了解

- **会修改原生标题。** 匹配到失败事件时，Inline 判断当前主会话标题是否仍与首问或其截断形式相符，兼容 Markdown 链接显示文本。复核通过后会异步生成简体中文短标题，并通过 Codex 的 thread/name/set 写入。写入前再次读取旧标题，发现变化就跳过。判断依赖文本匹配，手动设置为首问相同内容也可能被覆盖。
- **会使用模型额度。** 需要已登录的 Codex CLI 和 gpt-6-luna 访问权限。每个符合条件的会话在一次后台进程运行期间最多入队一次。重启后不追溯旧报错。
- **会向模型发送主题信息。** Inline 本地读取首问，命名提示只包含固定指令和从预设词表匹配的 2–10 个主题或动作词，不拼入首问原文、链接地址或自定义名称。主题词本身仍可能透露工作内容。CLI 使用临时只读会话，可能附带自身环境上下文。敏感项目建议保持关闭。
- **结果可能不准确。** 子会话、审核会话、账号未知或词不足时跳过。生成结果不合规时保留原名。关闭功能不会撤销已写入的标题，需要时可在 Codex 侧栏手动改名。

## 选择是否开启

在仓库根目录的 PowerShell 中执行所需的一条命令。设置只对这份本地仓库生效，Git 会忽略开关文件。

~~~powershell
# 开启
New-Item -ItemType File -Path .\.inline-luna -Force

# 关闭
Remove-Item -LiteralPath .\.inline-luna -ErrorAction SilentlyContinue
~~~

后台进程启动时读取设置。如果 Inline 已运行，请等当前任务结束，从托盘完全退出 Codex，再按 [README](../README.md#启动和检查) 启动。重复启动脚本可能复用旧进程。

也可在启动前设置环境变量 INLINE_LUNA，优先级高于文件。值 1 开启，0 强制关闭，其他已设置的值按关闭处理。清除变量后恢复文件设置。

~~~powershell
# 查看当前 PowerShell 环境与本地开关合并后的设置
node --input-type=module -e "import {lunaEnabled} from './src/luna.mjs'; console.log(lunaEnabled())"
~~~

输出 true 表示下次从这个环境启动时开启。该命令不会调用模型。运行中的命名日志见 logs/inline-error.txt，Luna 条目仅包含时间、会话 ID 末八位和状态。renamed 表示写入成功，skip-unreadable 表示无法回读索引标题，skip-changed 表示未确认写入或标题已变化，generate-failed 表示生成调用失败。

实现见 [后台入口](../src/inline-worker.mjs) 和 [命名模块](../src/luna.mjs)。
