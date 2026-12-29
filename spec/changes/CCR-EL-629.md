---
date: 2026-12-29
task: T-P6-615
---

CCR-EL-629 — T-P6-615 (EL-COMP-013): the audit step holds each compiled file that Lean loaded against the trace of its build, and fails when it is another file.

## spec/components/013-tsl-report.md

CCR-EL-629 — T-P6-615: Lake takes whatever lies in the build folder for what it made. With the compiled file of a source where `f` is 8, `verify` proved `f = 8` beside a source that says 7. Now that fails the audit step, which names the folders to remove. New text in the section on what is marked and compared; no key of the report changes.
