# Changelog

## Unreleased

First source release candidate for Windows. No stable compatibility guarantee.

- Track context, cache hits and thread tokens in the composer. Inspect agent contributions and weekly reset periods from the same panel.
- Refresh account limits through the desktop service and ignore stale responses after an account change.
- Offer optional native title recovery and repairable Windows shortcuts.
- Bundle an independent log index, desktop connection and trilingual browser dashboard. Remove the external restore and patch.
- Return failure when a connected desktop has no ready Inline composer.
- Add a synthetic demo, bilingual setup instructions and a Windows CI workflow.

Known limitations include dependence on desktop internals, incomplete cross-device history and limited timing data on older logs.
