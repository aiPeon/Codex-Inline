# Contributing / 参与维护

Please include the Windows, desktop, Node and Inline build versions, reproduction steps, expected result and observed behavior. Synthetic session records make useful regression cases. Reports in English or Chinese are welcome.

## Local checks

After cloning, run these from the repository root in PowerShell. The first two commands need neither Chrome nor a signed-in client.

~~~powershell
node --test "tests/*.test.mjs"
node examples/demo.mjs
node tests/refresh-smoke.mjs
powershell.exe -NoProfile -ExecutionPolicy Bypass -File tests/launcher.ps1
~~~

The UI smoke test uses headless Chrome with a temporary profile. Set `CHROME_PATH` if Chrome is installed elsewhere. The launcher test uses temporary shortcuts and Windows Shell COM. The separate `tests/inline-smoke.mjs` interacts with the actual desktop and requires the matching `CODEX_THREAD_ID`. Keep it out of unattended CI.

For changes to session indexing, test duplicate responses, unknown accounts and archived sessions. For renderer changes, verify account transitions, keyboard focus and stale responses. Keep the title helper opt-in. Never submit private prompts, session files, debugging endpoints, screenshots of real threads or token-bearing logs.

安全问题请优先使用仓库的私密漏洞报告功能（如已开启）。若无私密入口，请只公开请求联系渠道，不要公开敏感细节。演示和测试均应使用虚构数据。

For sensitive reports use GitHub private vulnerability reporting if available. Otherwise request a private contact channel without disclosing details.
