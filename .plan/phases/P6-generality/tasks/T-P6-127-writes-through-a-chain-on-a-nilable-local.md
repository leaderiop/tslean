---
id: T-P6-127
title: "A mutating call through `?.` on a local that may be nil (`d?.setTime(4)`, `xs?.push(3)`, `s?.add(k)`) emits ill-typed Lean"
phase: P6
lane: translate
status: review
owner: wf143-impl-T-P6-127
claimed_at: 2026-12-24T16:55Z
size: S
priority: normal
depends_on: [T-P6-105]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/nilable-local-writes.test.ts"
  - "packages/translate/test/fixtures/nilable-local-writes/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-127 — a write through `?.` to a local that may be nil

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf141-impl-T-P6-105`, which met it in a probe.

## Goal
A mutating library call through `?.` on an owned local whose type holds a nil updates the payload when it is present and leaves the nil when it is not, as Node does, or is refused with a located code.

## Why
Extracted with no diagnostic, emitted with no refusal and rejected by Lean, for a local with one nil as well as for one with both:

```ts
const d: Date | undefined = new Date(0) as Date | undefined; d?.setTime(4)
const xs: number[] | undefined = [...ys] as number[] | undefined; xs?.push(3)
const s: Set<string> | null | undefined = new Set<string>() as Set<string> | null | undefined; s?.add("a")
```

The rebinding applies the member to the local itself (`JsDate.setTime d`, `Array.concat ys …`, `JsSet.add s …`), whose Lean value is an `Option` or a `TsLean.Nilable`. The failure is loud, never a wrong value.

## Read first
- `emitRebinding` of `packages/translate/src/expr.ts` (hub), `REBINDINGS` of `packages/translate/src/builders.ts`, `chainOption` (T-P6-105), T-P6-53

## Instructions
1. Record the failure red through the real compiler.
2. Rebind through the payload (`Option.map`, `TsLean.Nilable.map`), with the arguments evaluated only when the local is present, or refuse.
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/nilable-local-writes.test.ts` → exit 0: Node-vs-Lean rows with each nil and a present value
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- A read through `?.` (T-P6-105).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T17:05Z · wf143-impl-T-P6-127 · in-progress → review
- Did: `packages/translate/src/expr.ts`. `emitRebinding` updates a local that may be nil through its payload (`emitNilableRebinding`): `Option.map` / `TsLean.Nilable.map` for a pure update with pure arguments, else a `match` whose present branch evaluates the arguments; a nil stays the nil it is. The carrier is the one of the local's declared type. `emitTakenRead` (`const x = xs?.pop()`) reads the element through the option. New test, its fixture, a provenance row and a `SPAWNING_TESTS` row.
- Red first, through the real compiler, before the fix: the three probes of the task, `Map#set`, a number-keyed `Set#add`, `xs?.pop()` and `xs?.shift()`, each an "Application type mismatch" (`Option …` or `Nilable …` where the member takes the value).
- Found on the way and fixed here, same function: a local declared `T | null | undefined` whose nils the checker narrowed away by the initialiser (`const d: Date | null | undefined = new Date(t); d?.setTime(4)`, also `xs.push(n)` without `?.`) assigned a bare value, or an `Option`, to a `Nilable` local. The `T | undefined` twin worked only by Lean's coercion and is unchanged.
- Acceptance:
  - `npx vitest run packages/translate/test/nilable-local-writes.test.ts` → exit 0, 4 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
  - mutants: 15 of 15 killed (below)
  - `npx vitest run packages/translate` → not run, unticked: the reviewer's pre-merge gate (§9.2)
  - `pnpm check` exits 0 → deferred to the sentinel (§9.2)
- Gates, each → exit 0. On the final tree: `pnpm typecheck:packages`; `node scripts/check-front-hygiene.mjs`; `npx vitest run packages/translate/test/nilable-local-writes.test.ts tests/vitest-projects.test.ts` (11 passed); `node scripts/check-plan.mjs`; `node scripts/check-plan.mjs --touches-diff T-P6-127`. Before a one-word type fix of the test and a rebase that brought only a plan commit: the `--check` of `gen-corpus-lean` and `gen-loop-examples`; `node scripts/drt-mutation.mjs --check-fresh`; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 53-loop-examples, 74-corpus-lean, 75-lake-corpus, 79-source-maps, 84-translate-imports, 88-census-generality-fresh; `npx vitest run tests/vitest-projects.test.ts` with the translate tests local-builder-rebinding, date-setters-local, splice-rebinding, nilable-chain-calls, optional-chain-calls, date-local-time, lambda-builders (52 passed).
- Tree: b8de8b7b928a7fbcc23163cce325ecd8a330c17c (before this entry); base 1a6d4e1d9
- Baseline-only: not measured, no full check was run.
- Implementer mutations → killing test. "rows" is the Node-vs-Lean test, "nil" the `null`/`undefined` test, "text" the emitted-form test:
  - M1 the nilable branch removed → rows, nil, text; M2 the carrier taken from the recorded type → rows, text; M3 the carrier never `Nilable` → rows, nil, text; M4 the row given the option type → rows; M5 a narrowed update not put back in `Nilable` → rows, text
  - M6 `clear` binds its value → text; M7 the `map` form drops argument bindings → rows, nil, text; M8 a fallible row in the `map` form → rows, nil; M9 the arguments hoisted before the `match` → rows; M10 the nil arm gives `undefined` → nil, text; M11 the update dropped in the present arm → rows, nil; M15 always the `match` form → text
  - M12 the taken read not lifted, M13 not through `val?` → rows, nil; M14 `isBothNils` true for one nil → rows, nil, text
- Regenerated artifacts: unchanged. Flakes: none.
- hub packages/translate/src/expr.ts: clean (`git merge-tree` with T-P6-108, the co-holder).
- Deviations:
  1. `fixtures/README.md` added to `touches` in the claim commit (append-only provenance row).
  2. No initialiser the front end admits today makes the local `null` (a conditional, a user call that may return nil and `s.match(re)` are `TSL-E313`). The `null` rows come from `nullBoth` and `nullOne`, whose local the test initialises with the parameter in the TSIR; Node runs the same statements from the test file. The `undefined` rows are end to end (`x?.slice()`).
- Open: filed T-P6-138. `const x = xs.pop()` over elements that may be nil is ill-typed on `main`, with or without `?.`; loud.
