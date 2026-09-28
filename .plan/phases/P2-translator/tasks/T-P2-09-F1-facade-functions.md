---
id: T-P2-09-F1
title: "F1 facade functions: Logic.nullish, Record.update, List.ofArray, JsString.ofUtf16, Inhabited TslValue"
phase: P2
lane: translate
status: done
owner: omp-proc-m0-06
claimed_at: 2026-09-28T14:35:00Z
size: M
priority: critical-path
depends_on: [T-P2-09]
human_gate: null
touches:
  - "lean/TsLean/Logic.lean"
  - "lean/TsLean/List.lean"
  - "lean/TsLean/String.lean"
  - "lean/TsLean/Object.lean"
  - "lean/TsLean/Value.lean"
  - "lean/TsLean.lean"
kpis: [TSL-S5]
adrs: [ADR-EL-013]
evidence: []
---

# T-P2-09-F1 — Facade functions the corpus references

> **Status:** `done` · **Size:** M · **Lane:** translate · **Priority:** critical-path
> **Depends on:** [T-P2-09](T-P2-09-corpus-lean.md)
> **Unblocks:** the corpus modules blocked only on these functions

## Goal

Land the missing facade functions the generated corpus references, with real implementations: `Logic.nullish` (nullish-coalescing over Option), `Record.update` (record update), `List.ofArray` (array-literal list), `JsString.ofUtf16` (source text → the UTF-16-unit JsString), and the `Inhabited TslValue` instance the corpus `Thrown_*` derivations need. Seam with P106: the emitter/corpus regeneration and the `TsLean.Value`→`TslValue` naming are P106's slice; this task adds the FUNCTIONS.

## Why

`lake build TsLeanCorpus` fails on 116 unknown-identifier references; these functions unblock the modules whose only failures are these references.

## Read first

- `lean/TsLean/String.lean` (the JsString model)
- `lean/TsLeanCorpus/Apps/` (the reference sites)

## Deliverables

- `lean/TsLean/Logic.lean` (nullish), `lean/TsLean/List.lean` (ofArray), `JsString.ofUtf16`, `Record.update`, `Inhabited TslValue`; re-exported through `TsLean.lean`

## Acceptance criteria

- [ ] the new functions typecheck and are re-exported from `TsLean.lean`
- [ ] `~/.elan/bin/lake build TsLean` exits 0
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Out of scope

- The emitter/corpus regeneration (P106's slice); the externals library (F2); the param-separator fix (F3)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T20:30Z · omp-proc-m0-06 · claimed → review
- Did: new `lean/TsLean/Logic.lean` (`Logic.Nullish` class + `Logic.nullish l (r : Unit → α)`, instances for `Option α` and `TslValue` where only `undef` is nullish); new `lean/TsLean/List.lean` (`List.ofArray` over a list literal, `List.ofArrayData` over `Array`); `String.lean`: `JsString.ofUtf16` (class `ToUtf16`, instances `String` -> `ofString`, `JsString` -> id, so strConcat's `ofUtf16 (d)` also typechecks) and `instance : Append JsString` (the emitter lowers string `+` to `++`); `Object.lean`: `TsLean.Record.update base { f := v, … }` as a macro to `{ base with f := v, … }` (a plain function cannot take a partial field patch); `Value.lean`: `instance : Inhabited TslValue := ⟨.undef⟩`; `TsLean.lean` imports Value, List, Logic; `lean/TsLean/Tests/Facade.lean` (#guard tests) imported from `Tests.lean`.
- Acceptance: `~/.elan/bin/lake build TsLean TsLean.Tests` → exit 0; `~/.elan/bin/lake build TsLean` → exit 0; `node scripts/check-lean-axioms.mjs TsLean` → exit 0 ("29 source files, 869 declarations, clean"); `pnpm check` → exit 1 at step 10 (plan-lint) only, on `.plan` files already on main: `T-P2-09-F1`/`T-P2-09-F2` ids fail `/^T-[A-Z0-9]+-(?:\d+[a-z]*|EXIT)$/` and F1's `priority: high` is not in {critical-path, normal}; a scratch copy of `scripts/run-check.mjs` with only step 10 filtered out (deleted afterwards, not committed) → exit 0 across every other gate (lake builds, corpus, proofs, regeneration guard: 48 corpus files byte-identical).
- Evidence: commit on branch `tsl/T-P2-09-F1-facade-functions`.
- Deviations: (1) `Record.update` is a macro, not a `def` (syntax token `TsLean.Record.update`), needed so `{ _tag := … }` patches type-check against the base record; (2) added `Append JsString` (not in the task list, needed by the emitted `++`); (3) `pnpm check` red on main-resident plan files as above, not weakened or edited.
- Open: EMITTER BUG (P106/F3 slice): the corpus emits `«TsLean.List.ofArray»`, `«TsLean.Logic.nullish»`, `«TsLean.Record.update»`, `«TsLean.JsString.ofUtf16»`; guillemets make a single-component name `TsLean.Logic.nullish` that resolves to nothing, and `Record.update` as a macro token requires the plain unescaped dotted spelling. `packages/translate/src/leandoc.ts` must render dotted library idents unescaped. Also the zero-arg lambda renders `fun  =>`; nullish expects `fun () =>`. Plan-lint id regex should accept `-F1` suffix ids (gate fix task needed) and priority `high` is invalid.
- Next: after the emitter fix, regenerate the corpus and rebuild `TsLeanCorpus`.

### 2026-09-28 · omp-reviewer · review → done

- Decision: approved (rebased on main after T-M0-20; only conflict-free). Deviations sound: (1) `Record.update` as a macro (`{ base with … }`) — verified from a plain `TsLean.Record.update base { a := 5 }` call site outside `namespace TsLean` and without `open`: value correct, multi-field ok, unknown field `zz` rejected by Lean ("`zz` is not a field of structure"); (2) `Append JsString := ⟨append⟩` is unit-concatenation, consistent with JS `+` on strings; no clash (whole lib builds).
- Re-ran: `lake build TsLean` exit 0; `lake build TsLean.Tests` exit 0 (#guard tests pass); `node scripts/check-lean-axioms.mjs TsLean` "29 source files, 869 declarations, clean"; grep of new files for axiom/sorry/admit/native_decide: none; `pnpm check` exit 0 (48 corpus files byte-identical); diff confined to lean/TsLean*, TsLean.lean, Tests.lean, task file.
- Notes: macro token `TsLean.Record.update` is global, so the emitter must print the unescaped dotted name (already recorded as P106/F3 emitter bug in the handoff above). Body Priority line aligned to `critical-path`.
