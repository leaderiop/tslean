---
id: T-P6-128
title: "The tag of a union read through `?.` on `U | null | undefined` (`u?._tag`) emits ill-typed Lean"
phase: P6
lane: translate
status: done
owner: wf143-impl-T-P6-128
claimed_at: 2026-12-24T17:51Z
size: S
priority: normal
depends_on: [T-P6-105]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/nilable-chain-tag.test.ts"
  - "packages/translate/test/fixtures/nilable-chain-tag/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-128 — the tag of a union with both nils

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf141-impl-T-P6-105`, which met it in a probe.

## Goal
`u?._tag`, for a tagged union `U` and a `u: U | null | undefined`, emits Lean that compiles and agrees with Node: `undefined` for either nil, the tag otherwise.

## Why
Extracted with no diagnostic, emitted with no refusal and rejected by Lean ("`u` has type `Nilable Union_U` but is expected to have type `Option Union_U`"):

```ts
export type U = { _tag: "A"; readonly a: number } | { _tag: "B"; readonly b: string }
export function tagIt(u: U | null | undefined): "A" | "B" | undefined { return u?._tag }
```

The `field` case maps `tsTag` over the receiver before the field walk that reads a `TsLean.Nilable` through `val?` (T-P6-56). `U | undefined` is right. The failure is loud, never a wrong value.

## Read first
- `optionTagUnion` and its uses in `packages/translate/src/expr.ts` (hub: the `field` case and the equality case), `chainOption` (T-P6-105), T-P2-81, T-P6-56

## Instructions
1. Record the failure red through the real compiler.
2. Read the receiver through `chainOption` at the `field` case, and check the equality uses (`u?._tag === "A"`, a `switch`).
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/nilable-chain-tag.test.ts` → exit 0: Node-vs-Lean rows with each nil and a present value
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/translate` → exit 0
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- A field of a variant read through `?.` (refused until the value is narrowed).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T17:57Z · wf143-impl-T-P6-128 · in-progress → review
- Did: `packages/translate/src/expr.ts`: new `emitOptionTag` reads the receiver through `chainOption`, so a `U | null | undefined` goes through `TsLean.Nilable.val?`. Its two callers are the `field` case (the tag as a value, `===` on a boolean tag, `switch`, `??`, truthiness) and the `typeTest tagEq` case (`u?._tag === "A"`), which had the same defect and is not named in the task. New test `nilable-chain-tag.test.ts` and fixture, a provenance row in `fixtures/README.md`, one `SPAWNING_TESTS` entry.
- Red first: before the change the real compiler rejected every fixture function with a both-nils receiver ("`u` has type `Nilable Union_U` but is expected to have type `Option Union_U`"); with only the `field` case changed, five functions with a `tagEq` test were still rejected.
- Acceptance:
  - `npx vitest run packages/translate/test/nilable-chain-tag.test.ts` → exit 0, 3 passed (Node against Lean for each nil and a present value of each variant; re-run after the rebase together with `optional-chain-tag` and `tests/vitest-projects.test.ts`: exit 0, 13 passed)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - mutants: under Probes
  - `npx vitest run packages/translate` → not run, the reviewer's (§9.2 rule 1)
  - `pnpm check` → deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-128` → exit 0; `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` → exit 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → exit 0; `npx vitest run` over `nilable-chain-tag`, `optional-chain-tag`, `nilable-chain-calls`, `optional-chain-calls`, `nilable-local-writes` and `tests/vitest-projects.test.ts` → exit 0, 34 passed. These ran before the rebase, which brought only plan files (`touches-diff` ran after it).
- Hub `packages/translate/src/expr.ts`: clean (shared 2/2, `git merge-tree --write-tree` against `tsl/T-P6-108-unions-of-primitives-and-one-record`).
- Baseline-only: no failing test in what was run.
- Probes: 6 hand-applied mutants of `expr.ts`, all killed:
  - `emitOptionTag` without `chainOption` → "every row agrees with Node", the control and the text test
  - the `field` case on the old emission → the same three
  - the `tagEq` case on the old emission → "every row agrees with Node" and the text test
  - `emitOptionTag` drops the receiver's bindings → "every row agrees with Node" of both tag tests
  - the `tagEq` case drops the bindings → survived at first; row `resultIsA` (`give(u)?._tag === "A"`) added, now killed by "every row agrees with Node"
  - `val?` for every receiver → rows and text tests of both files
- Regenerated artifacts: unchanged.
- Flakes: none.
- Deviations:
  1. `fixtures/README.md` was added to `touches` on `main` (b20631e70) after the row was written on the branch, not before the edit as §6 step 3 asks. It is an append-only file (§8).
- Open:
  - T-P6-139 filed, `critical-path`: an alias of a tagged union with a nil (`type M = U | undefined`) loses the nil in the front end, and `m === undefined` is emitted as `false` with no refusal. It is on `main` without this change, so the fixture has no such alias.
  - `us[0]?._tag` over `(U | null)[]` is refused (`TSL-E500`, the existing refusal of an index read over `T | null` elements), and a field `u?: U | null` is refused by the front end (`TSL-E123`): neither has a row.
- Next: the reviewer runs the `packages/translate` suite.

### 2026-12-24T18:22Z · wf143-rev-T-P6-128 · review → done
- Verdict: approved, merged under §9.2 (merge first, check after).
- Diff: inside `touches` (`--touches-diff T-P6-128` → exit 0; the `vitest.config.ts` hunk is one `SPAWNING_TESTS` entry, §8); no tracker edit.
- Acceptance, re-run:
  - `npx vitest run packages/translate/test/nilable-chain-tag.test.ts` → exit 0, 3 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 3528 passed, record 9be4aca85ca06ec1 (on base 1bc741c7c)
  - `pnpm check` → deferred to the sentinel (§9.2)
- Main moved after the suite (T-TRK-53: `model-run.ts`, `packages/smt/src/encode.ts`; the rest is plan). Re-run on the rebased tree: the `model-run*` tests, `encode-rounding`, `nilable-chain-tag`, `optional-chain-tag`, `nilable-chain-calls`, `tests/vitest-projects.test.ts` → exit 0, 237 passed; typecheck, hygiene and both generators below → exit 0. The whole suite was not repeated: the two changes share no file.
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `gen-loop-examples.mjs --check`, `--step 74-corpus-lean` → exit 0. The eight extra files the wave names → exit 0, 312 passed.
- Mutations of `expr.ts`, 6 of 6 killed: `emitOptionTag` without `chainOption`; its bindings dropped; the `tagEq` bindings dropped (row `resultIsA`); the `tagEq` comparison inverted; the `field` branch and the `tagEq` branch each skipped for both nils. Test mutation: `null` removed from `US` → killed by the headline assertion.
- Probes: 40 more Node-against-Lean rows agree (a narrowed `u` passed to a function at the variant and at the union, two both-nils tags compared, `&&`/`||`, the tag bound to a local, `== null`, a `switch` that reads the variant). `d?.h?.u?._tag` with a nil field in the middle is refused (`TSL-E500`, T-P6-56).
- Found: `if (u?._tag === "B") return "b"; return u?._tag` emits ill-typed Lean. It is loud and not this task's: `U | undefined`, whose emission the task does not change, fails the same way. Filed as T-P6-140.
- Deviation accepted: `fixtures/README.md` was amended into `touches` after the edit. The file is append-only (§8) and the list on `main` is right now.
- Hub `packages/translate/src/expr.ts`: clean (`git merge-tree` with `tsl/T-P6-108-unions-of-primitives-and-one-record`).
- R4: no regenerated artifact listed or changed.
- Baseline-only: no failing test in what was run. Flakes: none.
