---
id: T-P6-131
title: "An external call whose type holds `T | null | undefined` (`m.get(k)` on a `Map<string, number | null>`, `xs.at(0)` on a `(number | null)[]`) is declared with `Option` and emits ill-typed Lean"
phase: P6
lane: translate
status: review
owner: wf142-impl-T-P6-131
claimed_at: 2026-12-24T14:13Z
size: S
priority: normal
depends_on: [T-P6-105]
human_gate: null
touches:
  - "packages/translate/src/externals.ts"
  - "packages/translate/test/nilable-externals.test.ts"
  - "packages/translate/test/fixtures/nilable-externals/**"
  - "packages/translate/test/nilable-chain-calls.test.ts"
  - "packages/translate/test/mutation-emit-shapes.test.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-131 — an external's signature with both nils

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf141-rev-T-P6-105`, which met it in a review probe. No optional chain is needed to reproduce it, and it fails the same way without T-P6-105.

## Goal
An external call whose receiver, argument or result type holds `T | null | undefined` emits Lean that compiles, with the external declared on `TsLean.Nilable`, or is refused.

## Why
Extracted with no diagnostic, emitted with no refusal and rejected by Lean ("has type `Option JsNum` but is expected to have type `Nilable JsNum`"; for `mget`, "`m` has type `JsMap (Nilable JsDate.Cell)` but is expected to have type `JsMap (Option ?m)`"):

```ts
export function plainAt(x: (number | null)[]): number | null | undefined { return x.at(0) }
export function plainGet(x: Map<string, number | null>): number | null | undefined { return x.get("a") }
export function mget(m: Map<string, Date | null | undefined>, k: string): number | undefined { return m.get(k)?.getTime() }
```

`generalisedType` of `packages/translate/src/externals.ts` spells every option `Option`, whatever its `none`; the values are `TsLean.Nilable` since T-P6-56. The failure is loud, never a wrong value.

## Read first
- `generalisedType` and `externalSignature` in `packages/translate/src/externals.ts`, T-P6-56, T-P6-105, T-BLT-12

## Instructions
1. Record the failures red through the real compiler, for a both-nils result, receiver element and argument.
2. Declare `none: "both"` as `TsLean.Nilable`. A chain whose own value holds both nils stays refused (T-P6-105).
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/nilable-externals.test.ts` → exit 0: the three probes, compiled by Lean
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- A facade row for `at` or `get` over `T | null` elements: they stay externals.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T14:24Z · wf142-impl-T-P6-131 · in-progress → review
- Did: `generalisedType` of `packages/translate/src/externals.ts` spells an option that holds both nils `TsLean.Nilable`; one nil stays `Option`. The emitter and `External.lean` share the function, so the name a module calls and the declaration change together. New test, its fixture, a provenance row and a `SPAWNING_TESTS` row. The wrong comment of `nilable-chain-calls.test.ts` ("no front end records one today") is corrected.
- Red first, through the real compiler, before the fix: `plainAt`, `plainGet`, `mget`, and in the same probe an element (`atBoth`, `toReversed`), an argument (`includes`, `indexOf`, `with`) and a callback parameter (`forEach`). The old rule restored (M1) fails all 4 tests of the new file.
- Acceptance:
  - `npx vitest run packages/translate/test/nilable-externals.test.ts` → exit 0, 4 passed: the module compiled by Lean against the `opaque` declarations as they are written; every fixture function run in Node and `#guard`ed on the emitted Lean, each external implemented at its declared type; a control guard that must fail; the signature's text at every place
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - mutants: 6 of 6 killed (below)
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 229 files, 3511 passed, record a41269843b59aabc
  - `pnpm check` exits 0 → deferred to §9 step 5 (`TSL_CHECK_PROFILE=ci pnpm check`)
- Gates, each → exit 0: `pnpm typecheck:packages`; `node scripts/check-front-hygiene.mjs`; `node scripts/check-plan.mjs`; `node scripts/check-plan.mjs --touches-diff T-P6-131` (8 paths); `node --experimental-strip-types scripts/gen-loop-examples.mjs --check`; `node scripts/drt-mutation.mjs --check-fresh`; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 53-loop-examples, 74-corpus-lean, 75-lake-corpus, 79-source-maps, 84-translate-imports, 88-census-generality-fresh; `npx vitest run tests/vitest-projects.test.ts packages/translate/test/nilable-externals.test.ts packages/translate/test/nilable-chain-calls.test.ts` (16 passed).
- Tree: e60063bbf8867cc20aa16b03717f49034a20974b (before this entry); base 7ab89ff6b
- Baseline-only: not measured, no full check was run.
- Implementer mutations → killing test, all in `nilable-externals.test.ts`:
  - M1 always `Option` (the old rule), M2 always `Nilable`, M3 the test inverted, M4 `null` alone also `Nilable` → all four tests; M5 `undefined` alone also `Nilable` → declared, rows, signature text
  - M6 a chain receiver with both nils not read as its payload (code not changed here, now pinned) → signature text only
- Regenerated artifacts: unchanged. Flakes: none.
- hub: none held.
- Deviations: 1. `packages/translate/test/nilable-chain-calls.test.ts` (the comment) and `fixtures/README.md` (append-only row) added to `touches` in the claim commit.
- Open: T-P6-132 filed. An assertion that removes both nils (`m.get(k)!`) is still ill-typed Lean, loudly. It is not about externals: `x!` on a parameter `number | null | undefined` fails the same way, in `convert.ts`. So one consumer of these externals' results does not compile yet. Nothing in the fixture uses it.
- Next: `x?.at(0)` over `(number | null)[]` stays refused (TSL-E500, T-P6-105); checked in a probe.
