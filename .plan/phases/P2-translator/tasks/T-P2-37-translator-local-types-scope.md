---
id: T-P2-37
title: "The translator's declared-type table of locals outlives the block that declared the local"
phase: P2
lane: translate
status: done
owner: omp-translate-40
claimed_at: 2026-09-30T14:00Z
size: S
priority: normal
depends_on: [T-P2-32]
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/test/local-types-scope.test.ts"
  - "packages/translate/test/fixtures/local-types-scope/**"
  - "packages/translate/test/recursive.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-37 — Scope the translator's `ctx.locals`

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** normal
> **Found by:** T-P0-54 (omp-front-54, 2026-09-29), audit of the name-keyed tables (the front-end half is T-P0-54). Not fixed there: `stmt.ts` belongs to the in-flight T-P2-32.

## Goal

The declared type the translator reads to narrow a local (`EmitContext.locals`, `narrow` in `expr.ts`) is the type of the binding in scope at the read, never of a binding that shadowed it in an inner block that has ended.

## Why

`ctx.locals` is one function-wide `Map<name, type>`: `emitStmt` sets it at each `let` (`stmt.ts`), `emitForOf` at each loop binding, and nothing restores it when the block ends. After an inner `const x = 5` that shadows a parameter `x: number | undefined`, a later read of the parameter narrowed to `number` finds the inner `num` type, `narrow` does nothing, and the emitted `JsNum.add x 1` applies to an `Option JsNum` (probe, via the real pipeline):

```ts
export function shadowNarrow(x: number | undefined): number {
  if (x === undefined) return 0
  if (x > 100) {
    const x = 5
    return x
  }
  return x + 1
}
```

extracts, and Lean rejects the emitted body (`Application type mismatch`). The opposite shadowing (an inner option over an outer number) emits `x.getDM …` on a `JsNum`. Both are loud today; a union variant narrowing over a stale type could select the wrong accessor.

## Instructions

1. Save and restore `ctx.locals` around every nested statement list (`if` arms, loop bodies, `switch` cases, `try` blocks) and lambda body, mirroring EL-COMP-005 §5.1.
2. Regression test: the probe above builds in Lean and agrees with Node (`#guard` for `undefined`, 3, 200).

## Acceptance criteria

- [x] the probe builds and its `#guard`s hold (fails on `main` at T-P0-54)
- [x] `node scripts/gen-corpus-lean.mjs --check` (byte-identical, or each change explained)
- [x] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30T16:30Z · omp-translate-40 · claimed → review
- Branch: `tsl/T-P2-37-local-types-scope`, STACKED on `tsl/T-P2-40-fresh-name-capture` (same files; merge T-P2-40 first).
- Did: `EmitContext.locals` is keyed by the emitted binding id (`l:x`, `l:x#2`, T-P0-58 ids after `withEmissionNames`) instead of the name, set at every `let`, parameter, lambda parameter and `for…of` binding, and never consulted for a module declaration (`v:`); `stmt.ts` `scoped`/`emitBlock` restore it when an `if` arm, a `switch` case/default, a loop (initialiser included), a `for…of`, a `try` body, handler (catch binding dropped) or finalizer ends. Invariant: the table holds exactly the visible bindings, whose ids are pairwise distinct (`scoped-names.ts`), so a read finds the type of the binding it names (a sibling scope reuses an id; restoring removes it). Module constants get their own table (`EmitContext.constants`, by `v:` id): a constant is immutable, so a narrowing the checker proved holds at every read.
- On `main` after T-P0-58 the task's own probe (`shadowNarrow`) already elaborated (the inner `x` is `«x#2»`); the name-keyed table was still wrong wherever a `v:` read shared a name with a block-local: `staleConst` (a block-local `LIMIT: number | undefined`, then the module constant `LIMIT`) emitted `LIMIT.getDM` on a `JsNum` (no elaboration, measured on the T-P2-40 base: `Invalid field getDM … TsLean.JsNum.getDM`). And an optional module constant read at its narrowed type (`capPlus`) emitted `JsNum.add CAP a` on an `Option` (no elaboration, measured).
- Acceptance: `pnpm vitest run packages/translate/test/local-types-scope.test.ts` → 1/1: 15 real-Lean `#guard` rows vs FRESH Node runs (`shadowNarrow` undefined/3/200 → 0/4/5; `shadowOpt` → 4/1/7; `staleConst` 3/8/-2 → -1/8/8; `siblingTypes` → 5/1/-5; `loopThenOuter` → 34/0; `capPlus(2)` → 7), plus: exactly one `LIMIT.getDM` (the block's own option). Against the pre-fix source (`git stash` of `src`): fails (staleConst does not elaborate). `gen-corpus-lean --check` → 129 files byte-identical; every translator fixture emits byte-identically before/after (full-emission diff); gates below.
- Gates: `pnpm check` on 8c92df7 → exit 0 (8m59s, vitest 4023/4023 + 7/7; the first run failed only `recursive.test.ts`, whose hand-built table was keyed by name, fixed in 8c92df7); on 644ec7d (the later commit changes only that test): `pnpm tsc -p packages/tsconfig.json` → 0; `gen-corpus-lean`/`gen-tsir-goldens`/`gen-lean-grids`/`gen-loop-examples` `--check` twice → all 0 (corpus and EmittedLoops byte-identical, so no per-module or proof re-check is needed); `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests TsLean.Examples tsl-oracle` → success; `check-lean-axioms` TsLean/TsLeanCorpus/TsLeanCorpus.Oracle/TsLeanProofs → clean; `check-plan` → 0.
- Deviations: touches narrowed at claim to `packages/translate/test/{local-types-scope.test.ts,fixtures/local-types-scope/**}` (T-P4-10 holds `oracle.test.ts`), then `packages/translate/test/recursive.test.ts` added: its hand-built context keyed `locals` by the name `c`, now by the id `l:c`. The optional-constant narrowing (`capPlus`) is a neighbour of the task's defect (same table, same lookup), fixed here rather than filed.
- Open: none.

### 2026-09-30 · omp-reviewer · review → done
- Rebased onto main a847ea2 (after T-P2-40); no conflict. Diff read against the goal: the table is keyed by binding id, restored by `scoped` around every nested statement list, the handler drops its catch binding, lambdas copy it; constants have their own immutable table.
- Gates on this commit: `pnpm tsc -p packages/tsconfig.json` → 0; `pnpm vitest run packages/translate` → 286/286; `gen-corpus-lean --check` → 129 byte-identical; check-plan → 0. Full gates at the stack top (T-P2-41, which contains this): `pnpm check` → exit 0; generators `--check` ×2; `lake build` of the six targets; `check-lean-axioms` ×4 clean; `verify --gate` with the digest → pass, digest unchanged; spec gates; per-module 47/47.
- Probes: the names probe (33 rows, including a block-local shadowing a module function called after the block, an option parameter narrowed next to shadowing locals) agrees at the stack top.
- Decision: approved, merged.
