---
id: T-P6-741
title: "A definition with many different constants does not stop Lean's code generator: the text of a large literal stays under its recursion depth"
phase: P6
lane: translate
status: claimed
owner: obj-O6
claimed_at: "2026-12-31T02:16Z"
size: M
priority: critical-path
depends_on: [T-P6-722]
human_gate: null
touches:
  - "packages/translate/src/literal-size.ts"
  - "packages/translate/src/scope.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/expr/emit.ts"
  - "packages/translate/src/expr/array.ts"
  - "packages/translate/src/expr/object.ts"
  - "packages/translate/src/expr/tuple.ts"
  - "packages/translate/src/model-run/questions.ts"
  - "packages/translate/test/**"
  - "lean/TsLean/List.lean"
  - "lean/TsLeanCorpus/**"
  - "tests/**"
  - "vitest.config.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - "fixtures/provenance/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null
---

# T-P6-741 — A large literal does not stop Lean's code generator

> **Filed 2026-12-30 under PROTOCOL §16** (O6) by obj-O6, on the coordinator's order. Found by a4acaf9379d5cf3d7 (obj-O1). For obj-O6, after T-P6-722.

## Goal
A program with a large table builds, whatever the number of its constants, within the limits that Lean has anyway.

## Why
Lean's code generator stops with "maximum recursion depth has been reached" when one definition holds many different constants: about 1,550 different integers on main, about 1,250 different fractions after T-P6-680 (a flat list; found to within 50 by a4acaf9379d5cf3d7). A table in a module of a user can reach that. Then the whole project does not build, although we accepted the program. It is never a wrong value.

What a4acaf9379d5cf3d7 measured (Lean 4.34, a flat list in one definition): about 1,250 different fractions, 1,550 different integers or 2,550 different texts pass; 6,400 equal ones pass too. With a larger `maxRecDepth` a nested value fails with "maximum recursion depth reached in the code generator". For integers and texts it is older than T-P6-680.

The translator writes a long list in pieces of 256 (`TsLean.List.ofPieces`, T-P6-256), so the open case is probably a large nested record or tuple, or an argument of a call. Read, not tried. A generated value of 214 kB, a record with nested tuples and lists, failed even as a constant of its own.

Script: `/tmp/claude-1002/s/246516205687/scratchpad/definition-size/largest-list.mjs` (about 90 s). For the tests the value is divided by `@[noinline] def later {α : Type} (held : Unit → α) : α := held ()` after 256 constants (`value-printer.ts` on `tsl/O1-680-depth`, 37ea25a71); a proof about such a constant has to unfold it, which nobody has looked at.

## Instructions
1. Measure first, with the real translator: a list, a record, nested ones; texts, integers, fractions; in a constant of a module and inside a function. Give the size at which Lean stops for each. a4acaf9379d5cf3d7 has a script, and the same idea in a test on `tsl/O1-680-depth`.
2. Say how near the recorded programs and the fixture projects are to it (`scripts/lean-of-recordings.mjs` of T-P6-722 compiles them all).
3. The clean form: the emitted text does not reach the limit. Either the constants of a large literal stand in small definitions of their own, or the literal is written in parts. The theorems still hold by `rfl` or `simp`, as now. Not a refusal by size, and not a raised limit.
4. Small literals keep their text.
5. Take along (left by T-P6-683, found by its reviewer): the comment at the head of `packages/translate/test/support/value-printer.ts` says that `-0` and `0` have one term. Since T-P6-683 they have two; a missing key and one that holds `undefined` still have one.

## Acceptance criteria
- [ ] The table of instruction 1, before and after
- [ ] A row for each form over its old limit, compiled by Lean, with values that are those of Node; red before
- [ ] A theorem about a large literal is proven as one about a small one is
- [ ] The distance of the recorded programs to the limit is given
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
