# Windows source release checklist

The first source release is `v0.1.0`. Use this checklist for each release. Renderer builds are numbered separately.

- [ ] Confirm [third-party notices](../THIRD_PARTY.md) and verify the archive contains only project sources and approved assets.
- [ ] Review `git status --short`, `git diff --check` and the complete candidate tree. Verify only synthetic demo assets are included. Exclude logs, local flags, shortcuts, vendor checkouts, icons, executables, private notes and user settings.
- [ ] From a clean Windows checkout, verify that the demo runs offline. Check browser panel startup, language switching and shutdown. Run [local checks](../CONTRIBUTING.md) and confirm the Node 22 and 26 CI jobs pass. Record exact desktop and Node versions.
- [ ] With saved work, cold-start from Inline, launch again, verify one worker and loopback only. Switch two threads, start a blank chat, inspect history and cycles, test Esc and narrow layouts. Verify the default installation makes no title requests. Quit fully and check that the original app still starts normally.
- [ ] Date [the changelog](../CHANGELOG.md), record tested combinations and unresolved limitations, then tag the reviewed commit. Inspect the source archive before publishing. Verify the tag resolves to the reviewed commit.

To roll back, quit the client fully, use the original Store shortcut and restore previous links before removing the checkout. Rollback cannot undo native title changes.
