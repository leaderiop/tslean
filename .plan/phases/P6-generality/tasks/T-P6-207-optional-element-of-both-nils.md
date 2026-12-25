---
id: T-P6-207
title: "`x?.[0]` on `T[] | null | undefined` is emitted as an `Option.bind` over a `TsLean.Nilable`, which Lean rejects"
phase: P6
lane: translate
status: done
owner: wf175-impl-T-P6-207
claimed_at: 2026-12-25T11:51:37Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/test/optional-element-both-nils.test.ts"
  - "packages/translate/test/fixtures/optional-element-both-nils/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-207 — an optional element read of a value with both nils does not elaborate

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf172-impl-T-P6-203: found by the probe of that task, in plain code with no type predicate. Loud: the whole module fails in Lean.

## Goal
`x?.[i]` has an emission Lean accepts, with Node's value, for a receiver that may be `null` and `undefined`.

## Why
```ts
export function first(x: readonly string[] | null | undefined): string | undefined { return x?.[0] }
```
is emitted as `Option.bind x (fun present_1 => TsLean.Array.getIndex present_1 …)`, and `x` is a `TsLean.Nilable`: "Application type mismatch". The same for a string receiver, `x?.[0] ?? "z"` and `x?.[0] === undefined`. With one nil (`T | undefined`, `T | null`) it is right. The field chain `x?.f` already reads such a receiver through `TsLean.Nilable.val?` (T-P6-56).

## Read first
- `packages/translate/src/expr.ts`: the `index` form (`TsLean.Array.getIndex`, `TsLean.JsString.get`) and how the `field` form reads a `none: "both"` receiver (`TsLean.Nilable.val?`)
- Every other `?.` form: a call, a method, a map or plain-object key, a tuple member

## Instructions
1. Record the Lean error red: an array, a string, an array of options and of `unknown`, the value returned, under `??`, compared with `undefined` and `null`.
2. Read the receiver through one rule for every `?.` form, not a second copy for the index. Probe each other `?.` form at both nils, and cover each that fails.
3. Refuse, located, a form whose value would keep the two nils apart; never emit an ill-typed term.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/optional-element-both-nils.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for `null`, `undefined`, an empty and a filled receiver
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The reference run of a constant (T-P6-203).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T12:04Z · wf175-impl-T-P6-207 · in-progress → review
- Did: every link of an optional chain reads its receiver through one rule, `chainOption` (`val?` of a `TsLean.Nilable`), which the calls and the tags already used. The index and the property of a plain object did not; the field had its own copy, now gone. The payload is found by `chainPayload`, so aliases are followed (the tuple refusal too).
- Forms probed at both nils (about 110 functions, `noUncheckedIndexedAccess` on and off; probe not committed):
  - ill-typed before, right now: `x?.[i]` of an array and a string in every position of `input.ts`; `x?.[k]`, `x?.["k"]` and `x?.k` of a string-keyed plain object.
  - already right: `?.f`, `?.length`, `?.size`, `?.f[0]`, `?._tag`, a method call.
  - refused, located (`TSL-E500`), unchanged: an element, a value or a field that is itself `null`; a member of a tuple.
  - refused by the front, whatever the nils: `f?.()`, `x?.f()` of a function field, an element of `unknown[]` under any nil (filed, T-P6-210).
- Second cause inside the goal: `const A = XS?.[0]` was emitted as `pure TsLean.Array.getIndex XS_some 0`, three arguments of `pure` ("Function expected"). `funs.ts` parenthesises the value of a constant's computation, for every value that is an application, at one nil too.
- Red first: the final test on the unfixed sources → exit 1, 6 of 7 failed, `Application type mismatch` and `Function expected`. The seventh is the refusals.
- Acceptance:
  - `npx vitest run packages/translate/test/optional-element-both-nils.test.ts` → exit 0, 7 passed. Each function has Node-vs-Lean rows for `null`, `undefined`, an empty and a filled receiver, except where the type or the assertion excludes one; 9 constants
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - mutants: below
  - `pnpm check` → deferred to the sentinel (§9.2)
- Mutants, 10 of 10 killed by the new test:
  - the raw carrier read by the index, by the plain object, by the field; `chainOption` inverted; the constant's value without parentheses → the Node-vs-Lean rows
  - aliases not followed for the index's payload, for its receiver, for the plain object → the alias test; for the tuple's receiver, for its refusal → the refusal test
- Affected tests: 66 translate files (`mutation-expr-s*`, constants, nils, chains, indexes, maps, tuples, `model-run`, guards), `--maxWorkers=4` → exit 0, 892 passed. The guards of every package → passed; in that run `tests/vitest-projects.test.ts` (d) asked for the new file in `SPAWNING_TESTS`; added, re-run with the new test → exit 0, 14 passed. The package suite was not run (§9.2 rule 1).
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `--touches-diff T-P6-207`, `gen-loop-examples.mjs --check`, `drt-mutation.mjs --check-fresh` → exit 0; the ten static steps and step 74 → exit 3 (its pass).
- hub `packages/translate/src/expr.ts`: conflict with T-P6-190 (claimed, at `4f6fce2f0`), one hunk of this task, the receiver in `emitIndex`. Whoever lands second keeps both: `const arr = chainOption(holdsFunction(expr.type, ctx) ? emitExpr(expr.arr, ctx) : emitOperand(expr.arr, ctx), expr.arr.type, types)`. The two other hunks come from `main` (T-P6-203).
- Regenerated artifacts: unchanged. Baseline-only: yes. Flakes: none.
- Deviations: `touches` + `packages/translate/src/funs.ts`, amended on `main` before the edit (second cause above). The wave prompt spoke of a reviewer's change request; there was none, this is the first implementation. "An array of `unknown`" of instruction 1 has no TypeScript row, because the front refuses it; the emission is tested on a hand-built TSIR.
- Open: filed T-P6-209 (a constant read from a plain object, `A["q"]`, is rejected by Lean's `rfl`, with or without a chain), T-P6-210 (`xs?.[0]` on `unknown[] | undefined` is refused by the front), T-P6-211 (`Option.bind` written without `_root_`). All loud.

### 2026-12-25T12:25Z · wf175-rev-T-P6-207 · review → done
- Verdict: approved, merged under PROTOCOL §9.2. The gate ran on base `e844d50dd`; `main` then gained one plan commit, `edc62bacd` (the task file of T-P6-154 only), so the branch was rebased with every patch unchanged (`git range-diff`) and only `check-plan` was run again. No tracker edit; `--touches-diff T-P6-207` → exit 0.
- Diff: the index and the plain-object read take the receiver through `chainOption`, as calls and tags do; no special case. The deviations are accepted: `funs.ts` was amended on `main` first, and the parentheses are needed by the constants of the goal.
- Red first: the test with `main`'s `expr.ts` and `funs.ts` → exit 1.
- Probe (uncommitted, 34 functions, 7 constants, Node against Lean): aliases, `x![0]`, a nested plain object, a local assigned, `switch`, template, literals, a loop, a key read through `?.`, `x?.[x.length - 1]`, a `filter` before the index. Every row that ran agrees with Node. Refused, located: `x?.y` of a field of both nils, elements of both nils, `(x ?? y)?.[0]`, `(x || y)?.[0]`. Not judged: `m.get(k)?.[0]` on a map whose values hold both nils becomes an external of `Map#get`, which the probe does not declare.
- Mutants, 12 of my own: 10 killed by the submitted test, 2 survived. Both were missing rows, added here (§9.2 rule 2), and both now die:
  - `chainOption` drops the receiver's bindings → `ofLists`, `ofBags` (the receiver is a call that can throw)
  - `chainPayload` leaves the payload's alias unresolved → the alias test, which now also spells the payload through an alias
- Acceptance: the task's test → exit 0, 7 passed; `gen-corpus-lean.mjs --check` → exit 0, 158 files.
- Pre-merge gate, on the final sources:
  - `heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 4081 passed, 288 files
  - check-steps 71-census-freshness, 74, 75, 88 → exit 0; the ten static steps → exit 3 (its pass)
  - every guard and the eight files named by the wave → exit 0, 571 passed, 21 files
  - `typecheck:packages`, `check-front-hygiene`, `check-plan`, `gen-loop-examples --check`, `drt-mutation --check-fresh` → exit 0
- `pnpm check` exits 0: deferred to the sentinel (§9.2).
- R4: the task lists no regenerated artifact; the corpus is byte-identical.
- hub `packages/translate/src/expr.ts`: conflict with T-P6-190, which lands second and resolves it as written above.
- Baseline-only: yes. Flakes: none.
