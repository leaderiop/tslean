---
date: 2026-12-28
task: T-P6-465
---

CCR-EL-492 — T-P6-465 (soundness; TSL-S2; ADR-EL-013; EL-COMP-013 revision 1.40 §3, §4): no code of a proof library runs in the programs that say what is proved. One `macro_rules` for `m!` in the library made `verify` report `P.fermat : False` as PROVEN with every step passed; an executable of the library named `lean`, a module named `Lean` and an `initialize` got in the same way. The audit and the introspection now run with the toolchain's own `lean` by its full path, load the library as data and report to a file of their own (`LeanToolchain.inspect`, `packages/cli/src/lean/inspect.ts`). The generated library is built before the proof library and compared with itself after it. The report says what this does not cover (`b:proof-library-build`). A statement is printed with Lean's own notation, never the library's. Test: `packages/cli/test/library-takes-no-part.test.ts`

## spec/components/013-tsl-report.md

CCR-EL-492 — T-P6-465 (soundness): §3 *What a proof library can change* is new. The programs that read the built environment imported the proof library, so its macros, its notation, its initializers, a module of it named `Lean` and an executable of it named `lean` took part in them: a macro for `m!` made `verify` report a theorem `False` as PROVEN with every step passed. A library is now data for these programs, which the toolchain's own `lean` runs and which report to a file of their own; the generated library is compared with what it was before the proof library was built. A statement no longer shows a library's own notation. A `match` is printed as one only when Lean makes the same function from its patterns. A structure is printed as one only when its constructor and the functions of its fields agree with it, with every field and parent. §4 has the entry `b:proof-library-build`: what `verify` does not promise. The proof library is built after the generated library, in a build of its own
