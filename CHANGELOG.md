# Changelog

## v0.2.0 — 2027-01-02

- Add Orbit, an optional model picker with drag-to-adjust reasoning effort and wheel switching. Only Astra currently supports Persistent mode. Other families offer an animation preview.
- Run `Inline-Features.cmd` to enable Orbit, the usage strip, both or neither without restarting Inline.

### Verification

Checked the four feature combinations and four-level effort previews on Windows with Store build `26.1218.14179.0` and Node.js `26.13.1`. Re-enabling usage can briefly show placeholders while data loads. The picker relies on native menu structure and may need updates after desktop changes. Full cold-start and regression checks were not repeated for this version.

## v0.1.0 — 2026-12-29

First source release for Windows. No stable compatibility guarantee.

- Track context, cache hits and thread tokens in the composer. Inspect agent contributions and weekly reset periods from the same panel.
- Refresh account limits through the desktop service and ignore stale responses after an account change.
- Offer optional native title recovery and repairable Windows shortcuts.
- Bundle an independent log index, desktop connection and trilingual browser dashboard. Remove the external restore and patch.
- Return failure when a connected desktop has no ready Inline composer.
- Add a synthetic demo, bilingual setup instructions and a Windows CI workflow.

### Verification

Tested on Microsoft Store OpenAI.Codex 26.1218.6710.0 with Node.js 26.13.1 and optional naming off. The Store entry opened without debugging. Inline cold-started with one loopback listener and reused the same worker on relaunch. Switching between conversations and a blank composer passed. The first UI smoke run failed without a captured assertion. After fixing repeated hover simulation and waiting for cycle data, two consecutive runs passed on that same desktop instance.

Known limitations include dependence on desktop internals, incomplete cross-device history and limited timing data on older logs.
