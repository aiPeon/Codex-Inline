# Codex Inline · [v0.2.0](CHANGELOG.md)

[简体中文](README.zh-CN.md) · [Test and contribute](CONTRIBUTING.md) · [Dependencies](THIRD_PARTY.md)

Two independent options for **Codex on Windows** — a celestial model picker and a usage strip beside the composer. The interface is in Chinese.

Double-click [Inline-Features.cmd](Inline-Features.cmd), enter a number and press Enter. Inline saves the choice locally and applies it while running.

| 1 · Default | 2 | 3 | 4 |
| --- | --- | --- | --- |
| Both | Orbit only | Usage only | Both off |

Turning off Orbit restores the native picker. With both off, the worker stays running. Luna title recovery has its own setting. The `CODEX_INLINE_ORBIT=0` environment variable overrides the picker choice.

## Orbit model picker

Click the model button beside the composer to open the picker. This example shows Terra at High effort, with Luna on the left and Sol on the right.

<p align="center"><img src="docs/demo/orbit-picker.png" width="400" alt="Terra picker with Earth between the Moon and Sun, four effort icons and the Persistent button"></p>

| Action | How to use the picker |
| --- | --- |
| Adjust reasoning effort | Drag the central body or the space above or below it. Move left to decrease effort or right to increase it. Release to apply. You can also click or drag across the bottom icons. |
| Switch models | Scroll over the sky, click a neighboring body or drag it toward the center. A drag that starts in the center only adjusts effort, even if you reach the edge. |
| See other versions | Click the model name at the top to open the native menu. |
| Toggle Persistent | **Only Astra currently supports clicking ∞ to turn Persistent on or off.** On Sol, Terra and Luna, hover over the gray ∞ to preview the animation. |
| Close the picker | Click the central body or press Esc. |

### Reasoning effort previews

These examples use four effort levels. The picker follows the levels available in Codex.

![Astra grows from a star field into a spiral galaxy and becomes a black hole in Persistent mode](docs/demo/orbit-astra.png)

![Sol brightens from red to gold with a preview of a blue corona](docs/demo/orbit-sol.png)

![Terra changes from city lights at night to full daylight with a preview of Earth in flight](docs/demo/orbit-terra.png)

![Luna waxes from a dark moon to a full moon with a preview of a silver halo](docs/demo/orbit-luna.png)

## Usage strip

Track context usage, cache hits, thread tokens and remaining five-hour and weekly quota. Switch threads to update the numbers without sending a prompt.

![The real quota panel in a simulated composer, showing five-hour and weekly balances and a thread ranking](docs/demo/quota.png)

*Simulated data, real Inline component.* The composer counts 1,000 tokens for the review itself. History groups the 400-token test agent under that review. Its total is 1,400, even if the same response appears in both active and archived logs.

| Question | Where to look |
| --- | --- |
| How full is this conversation? | Hover over context (上下文) for usage, cached input and estimates of what occupies the window. |
| Can I start another long task? | Open quota (额度) for five-hour and weekly balances, reset countdowns and local thread rankings. |
| Which work used the most tokens? | Pin the panel with a click. In history (历史), select a day, model and thread to see agent contributions. Esc closes it. |
| How has usage changed across weeks? | Cycles (周期) groups samples by reset times. Model estimates omit ambiguous intervals and require at least three measured percentage points. |

**Experimental, independent community project.** No OpenAI affiliation. Inline depends on the desktop DOM, internal app services and Electron debugging. Desktop updates can break it.

## Try it with synthetic data

Use Git, Windows PowerShell and Node.js 22 or newer. No npm install. The log reader, desktop connection and browser dashboard are built in. After cloning, the demo and tests run offline. Review the scripts first. Run each step only if the previous one succeeds.

~~~powershell
git clone https://github.com/aiPeon/Codex-Inline.git
Set-Location Codex-Inline
node examples/demo.mjs
~~~

The demo uses a temporary directory and needs no login or running desktop. It checks account separation, duplicate responses and child totals.

~~~text
Composer  | 1000 tokens | 75% cached input
History   | 1400 tokens | review 1000 + tests 400
~~~

## Run on your desktop

The [v0.1.0 checks](CHANGELOG.md) covered Store build `26.1218.6710.0` with Node.js `26.13.1`, including cold start, repeat launch and switching conversations.

Install the Microsoft Store app (`OpenAI.Codex`) and sign in. Save active work and exit the app fully from the tray. Start from the repository in a regular user session. The environment setting below keeps optional naming off for this launch.

~~~powershell
$env:INLINE_LUNA = '0'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Start-Inline.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Start-Inline.ps1 -Check
~~~

Look for `loopback=127.0.0.1`, a worker PID, `"mounted":true` and `"ready":true`. An existing conversation should also report `"hasThread":true`. If you see `default-profile no-debug`, the ordinary app is still running. `stopped` means no running client was found. For a failed mount, check `logs/inline-start.log` and `logs/inline-error.txt` locally. Avoid `-RestartId` during normal use as it can stop a hidden process.

Optional shortcuts run through `InlineLauncher.exe`. Run `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Install-InlineLauncher.ps1` to install or repair them. This can replace the desktop Codex shortcut, create a Start menu entry and synchronize existing Inline pin icons. Back up shortcuts first.

**Stop or remove** by fully quitting the app, then starting the original Store entry. Remove Inline shortcuts, restore your previous desktop link from `legacy/shortcuts` if present, and remove the checkout once any backups are safe. Previous title changes persist.

## Optional browser dashboard

Run `Open-Dashboard.cmd` to inspect recent sessions without enabling desktop debugging. Choose a session and switch between speed, cache, context, usage and quota. Account totals use UTC+8 and a Monday week start. English, Simplified Chinese and Traditional Chinese are available. The local server uses a random loopback address. Keep its URL private and run `Stop-Dashboard.cmd` to shut it down. Closing the tab alone leaves the server running.

## Data and trust

- Session metrics read `sessions`, `archived_sessions` and `session_index.jsonl` under `CODEX_HOME` (default `%USERPROFILE%\.codex`). Account quota comes from the desktop service with local samples as fallback. Statistics make no model calls. Local token shares cannot predict billing or usage on other devices.
- The launcher verifies a loopback listener and its owning process. Other local processes may still access the debugging endpoint while the app runs. Use only on a trusted machine. Never forward this port or post raw logs.
- [Luna title fallback](docs/luna.md) is off on fresh installs. When enabled via `INLINE_LUNA=1` or `.inline-luna`, a matched native title failure can send the **full first message** to a model, consume quota and rename the native thread. The environment setting takes precedence. Restart to change it.

## Development and licensing

Start with [the checks](CONTRIBUTING.md), [release notes](CHANGELOG.md) and [release checklist](docs/release.md). The [Chinese guide](README.zh-CN.md) maps the source and describes the metrics.

[MIT](LICENSE) covers original Inline contributions. External applications and their assets retain their own terms. See [third-party notices](THIRD_PARTY.md).
