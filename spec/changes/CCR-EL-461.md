---
date: 2026-12-28
task: T-P6-419
---

CCR-EL-461 — T-P6-419 (D-33; EL-COMP-013 revision 1.38; EL-PROC-02 revision 1.127): `TsLean` imports the two parts of Lean it needs and `Std`, not the compiler: 1,332 modules in place of 2,385. A proof that uses a part of the compiler (a macro that converts one kind of syntax into another, a lemma about a type of the compiler) now says `import Lean`. The audit has one rule more: it refuses a constant whose name the compiler also declares.

## spec/components/013-tsl-report.md

CCR-EL-461 — T-P6-419 (D-33): §1.3 says what a proof has without an import of its own: `TsLean` and `Std`, no longer the whole of Lean. A failure of the **build** step in a proof file that names a part of Lean's compiler says which line to add. The **audit** step refuses a constant whose name Lean's compiler also declares (§1.3), with its file and line. No level, exit code or report key changes.

## spec/process/definitions-of-done.md

CCR-EL-461 — T-P6-419 (D-12, D-33): merge-gate 20 also counts the modules that `import TsLean` loads (1,332, before 2,385) against a ceiling that only goes down, and refuses `import Lean` as a whole in the library.
