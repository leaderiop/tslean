---
id: T-P6-228
title: "An index read of a text whose type is a literal is emitted as an array read and rejected by Lean"
phase: P6
lane: translate
status: done
owner: wf189-impl-T-P6-228
claimed_at: 2026-12-26T12:09Z
size: S
priority: normal
depends_on: [T-P6-222, T-P6-223, T-P6-227, T-P6-234]
human_gate: null
touches:
  - "packages/tsir/src/decls.ts"
  - "packages/tsir/src/flows.ts"
  - "packages/tsir/test/base-type.test.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/index-of-a-literal-text.test.ts"
  - "packages/translate/test/fixtures/index-of-a-literal-text/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-228 — `text[0]` of `const text = "xyz"` is `TsLean.Array.getIndex`

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf179-impl-T-P6-222: found by the probe of that task. Loud: the whole module fails in Lean.

## Goal
An index read of a text is `TsLean.JsString.get`, whatever text type the checker gives the receiver.

## Why
```ts
export const text = "xyz"                       // type "xyz"
export const first = (text[0] ?? "").length + 1
export function lit(s: "xyz"): string | undefined { return s[0] }
```
Both are emitted with `TsLean.Array.getIndex`, and Lean answers `Application type mismatch`: `B has type JsString but is expected to have type List`. With `const text: string = "xyz"` the read is `TsLean.JsString.get`. The index emission picks the function by `receiver.k === "str"`, and a string literal type is `lit`.

## Read first
- `packages/translate/src/expr.ts`: `emitIndex`, the choice of `fn`
- `packages/translate/src/model-run.ts`: `Run.stored`, the same test on `list.k === "str"`

## Instructions
1. Record the Lean error red for a constant, a parameter, an optional receiver and a record field.
2. Decide it by the kind of the type, in one place, not by a second case for `lit`. Look at the other tests of `k === "str"` in `expr.ts` and `model-run.ts` for the same confusion.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/index-of-a-literal-text.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- An index read of a union of literals (`"abc" | "de"`), which is an enum in Lean and is refused.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T18:58Z · wf181-impl-T-P6-228 · todo → todo (plan note: not claimed)
- Not claimable for 2 h 34 min: `model-run.ts` held by T-P6-222, `stmt.ts` by T-P6-223, the hub `translate/src/expr.ts` full (T-P6-223, T-P6-216). Both are in `depends_on` now: T-P6-222 also repairs the constants of this task (`(typed[0] ?? "").length + 1` over a plain `string` meets Lean's recursion limit on main too).
- `touches` widened after the probe (estimate miss: 4 more `src` files, a second package). The same question is asked in five places: the element read and its stored type (`expr.ts`), the stored type of the reference run (`model-run.ts`), `for…of` (`expr.ts`, `stmt.ts`; a literal or a union of literals was refused TSL-E500), and the type of its binding (`tsir/src/flows.ts`; a written binding was converted as `unknown` and rejected by Lean).
- Drafted rule: `baseTypeOf(type, decls)` and `indexedElementOf(receiver, decls)` in `tsir/src/decls.ts`; every place keeps its `k === "str"` and asks it of that answer. The draft is NOT merged and NOT gated: `/tmp/claude-1002/-home-yopu-Project-Perso-tslean/5961cda1-59b7-4084-82de-ee83dde22b4b/scratchpad/wf181-impl-T-P6-228-fix/T-P6-228-draft.patch` (apply with `git apply --3way`), mutants in `mut.py` beside it. On the tree of bedff4706: corpus text byte-identical, 2296 of 2297 tests of 34 affected files green (the one red row holds the three constants that wait for T-P6-222), 18 of 18 mutants killed. `fixtures/README.md` conflicts on main by position only.
- Looked at and left: `primitive` in `stmt.ts#usesFixResult` (a literal costs an ascription Lean did not need, the direction its comment allows); the key test of a plain object in `convert.ts` and `unknown-match.ts` (the front maps `Record<"a", V>` to a record, so no program reaches it).
- Filed: T-P6-229 (the front refuses an index of, and a key of, a union of literals), T-P6-230 (a constant that loops over a text), T-P6-231 (`[...s]`).

### 2026-12-26T03:37Z · wf183-impl-T-P6-228 · todo → todo (plan note: not claimed, draft rebased)
- Not claimable for 2 h: `model-run.ts` held by T-P6-227 (in `depends_on`, changes requested at 02:04Z), `stmt.ts` by T-P6-234 (in `depends_on` now), the hub `translate/src/expr.ts` full (T-P6-225, T-P6-234).
- The draft is `/home/yopu/.local/state/tslean-drafts/T-P6-228/T-P6-228-draft-2.patch` (base d8e61cf04, `git apply --3way`), its mutants `mut-2.py` beside it. It replaces `T-P6-228-draft.patch`. NOT merged, NOT reviewed.
- New since the first draft: `hasProperty` asks `lengthRowOf`; the receiver test of T-P6-244 in `emitIndex` asks `baseTypeOf`; `kindTruthiness` is deleted, because `truthiness` tests a literal as its kind since T-P6-191 (a union of primitives is then tested by the applied `match`). M21 and M22 of `mut-2.py` mutate the deleted function and no longer apply.
- Run on the draft: `npx vitest run packages/translate/test/index-of-a-literal-text.test.ts packages/tsir/test/base-type.test.ts` → exit 0, 9 passed, the three constants that waited for T-P6-222 included; `pnpm typecheck:packages` → exit 0; 25 files of truthiness, logic and expression rows → 338 passed; 21 of 23 mutants killed, run before `kindTruthiness` was deleted (the two survivors, M21 and M22, are why it was).
- Trial merge with T-P6-227 at e648d9b29 and T-P6-234 at 8aa0c5be0: 20 files of constants and of the reference run → 990 passed. The conflicts are the import line of `model-run.ts` and appended lines. T-P6-225 conflicts in the import line of `expr.ts`.
- Left for the claim: the rebase, the affected files again, the generators' `--check`, the check-steps and the source guards. None of these was run.
- Probed: 34 functions over literals, unions of literals, templates and aliases, by reading the emission; Lean named no error but the externals the probe did not declare, and no value was compared with Node. Filed: T-P6-271 (a built-in method of a union of literals is an assumed external).

### 2026-12-26T12:30Z · wf189-impl-T-P6-228 · in-progress → review
- Did: `baseTypeOf(type, decls)` and `indexedElementOf(receiver, decls)` in `packages/tsir/src/decls.ts` say what a value of a type is (a literal is its primitive, a union of string literals a string, aliases followed). The index read and its stored type, `length`, `for…of` (its list, its element, the type of its binding in `flows.ts`) and the stored type of the reference run ask them. `kindTruthiness` is deleted: `truthiness` tests a literal as its kind. No case was added beside `k === "str"`.
- Acceptance:
  - `npx vitest run packages/translate/test/index-of-a-literal-text.test.ts` → exit 0, 4 passed. With `packages/translate/src` and `packages/tsir/src` of main (30f1e4541) under the same tests → exit 1, 4 of 4 failed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
  - Hand-applied mutants: 21 of 21 killed (list below)
  - `pnpm check` → deferred to the sentinel (§9.2), not run
- Cheap gates:
  - `gen-tsir-goldens.mjs --check` → exit 0; `gen-loop-examples.mjs --check` → exit 0
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0
  - `node scripts/check-plan.mjs --touches-diff T-P6-228` → exit 0, 16 paths, all inside
  - 124 affected test files (flows, declarations, expression, constant, loop, text and nil rows, `mutation-expr-s*`, source guards, `vitest-projects`, `scale-bound`, `pipeline`) with `--maxWorkers=4` → exit 0, 2707 passed
  - `npx vitest run packages/cli/test/verify.test.ts -t "exits 0, writes a schema-valid report"` → exit 0
  - `node scripts/run-check.mjs --step` with the 17 static steps of §9.2 rule 3 → exit 3, its pass
- Tree: b58fe9e63117d563263edceb4ce23f6feca50fe7 before this entry; base 2667474839fc18dcbf1e8b0a5a0d77ed787fb6ab
- Baseline-only: no full check was run (§9.2)
- Mutants, `mutation → killing test` (I = `index-of-a-literal-text`, B = `base-type`, F = `field-added-by-predicate`):
  - `baseTypeOf`: an enum is not a string, every declaration is a string, a literal is itself, a number literal is a boolean, a string literal is a number, an unresolved type throws → B
  - `indexedElementOf`: the receiver's own type, an option not looked through, no element of a string, none of an array → B
  - `flows.ts`, the binding asks the type itself → B
  - `emitIndex` at the receiver's own type, or at the option → I; `length` at the own type → I; the list of `for…of` at the own type → I; its element at the own type → I; no stored type of an element → I; no stored element in the reference run → I
  - `hasProperty`: no text has a length → I; every type has a length, a text or a list has every property → F (these two survive I and B)
- Probes, not committed: 31 functions over index types (`1`, `0 | 1`), template literal types, `switch` narrowing, closures, `map` callbacks, sets and lists of literals, unions of literals in a record. Lean's only error was the external of `charAt`, which the probe does not declare. Values were not compared with Node there; the committed rows compare them.
- Regenerated artifacts: unchanged
- hub packages/translate/src/expr.ts: conflict with T-P6-293 (`tsl/T-P6-293-external-lossy-value`, in progress); the task that lands second resolves it
- Flakes: none
- Deviations: the code was drafted in a detached worktree while T-P6-227 and then T-P6-270 held its files, and moved to this branch after the claim.
- Open: T-P6-271 (built-in methods of a union of literals), T-P6-229, T-P6-230, T-P6-231, filed earlier from this task's probes. Nothing new was filed.
- Next: the reviewer runs the §9.2 gate.

### 2026-12-26T12:56Z · wf189-rev-T-P6-228 · review → done (approved, §9.2)
- Diff: matches the goal and both instructions; no tracker edit; `node scripts/check-plan.mjs --touches-diff T-P6-228` → exit 0. The rule is one function, not a case beside `lit`. Deviations accepted: the early draft changed nothing on main; the built-in methods, the front's refusals, constants over a text and spread are other causes, each with its task.
- Acceptance, run again:
  - `npx vitest run packages/translate/test/index-of-a-literal-text.test.ts packages/tsir/test/base-type.test.ts` → exit 0, 9 passed; with `packages/{translate,tsir}/src` of the merge base → 9 of 9 failed
  - `gen-corpus-lean.mjs --check` → exit 0
  - `pnpm check` → deferred to the sentinel (§9.2), not run
- Probe, not committed: 27 functions compared with Node by `#guard` (template types, aliases of aliases and of options, literal index types, lists and record fields of unions, closures, `map`, `switch`, labelled jumps, a conditional iterable, `||` and `&&` over literals and nils) → every row agrees. `q || 4` over a union of literals emits the same test as `kindTruthiness` did, in the shared text of `truthiness`.
- Mutants, my own: 10 of 11 killed.
  - Killed at once: length of a string by the array row; no alias followed; a record is a string; a boolean literal is a number; the payload of `||` always truthy; a literal tested by its value; the index read chosen by the receiver's own type; the element of a string keeps the receiver's type; the loop binding resolves no declaration
  - An alias of an option not followed in `indexedElementOf` survived. Reviewer row added in `packages/tsir/test/base-type.test.ts` ("also behind an option"); it kills the mutant
  - `iterableList` ascribing at the base type and not at `expr.type` survives: the two name one Lean type through an alias, so it is equivalent
- Pre-merge gate, on the tree rebased onto 413c2a36a:
  - `heavy.mjs --kind suite`: `packages/tsir` → exit 0, 2201 passed; `packages/translate` → exit 0, 4506 passed
  - check-steps 53, both 71, 72, 73, 75 → exit 0; the 17 static steps → exit 3, their pass
  - typecheck, hygiene, check-plan, goldens, corpus and loop examples `--check` → exit 0
  - source guards → 267 passed; the test files the wave names → 312 passed; `verify` report row → 1 passed; `scale-bound` and `pipeline` → 70 passed
- R4: nothing to regenerate; goldens and corpus are unchanged after the rebase.
- hub packages/translate/src/expr.ts: conflict with T-P6-293 in `iterableList`; T-P6-293 lands second and must keep `baseTypeOf(expr.type)`.
- Main moved during the gate (T-P6-300, T-P6-331): rebased again; `fixtures/README.md` conflicted by position only, both rows kept. Run again there: typecheck, goldens, corpus and loop examples `--check` → exit 0; the 17 static steps → exit 3, their pass; `71-census-freshness` → exit 0; the tests of this task, those T-P6-300 changed, the source guards, `vitest-projects`, `pipeline` and `scale-bound` → exit 0, 512 passed.
- Baseline-only: no full check was run (§9.2)
- Flakes: none
