---
date: 2026-12-28
task: T-P6-490
---

CCR-EL-504 — T-P6-490 (soundness; TSL-S2; ADR-EL-005; EL-COMP-007 §10): where a file of the project shows a write to a built-in, each declaration that uses it is refused `TSL-E244`, and the message names the write. Every use of a built-in object as a value that is not known to be harmless counts as such a write. Anything but a primitive that the project puts on a built-in object can be code that gets `Function`, so module state is refused as for code built at run time, and so is a constant that nothing exports where it is used beside a changed built-in. A constructor given to a package is an assumption of its own, `a:realm.1.<name>.<constructor>.<package>`. So is a value that the project writes to and that a package can have given: `a:realm.1.<name>.<n>` and `a:realm.1.<name>.state` name the write. The type of a value is no reason to say that a write reaches no built-in; where the type of a key, or of a value written under an unknown key, is believed, `a:realm.1.<name>.types` names the places. The assumption "builtins unmodified" is left for what the source does not show. Tests: `packages/front/test/changed-built-in.test.ts`, `packages/front/test/changed-built-in-table.test.ts`

## spec/components/005-tsir-v0.md

CCR-EL-504 — T-P6-490 (soundness; TSL-S2): §2.1 trusts the built-ins of the realm but for the writes that the source shows, and code on a built-in object counts as code that is built at run time. No change of the format.

## spec/components/007-ownership-tier1.md

CCR-EL-504 — T-P6-490 (soundness; TSL-S2; ADR-EL-005): §10 says which writes to a built-in the source shows, which uses of a built-in object do no harm, what code on a built-in object can get, that the program runs in Node, who uses one, what is assumed of a constructor given to a package, what is assumed of a value that a package can have given, that a type is no evidence and where one is believed, and what stays with the first assumption.

## spec/components/008-tsl-diagnostics.md

CCR-EL-504 — T-P6-490 adds a trigger to `TSL-E244`, no new code: a declaration that uses a built-in which a file of the project writes to.

## spec/components/013-tsl-report.md

CCR-EL-504 — T-P6-490 (what a PROVEN rests on): §4 *A belief in a type*: `verify` prints one line for the entries `a:realm.1.<name>.types` that name the same places. No change of the report's format.
