---
id: T-P6-270
title: "A function stored in a list or a map that is written later is emitted with no error type, and Lean does not elaborate"
phase: P6
lane: translate
status: done
owner: wf190-impl-T-P6-270
claimed_at: 2026-12-26T10:58:01Z
size: S
priority: normal
depends_on: [T-P6-225]
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/open-functions.ts"
  - "packages/translate/test/function-stored-in-a-written-list.test.ts"
  - "packages/translate/test/fixtures/function-stored-in-a-written-list/**"
  - "vitest.config.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-270 — function stored in a list that is written later

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf183-rev-T-P6-225, from its probes. Older than that task: no type predicate is needed. The whole module is lost, never a wrong value.

## Goal
A local function put into a list or a map that is written later (`push`, `set`) is emitted at a type Lean can elaborate.

## Why
```ts
export function pushed(): number { const f = (n: number) => n + 1; const fs = [f]; fs.push(f); return fs.length }
export function entered(b: B): number { const f = (n: number) => b; const m = new Map([["k", f]]); m.set("j", f); return m.size }
```

`pushed` is emitted as

```lean
let f := (fun (n : TsLean.JsNum) => do …)
let mut fs := (TsLean.List.ofArray [f])
fs := (TsLean.Array.concat fs (TsLean.List.ofArray [f]))
```

Nothing names the error type of `f`, so Lean stops with `typeclass instance problem is stuck` or `don't know how to synthesize implicit argument`. The same function without the `push` is ascribed (`let f : (TsLean.JsNum → TsLean.JsResult ε …) := …`) and elaborates. So the store into the list appears to count as a use that fixes the type, while the list it goes into leaves the type open too.

## Read first
- `packages/translate/src/stmt.ts`: `leavesFunctionOpen`, `functionUses`, `usesFixResult`
- `packages/translate/src/open-functions.ts`: `opensErrorType`

## Instructions
1. Red first: the two functions above, `unshift`, an indexed write, `xs = [...xs, f]`, a tuple in a list, a function that throws, the store under an `if` and in a loop, and a list that is read and called afterwards.
2. A store into a local fixes the type of a function only where that local has a type that names it. Fix that rule once, not per method.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/function-stored-in-a-written-list.test.ts` → exit 0, red before the fix; each function gives Node's value in real Lean
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The error type of a function that only throws (T-P6-169).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T11:06Z · wf190-impl-T-P6-270 · in-progress → review
- Did: `packages/translate/src/stmt.ts`, `functionUses` and `leavesFunctionOpen`. The cause: every store (`fs.push(f)`, `m.set(k, f)`, `g = f`) counted as a place that gives `f` its type.
  - One rule for every store, by a member or by an assignment: it gives a type only where the local it goes into has one that does not come from `f`. A local declared before `f` has one. One declared after it is `open` when its value reads `f` or another open local, or is itself a value that leaves its functions open; without the second half, `g = h; k = f` with `g` from `f` and `k` from `h` each waited for the other.
  - The same rule for a closure that lands beside `f` or in an open local (`fs.push((n) => f(n))`, `[(n) => f(n), f]`): the call inside it gives nothing.
  - Two locals that share an error type (`joined`: one stored into the other, or both in one value) are each ascribed unless their first use is at the declared error type. Before, one could take the error type of a carrying `try` and the other the declared one.
  - An assigned name is followed like a `const` copy, so `let g = increment; g = f; return g(v)` keeps its text.
- `open-functions.ts` needed no change. New: the test, its fixture, the `SPAWNING_TESTS` entry, the row in `fixtures/README.md`.
- Acceptance:
  - `npx vitest run packages/translate/test/function-stored-in-a-written-list.test.ts` → exit 0, 3 passed. With the `stmt.ts` of `main`: 3 failed. Every exported function of the fixture runs at 0, 1, 2 and 7 in Node and as a `#guard` in Lean.
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - Mutants: 26 of 26 killed, listed under Probes
  - `pnpm check`: not run, deferred to the sentinel (§9.2)
- Other runs, on the final code:
  - `npx vitest run` of `open-function-types`, `function-value-in-place`, `uncalled-local-function`, `derived-field-names`, the new test and `tests/vitest-projects.test.ts` → 26 passed
  - `npx vitest run` of `mutation-expr*`, `mutation-stmt-*`, `stmt`, `local-callee`, `record-fn-field-error-type`, `local-builder-rebinding`, `undefined-initialised-local`, `nil-container-local`, `name-collision`, `declaration-scope` → exit 0, 26 files, 528 passed
  - `npx vitest run packages/cli/test/scale-bound.test.ts packages/cli/test/pipeline.test.ts` → exit 0
  - `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-270`, `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` → exit 0 each
  - `node scripts/run-check.mjs --step 12-fixture-types 70-front-hygiene 74-corpus-lean 77-regeneration 84-translate-imports` → exit 3, its pass
- Tree: f999226b4731d588414c19dd71af51d12b21193d before this entry; base 5bda5959f6200e4b69d2840f4652a9582e79cd65
- Baseline-only: no full check was run (§9.2)
- Probes:
  - Mutants, each `mutation → killing test`. Killed by the new test: `takes` without the read of an open local, without the own-open half, without `tied`; `stores` without `joined`, without its value half, without its target half, always landing, never landing, never following a whole name; `let` never joining, always joining; `joins` without calls; `forOf` without `takes`; the lambda without the restore of `landed`/`called`; the open closure of a `push`, of an assignment, beside another function, and there also where the value opens by itself; a store by a member read as an argument; the closure in an operand of a library call; `lands` at a known error type for a longer value, and only for parts; the update of a list read as an assignment of its result; a call of a tied local not counted; the `joined` rule off. Killed by `function-value-in-place.test.ts`: the `joined` rule for any use instead of the first.
  - Generated programs, not committed: 13 seeds of 220 functions (locals from lambdas, copies, conditionals, lists, closures; stores, calls, loops, nested carrying `try`). All 2786 that the front end admits elaborate in Lean. This checks that Lean accepts the text, not the values. The first seed is what showed the two-error-types half of the rule.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: this branch
- Deviations:
  1. The front end refuses three forms instruction 1 asks for, so they have no row: an indexed write (`fs[0] = f`, TSL-E314 whatever the root), a function that throws an `Error` stored with `push` (TSL-E240), a `push` in a `try` (TSL-E239). A throwing function is covered through `fs = [...fs, f]` and `g = f`, a store in a `try` through the same two.
  2. The code was drafted in a detached worktree while T-P6-254 held `stmt.ts`, and moved to this branch after the claim.
  3. A function stored in a later local that would have been typed anyway (`const fs = [(n) => n + 2]; fs.push(f)`) now carries an ascription Lean did not need.
- Open: T-P6-291, filed from the probes: `const f = () => 1; const g: Unary = f` emits `fun p_1 => f ()`, whose binder has no type. Another cause (`convert.ts`), older than this task.
- Next: the reviewer runs the §9.2 gate; no hub is held.

### 2026-12-26T12:08Z · wf190-rev-T-P6-270 · review → done
- Verdict: approved, merged under §9.2. No defect found in the code.
- Added in review (missing rows, §9.2 rule 2): `fixedCopyInClosure`, `fixedBesideNil`, `fixedInCallback` in the fixture and `readAndCalled` in the pinned ascriptions. Each kills a mutant that survived before: `joins` counting a tied local, `stores` without the type guard on a nil, the callback of a library call at the outer error type, the argument of a `push` followed as a copy.
- Acceptance: the task test → exit 0, 3 passed; `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical; touches-diff → exit 0; the tracker diff of the branch is empty. "Red before the fix" was not re-run on the task test itself; the probe below shows it with the `stmt.ts` of `main`.
- Probes, not committed: 111 functions of my own, 83 of them admitted and translated (other signatures, curried, void, option, tuple, nested map, three locals in a ring, `finally`, a handler, a store in a loop with a `try`, a function that throws, an Effect generator). All 83 elaborate; with the `stmt.ts` of `main` 18 of them do not (`pushCond`, `threeWay`, `openListTry`, …). 79 of them give Node's value at 0, 1, 2 and 7 (316 guards). Three new seeds of the implementer's generator (901 to 903): 646 functions elaborate, 2536 guards on values pass.
- Mutants, 21 of my own: 18 killed (4 of them by the new rows), 3 survive:
  - a store into a field read as a store into the whole local: no local of a record type is ever open, and an indexed write is refused (TSL-E314), so equivalent on what the front end admits;
  - `takes` without the type guard: a local that holds no function takes no store of one, so equivalent;
  - the closure of an assignment to an open local at `closure` instead of `open`: the store joins the two locals, which ascribes the function anyway unless its first use is at the declared type. I found no program Lean rejects; not proved equivalent.
- Deviations: 1 confirmed (`fs[0] = f` TSL-E314, a throwing function in `push` TSL-E240, `push` in a `try` TSL-E239). 2 and 3 accepted: an ascription Lean did not need changes no value. T-P6-291 is on `main`.
- Pre-merge gate, first on 30f1e4541 (all of it):
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 4495 passed, record 11b98c43862d656b
  - `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `gen-loop-examples.mjs --check`, step 75-lake-corpus → exit 0 each
  - the static steps of §9.2 rule 3 → exit 3, its pass
  - source guards → exit 0, 267 passed; the eight files the wave names → exit 0, 312 passed
  - digest of the corpus report → exit 0; `scale-bound` and `pipeline` → exit 0, 70 passed
- `main` then moved (T-P6-294, T-P6-208: `packages/front` and tests, no source of `packages/translate`). Rebased onto a09bad481, one conflict in the append-only `fixtures/README.md`, both rows kept; `stmt.ts` is byte-identical to the reviewed one. Run again there: the task test with seven neighbours (56 passed), typecheck, corpus `--check`, the static steps (exit 3), guards with `vitest-projects` (274 passed), the digest, `scale-bound` and `pipeline` (70 passed), all green. The whole translate suite was not repeated.
- Tree: bfe8d22f1fc2c3382a591622cae9003840172bf8 before this entry
- Regenerated artifacts: none listed, none changed (R4)
- full gate: deferred to the sentinel (§9.2). Baseline-only: no full check was run. Flakes: none.
