---
id: T-P6-187
title: "The test of a union value that holds an optional chain (`i || !o?.a`) does not elaborate"
phase: P6
lane: translate
status: done
owner: wf163-impl-T-P6-187
claimed_at: 2026-12-25T04:50Z
size: S
priority: normal
depends_on: [T-P6-182]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/optional-chain-in-union-test.test.ts"
  - "packages/translate/test/fixtures/optional-chain-in-union-test/**"
  - "packages/translate/test/mixed-logical-condition.test.ts"
  - "packages/translate/test/mutation-expr-s06.test.ts"
  - "packages/translate/test/union-value-binding-type.test.ts"
  - "packages/translate/test/union-logical-if-decidable.test.ts"
  - "packages/translate/test/truthiness-of-narrowed-unions.test.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-187 — an optional chain inside the test of a union value

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf162-rev-T-P6-182`.

## Goal
Each function below elaborates.

## Why
Each is emitted, and the real compiler rejects it, on main and on T-P6-182's branch. Loud, never a wrong value:

```ts
type Text = string | number | boolean
interface O { readonly a: string; readonly n: number; readonly xs: readonly string[] }
export function c1(o: O | null, i: Text): number { if (i || !o?.a) return 1; return 0 }            // failed to synthesize Decidable (match …)
export function c2(o: O | null, i: Text): number { if (i || !o?.n) return 1; return 0 }
export function c4(o: O | null, i: Text): number { if (i || !o?.xs.length) return 1; return 0 }
export function c5(o: O | null, i: Text): number { if (i || !o?.a.trim()) return 1; return 0 }
export function c6(o: O | null, i: Text, j: Text): number { if (i ? j : !o?.a) return 1; return 0 }
export function c8(o: O | null, i: Text): number { if (i || o?.a === "x") return 1; return 0 }
export function d1(o: O | null, i: Text): number { if (i || !(o?.a ?? "")) return 1; return 0 }    // Invalid field notation
```

It is the cause T-P6-182 fixed for `Option.any`: the chain is `_root_.Option.map (fun o => o.a) o`, whose binder has no type, so Lean postpones its body and the `match` around it is elaborated against the `Prop` of its `if`.
An optional field (`!o?.q`), a chain bound to a `const` first, and `!o?.a` alone elaborate.

## Read first
- `optionTest` in `packages/translate/src/expr.ts` (T-P6-182), and there every `_root_.Option.map` / `_root_.Option.bind` of an optional chain (the field read, `emitOptionalChainCall`)
- A typed binder breaks where Lean keeps the value at a wider type than the read's (T-P6-182, mutant M2): run the narrowed-union tests

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/optional-chain-in-union-test.test.ts` → exit 0, against the real Lean compiler: each function above elaborates and gives Node's values for a present, a falsy and an absent operand
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` and `scripts/gen-loop-examples.mjs --check` → exit 0 (a changed output is added to `touches` first)
- [x] Hand-applied mutants of the new branches are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- An `||` / `&&` with a `T | null | undefined` operand (T-P6-184).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T05:26Z · wf163-impl-T-P6-187 · in-progress → review
- Did: `packages/translate/src/expr.ts` `truthiness`, two forms. (1) The test of a union of primitive members is an applied `match`, `((fun (x : Sum) => match x with …) t)`: its `Bool` comes from the head of the term (the rule of T-P2-117), so Lean no longer elaborates it against the `Prop` of its `if` while a projection in `t` is postponed. It is applied for a name too: `const c = i || !o?.a; if (c)` fails otherwise. (2) The test of a compound string is `(TsLean.JsString.units t).isEmpty`, not `t.units.isEmpty`: that was `d1`, and `if (!(o?.a ?? ""))` failed the same way with no union. A plain name keeps its text. New test, fixture, provenance row, `SPAWNING_TESTS` entry; pinned text updated in 5 test files.
- Why not a typed binder on the chain (`fun (o : O) => o.a`), as the task suggests: it was tried and fixes the functions of *Why* too, but it changes the corpus file `InlineObjectParam.lean`, so D-22 asks for a complete DRT mutation run. The form chosen fixes the test that fails and leaves the corpus byte-identical.
- Acceptance:
  - `npx vitest run packages/translate/test/optional-chain-in-union-test.test.ts` → exit 0, 3 tests: 23 functions (the 7 of *Why*, and `&&`, `!(…)`, `? :`, loop, `undefined`, both nils, nested and optional fields, an element, `const`, two chains, a union field, `??`) with Node-checked `#guard` rows over absent, falsy and present objects, and a control
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical; `scripts/gen-loop-examples.mjs --check` → exit 0
  - `pnpm check`: deferred to the sentinel (§9.2), box left open
- Cheap gates, each exit 0: `pnpm typecheck:packages`; `node scripts/check-front-hygiene.mjs`; `node scripts/check-plan.mjs`; `node scripts/check-plan.mjs --touches-diff T-P6-187` (12 paths, all inside); `node scripts/drt-mutation.mjs --check-fresh`; `run-check.mjs --step` (with `TSL_PARTIAL_OK=1`) 10 12 74 75 82 83 84. Before the binder was renamed, the static steps 10 11 12 13 60 70 82 83 84 85 → exit 3 (their pass)
- Tests: before the last rebase, 187 files that pin or build union, option, logic or `match` text (translate, cli, drt, smt, `tests/`) → exit 0, 2053 tests. On the rebased tree (main moved: `model-run.ts`, `module-init.ts`), 11 affected files → exit 0, 101 tests, and typecheck, touches, corpus, loop examples and `--check-fresh` again → exit 0. No whole package suite (§9.2: the reviewer's).
- Tree: `eab04a0b34cfe183b1e8d73bb5a6e415a3084d3b` before this entry; base `2e7a008fc`
- Baseline-only: not measured (no full check, §9.2)
- Probes: 6 mutants, 6 killed ("rows" = the Node/Lean test of the new file, "text" = its text test, "s06" = `mutation-expr-s06`):
  - M1 bare `match` → rows, text, s06; M2 applied only for a compound term → rows, text, s06; M3 applied only for a name → rows, text; M4 binder with no type → rows, text, s06
  - M5 string by field notation always → rows, text; M6 string by the function always → text, s06
- Exploration: 91 functions tried with the fix (chains over fields, elements, calls, narrowed and tagged unions, classes, generics' instances, `??`, bindings). None fails in Lean but the 11 that call an external the probe lacks (`includes`, `slice`, …), which proves nothing about them; 3 are refused before Lean (a type parameter, a `bigint`, `o?.a && i`).
- Regenerated artifacts: unchanged
- hub packages/translate/src/expr.ts: clean (shared 2/2 with T-P6-179; `git merge-tree` against its branch auto-merges it). It conflicts only in the append-only `fixtures/README.md` (keep both rows); the same conflict with T-P6-172 and T-P6-174 was resolved that way in the rebase.
- Flakes: none (1-minute load 60 to 73). One real failure found and fixed: `name-capture.test.ts` refused the first binder name, `held`; it is now `x`, in that test's closed list.
- Evidence: the commits of `tsl/T-P6-187-optional-chain-union-test`
- Deviations: 1. `touches` amended twice on `main`, for the 5 test files that pin a union's truthiness. 2. The fix is in `truthiness`, not in the chain (above).
- Open: none
- Next: the reviewer runs the `packages/translate` suite once. A test that pins a union's truthiness writes `((fun (x : Sum_…) => match x with …) t)` from now on; T-P6-179 merges after or before without a code conflict, but its own pins of that text, if any, need this form.

### 2026-12-25T05:45Z · wf163-rev-T-P6-187 · review → done
- Verdict: **approved**, merged under §9.2 (no full check; `pnpm check` is the sentinel's). Baseline-only: not measured.
- Diff: inside `touches` on `main` (`--touches-diff` exit 0), trackers untouched. Deviations accepted: the fix in `truthiness` types the test that fails and leaves the corpus byte-identical (reproduced), and each changed pin is the same test in its new text.
- Mine, before the gate: one comment of the fixture was wrong (`o?.n ?? 0` as a tested number elaborated before; only in a union it did not). No row added.
- Probes: 80 more functions run on `main`'s `expr.ts` and on the branch's through the real compiler, against Node: narrowed unions, two aliases of one union, names `x` and `v`, lambdas over a parameter `x`, a union with a nil, `??`, loops, containers. The typed binder breaks none that elaborated before. It also fixes `` if (`${o?.a ?? ""}`) `` and `(o?.a ?? "") && i`.
- Mutants of my own, 5 killed of 6: R1 a compound string's test not negated → rows; R2 bare `match` → rows, text; R4 string by field notation → rows, text; R5 the first member's arm constant → rows, text; R6 no type on the binder → rows, text. R3 (only a term that starts with `TsLean.Logic.nullish` uses the function) survives: no probed compound string of another form needs the function, and both texts are the same term to Lean.
- Found, not this task's (the same on `main`, loud): `(o?.n ?? 0) || i` at a union (`landedTest` has a bare `match` of its own) and `o?.a ?? p?.a ?? ""` in any place are rejected by Lean. Filed as T-P6-192.
- Gate on the tree rebased on `6209c4cc6` (`fixtures/README.md`: both rows kept), each exit 0:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → 270 files, 4014 tests, record `7957993c76231ff9`
  - the source guards → 13 files, 259 tests; the 8 files the wave names (`vitest-projects`, `spread-calls`, …) → 312 tests; the 10 test files outside translate that call the translator or pin its text → 119 tests
  - `pnpm typecheck:packages`; `check-front-hygiene.mjs`; `check-plan.mjs`; `gen-corpus-lean.mjs --check`; `gen-loop-examples.mjs --check`; `drt-mutation.mjs --check-fresh`; check-steps 74, 75; the static steps 10 11 12 13 60 70 82 83 84 85 → exit 3, their pass
- R4: no regenerated artifact is listed or changed.
- hub packages/translate/src/expr.ts: clean against T-P6-179 (`fixtures/README.md` conflicts, append-only)
- Flakes: none
- Second rebase, on `0ab96149f` (T-P6-179 merged meanwhile, same hub; again only `fixtures/README.md` by hand). The gate was run again on that tree, each exit 0: the `packages/translate` suite → 271 files, 4016 tests, record `773cfadae540b5d1`; the guards and the 8 named files; typecheck; `--touches-diff`; corpus, loop examples, `--check-fresh`; check-steps 74, 75; the static steps → exit 3. Only plan commits reached `main` after it.
