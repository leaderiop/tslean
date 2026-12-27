---
date: 2026-12-27
task: T-P6-415
---

CCR-EL-457 — T-P6-415 (D-12, D-33; EL-PROC-02 revision 1.126): the Lean toolchain module has four doors with closed lists of what they load (merge-gate 37, rules L3, L6 and L7). No requirement and no output changes.

## spec/process/definitions-of-done.md

CCR-EL-457 — T-P6-415 (D-12, D-33): merge-gate 37: the Lean toolchain module has four doors, each with a closed list of what it loads (L3, L6), and a test file outside `packages/cli` loads its watchdog only when it is on a list (L7). A test runs again when anything it loads has changed.
