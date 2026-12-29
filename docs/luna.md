# Luna 兜底命名使用告知

**新安装默认关闭。** 关闭时，Inline 的额度统计、历史和周期面板仍可使用。升级前使用过自动命名的用户也需要主动开启，已有的标题会保留。

## 仅在原生报错后接管

Inline 监听当前 Windows 桌面主进程的本地 Codex 日志。仅当启动后出现 `[ThreadMetadataGenerationService] Failed to generate thread title` 时才考虑调用 Luna。**没有错误日志就不调用，不按时间补跑，也不重试。** 关闭开关不影响 Codex 自己生成标题。

当前报错没有会话 ID。后台每 2 秒增量读取当前桌面进程的日志，不依赖侧栏、当前窗口或文件通知。只有读到原生失败记录后，才会按 UUIDv7 创建时间查找前后 1.5 秒内唯一的主会话，并核对桌面来源、账号、首问和初始标题。日志、首问或索引可以延迟写入，匹配期限为报错后 2 分钟。等待期间切换会话不影响匹配。时间匹配仍有误差，多条候选、超期、来源不明或标题已变时跳过。

如果标题一直未更新，可在 Windows 的 `%LOCALAPPDATA%\Codex\Logs` 或商店应用包的 `LocalCache\Local\Codex\Logs` 搜索上述错误。已知 Windows 报告见 [openai/codex #70173](https://github.com/openai/codex/issues/70173)。桌面日志只在本地匹配，不加入模型提示。

## 开启前请了解

- **会修改原生标题。** 匹配到失败事件时，Inline 判断当前主会话标题是否仍与首问或其截断形式相符，兼容 Markdown 链接显示文本。复核通过后会异步生成简体中文短标题，并通过 Codex 的 thread/name/set 写入。写入前再次读取旧标题，发现变化就跳过。判断依赖文本匹配，手动设置为首问相同内容也可能被覆盖。
- **会使用模型额度。** 需要已登录的 Codex CLI 和 gpt-6-luna 访问权限。每个符合条件的会话在一次后台进程运行期间最多入队一次。重启后不追溯旧报错。
- **会向 Luna 发送首问原文。** 匹配到原生失败后，Inline 从本地会话读取第一条用户消息的文本，包括其中的链接、路径、代码和私有信息。不要在敏感项目中开启。模型根据首问生成结构化标题和描述，Inline 只写入标题。不会额外读取链接目标或附件内容，也不会把后续回复拼入提示。CLI 使用临时只读会话，可能附带自身环境上下文。
- **结果可能不准确。** 子会话、审核会话、账号未知或首问文本为空时跳过。生成结果不合规时保留原名。关闭功能不会撤销已写入的标题，需要时可在 Codex 侧栏手动改名。

## 选择是否开启

在仓库根目录的 PowerShell 中执行所需的一条命令。设置只对这份本地仓库生效，Git 会忽略开关文件。

~~~powershell
# 开启
New-Item -ItemType File -Path .\.inline-luna -Force

# 关闭
Remove-Item -LiteralPath .\.inline-luna -ErrorAction SilentlyContinue
~~~

后台进程启动时读取设置。如果 Inline 已运行，请等当前任务结束，从托盘完全退出 Codex，再按 [README](../README.zh-CN.md#启动和检查) 启动。重复启动脚本可能复用旧进程。

也可在启动前设置环境变量 INLINE_LUNA，优先级高于文件。值 1 开启，0 强制关闭，其他已设置的值按关闭处理。清除变量后恢复文件设置。

~~~powershell
# 查看当前 PowerShell 环境与本地开关合并后的设置
node --input-type=module -e "import {lunaEnabled} from './src/luna.mjs'; console.log(lunaEnabled())"
~~~

输出 true 表示下次从这个环境启动时开启。该命令不会调用模型。运行中的命名日志见 logs/inline-error.txt，Luna 条目仅记录时间、状态和可用的会话 ID 末八位。native-failed 表示发现原生报错，skip-ambiguous 表示候选不唯一，expired-unmatched 表示未及时匹配，skip-existing 表示已有其他标题，poll-failed 表示读取异常。renamed 表示写入成功，skip-unreadable 表示无法回读索引标题，skip-changed 表示未确认写入或标题已变化，generate-failed 表示生成调用失败。

实现见 [后台入口](../src/inline-worker.mjs) 和 [命名模块](../src/luna.mjs)。
