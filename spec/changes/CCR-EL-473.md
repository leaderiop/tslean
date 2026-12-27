---
date: 2026-12-28
task: T-P6-428
---

CCR-EL-473 — T-P6-428 (D-12; EL-PROC-02 revision 1.127): a test that says Lean rejects a text names the error it means (merge-gate 37, rule L8). A missing module or a renamed declaration no longer passes for the rejection. No requirement and no output changes.

## spec/process/definitions-of-done.md

CCR-EL-473 — T-P6-428 (D-12): merge-gate 37 has rule L8: a test that can start Lean does not ask only that the exit code is not 0; it names the error with `expectRejected`.
