---
id: T-P6-132
title: "A non-null assertion on a `T | null | undefined` (`x!`, `m.get(k)!`, `x as T`) emits ill-typed Lean"
phase: P6
lane: translate
status: review
owner: wf147-impl-T-P6-132
claimed_at: 2026-12-24T21:22Z
size: S
priority: normal
depends_on: [T-P6-131]
human_gate: null
touches:
  - "packages/translate/src/convert.ts"
  - "packages/translate/test/nilable-assertions.test.ts"
  - "packages/translate/test/mutation-convert.test.ts"
  - "packages/translate/test/fixtures/nilable-assertions/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-132 — the assertion that removes both nils

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf142-impl-T-P6-131`, which met it in a probe. No external is needed to reproduce it.

## Goal
`x!` and `x as T` on a `T | null | undefined` read the payload, with a model failure at either nil, as they do on a value with one nil.

## Why
Extracted with no diagnostic, emitted with no refusal and rejected by Lean ("Invalid field `getDM`: The environment does not contain `TsLean.Nilable.getDM`"):

```ts
export function bangVar(x: number | null | undefined): number { return x! }
export function bangCall(x: number | null | undefined): number { return give(x)! + 1 } // give returns its argument
export function bangGet(m: Map<string, number | null>, k: string): number { return m.get(k)! }
```

`conversion` of `packages/translate/src/convert.ts` plans an `unwrap` for any option, and `applyConversion` binds it through `getDM`, which only `Option` has; the value is `TsLean.Nilable` since T-P6-56. The failure is loud, never a wrong value.

## Read first
- `conversion` and `applyConversion` in `packages/translate/src/convert.ts`, T-FLOW-16, T-P6-56, T-P6-131

## Instructions
1. Record the failures red through the real compiler, for `x!` and for `x as T`, on a parameter, a program call and an external call.
2. Unwrap a `none: "both"` value through `TsLean.Nilable.val?`, also where a projection to a union arm or member follows.
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/nilable-assertions.test.ts` → exit 0: Node-vs-Lean rows with a present value, and a model failure at each nil
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- An assertion that removes one nil only (`x as T | null`): it is refused (TSL-E512).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T21:48Z · wf147-impl-T-P6-132 · in-progress → review
- Did: `packages/translate/src/convert.ts`: the `unwrap` conversion carries `both` (the option's `none` is `both`), and `applyConversion` then binds `(TsLean.Nilable.val? x).getDM …`, also where a rebuild, a union-arm projection or a primitive-member projection follows. New `nilable-assertions.test.ts` and its fixture (24 asserting functions and 2 one-nil controls): parameter, alias, program call, external calls (`Map#get`, `at`), field, tuple member, receiver, callback, conditional arm. `mutation-convert.test.ts` line 646 pins the exact shape, so it gains `both: false`. `SPAWNING_TESTS` and `fixtures/README.md` rows.
- Red first: with `convert.ts` of `main`, the same test (a draft of the fixture, before the two refused element reads were dropped) fails in the real compiler with 24 × "Invalid field `getDM`: The environment does not contain `TsLean.Nilable.getDM`", for `x!` and `x as T`, on the parameter, program-call and external-call functions.
- Acceptance:
  - `npx vitest run packages/translate/test/nilable-assertions.test.ts` → exit 0, 3 passed (present values equal Node's; a model failure `.model .unsupported` at each nil; a control with 3 wrong guards rejected)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 corpus files byte-identical
  - `npx vitest run packages/translate` → not run: the reviewer's pre-merge gate (§9.2)
  - `pnpm check` → deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-132` → exit 0 (8 paths); `gen-loop-examples.mjs --check` → exit 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → exit 0; `npx vitest run tests/vitest-projects.test.ts` → exit 0.
- Affected tests: 15 files of `packages/translate/test` (`convert`, `mutation-convert`, `flow-conversions`, `cast-option-unwrap`, `null-and-undefined-option`, `null-undef`, `nonnull-in-chain`, `variant-cast`, `primitive-unions`, `nilable-externals`, `nilable-chain-calls`, `nilable-local-writes`, `emission-throw-sweep`, `index-variant-narrowing`, `nilable-assertions`) → exit 1, 284 of 285 passed; the one failure was `mutation-convert` line 646 above. After its edit, `npx vitest run` of `mutation-convert`, `nilable-assertions` and `convert` → exit 0, 201 passed; `convert.ts` did not change in between.
- Tree: the code commit `051bdc81c`, tree `6ca199a1d`; base `c53b4c135`
- Baseline-only: no full check ran (§9.2)
- Probes: 8 mutants, 8 killed, all by `nilable-assertions.test.ts`:
  - `both = false` → all three tests; `both = true` → the rows test (`onlyUndefined`, `onlyNull`) and the text test; `both = src.none !== "undef"` → the same two
  - `both: false` at the identity payload → all three; at the converted payload → the rows test only; at the arm projection and at the primitive member → the rows and text tests
  - `c.both` inverted in `applyConversion` → all three
- Regenerated artifacts: unchanged
- Flakes: none as a test failure. A first run of the 15 files was cut by its own 590 s limit at a 1-minute load of 183 and gave no result; the run cited above is the second.
- Evidence: this file and the test
- Deviations: 1. `touches` +`packages/translate/test/mutation-convert.test.ts`, amended on `main` in `c53b4c135` before the edit.
- Open: probed and left alone, because each has its refusal already: `xs[i]!` on a list whose elements hold `null` (TSL-E500, `null` and the absent `undefined` would become one value), `(h?.v)!` where the chain's own value keeps both nils (refused by the translator, T-P6-105), a record with `opt?: T | null` (TSL-E123).
- Next: run the `packages/translate` suite once, then merge (§9.2).
