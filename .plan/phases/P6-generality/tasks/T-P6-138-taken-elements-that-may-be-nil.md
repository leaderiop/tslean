---
id: T-P6-138
title: "`const x = xs.pop()` (or `shift()`) on a local builder whose elements may be nil emits ill-typed Lean"
phase: P6
lane: translate
status: done
owner: wf146-impl-T-P6-138
claimed_at: 2026-12-24T21:01Z
size: S
priority: normal
depends_on: [T-P6-127]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/builders.ts"
  - "packages/translate/test/taken-nilable-elements.test.ts"
  - "packages/translate/test/fixtures/taken-nilable-elements/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-138 — an element taken out of an array of nilable elements

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf143-impl-T-P6-127`, which met it in a probe. No optional chain is needed to reproduce it, and it fails the same way without T-P6-127.

## Goal
A taking call (`pop`, `shift`) on an owned local whose elements may be nil hands out the element at the type TSIR records and agrees with Node, or is refused with a located code.

## Why
Extracted with no diagnostic, emitted with no refusal and rejected by Lean ("`x` has type `Option (Option JsNum)` but is expected to have type `Option JsNum`"), with or without `?.`:

```ts
export function plainPop(ys: (number | undefined)[]): number | undefined { const xs = [...ys]; const x = xs.pop(); return x }
export function chainPop(ys: (number | undefined)[]): number | undefined { const xs = [...ys] as (number | undefined)[] | undefined; const x = xs?.pop(); return x }
```

`emitTakenRead` returns `List.getLast?` / `List.head?` of the elements as it is, one `Option` too many. The library rows that read an element join it (`elementResult`, T-BLT-15). The failure is loud, never a wrong value.

## Read first
- `emitTakenRead` and `elementOptionOf` of `packages/translate/src/expr.ts` (hub), `TAKEN_ELEMENTS` of `packages/translate/src/builders.ts`, T-P0-79, T-BLT-15, T-P6-127

## Instructions
1. Record the failures red through the real compiler, for elements `T | undefined`, `T | null` and `T | null | undefined`: the last two make the result `T | null | undefined` (`TsLean.Nilable`).
2. Join the element into the result's carrier, or refuse.
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/taken-nilable-elements.test.ts` → exit 0: Node-vs-Lean rows with an empty array, a nil element and a present one
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/translate` → exit 0
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- The update of the local itself (T-P6-127).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T21:13Z · wf146-impl-T-P6-138 · in-progress → review
- Did: `packages/translate/src/expr.ts`: `emitTakenRead` puts the element in the carrier of the call's value (new `joinTaken`): elements `T | undefined` by `_root_.Option.join`, `T | null | undefined` by `Option.getD … Nilable.undef`, `T | null` by `Option.elim … Nilable.undef Nilable.ofNullOption`, elements that are only `undefined` as `()`; a tuple receiver is refused (`TSL-E500`). `emitExpr` applies the conversion recorded for a taking call to the element read, not to the builder's update. `packages/translate/src/builders.ts`: `takenReadOf` also gives the call the read is a copy of.
- Second defect, found while recording the failures: `const x: number | null | undefined = xs.pop()` emitted `xs := (Nilable.ofUndefOption (List.dropLast xs))`, ill-typed in Lean, also over elements that are never nil. The conversion is keyed to the call node by identity, and the read is a copy of it. Fixed here (rows `widened`, `widenedPlain`).
- Red first: with `expr.ts` and `builders.ts` of `main`, the new test exits 1 with Lean type mismatches in the fixture functions, for elements of all three nil forms and for the widened declarations.
- Acceptance:
  - `npx vitest run packages/translate/test/taken-nilable-elements.test.ts` → exit 0, 4 passed (re-run after the rebase, with `unknown-holder-loop.test.ts`)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 corpus files byte-identical
  - `npx vitest run packages/translate` → not run by the implementer (§9.2 rule 1), the reviewer's
  - `pnpm check` exits 0 → deferred to the sentinel (§9.2)
- Affected tests: `npx vitest run packages/translate/test/{unknown-holder-loop,local-builder-rebinding,nilable-local-writes,nested-option,lambda-builders,flow-conversions,kept-index-conversion}*.test.ts` → exit 0, 6 files, 68 passed; `…/{call-callee-guard,expression-chain-depth,wellformed}.test.ts` → exit 0, 52 passed.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-138` → exit 0; `gen-loop-examples.mjs --check` → exit 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>` for `74-corpus-lean`, `84-translate-imports`, `88-census-generality-fresh` → exit 0 each. Steps 71 to 73 were not run: no front, TSIR or fixture-corpus input changes. After those runs, only a comment of `expr.ts` was reworded and the branch rebased.
- Tree: branch head before this entry 4f175c9ef, tree 829ee51b2; base eee675868
- Baseline-only: not applicable (no full check by the implementer)
- Probes (mutation → killing test; 11 of 11 killed): `T | undefined` not joined, `T | null | undefined` not joined, `T | null` read as `T | undefined`, an empty array handing out `null` (over `T | null`, over both nils), only-`undefined` elements left as an `Option`, the chain not looked through, the chain read not joined → the Node-vs-Lean rows; the update converted again, the read not converted → the rows and the `widenedPlain` text test; the tuple refusal removed → the tuple test. The only-`undefined` mutant survived first (its row tested a constant comparison); the row now returns the element.
- Regenerated artifacts: unchanged
- hub packages/translate/src/expr.ts: clean (no co-holder at the claim, shared 1/2)
- Flakes: none (1-minute load 59.30 at this entry)
- Evidence: the test file and its fixture
- Deviations: 1. touches amended on `main` with `packages/translate/src/builders.ts` for the conversion fix. 2. `node scripts/check-lean-axioms.mjs TsLeanCorpus` exits 1 in this worktree because `TsLeanCorpus` is not built there (no `TsLeanCorpus.olean`), so it audited nothing; the diff holds no Lean file and the corpus is byte-identical.
- Open: `typeof x` on an element of `(string | number | null)[]` is still refused, located (`TSL-E500`, a type test on an option of both nils): not a taking-call defect.
- Next: the reviewer's pre-merge gate (§9.2 rule 3)

### 2026-12-24T22:08Z · wf146-rev-T-P6-138 · review → done (approved, §9.2)
- Diff read against Goal, Out of scope and §7; no tracker edit on the branch; all paths inside `touches` on `main`.
- Added by the reviewer: `packages/translate/test/taken-nilable-elements.test.ts` was missing from `SPAWNING_TESTS`, so `tests/vitest-projects.test.ts` rule (d) failed (1 of 312 in the eight listed files). One line of `vitest.config.ts` (§8, no `touches` entry); that file then passes. No new test row.
- Acceptance, re-run: the task test → exit 0, 4 passed; `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical.
- Independent mutants: 12 of 14 killed by the task test (update converted again, read not converted, chain not looked through, only-`undefined` elements, `T | undefined` not joined, both nils defaulted to `null`, both nils not joined, `T | null` absent as `null`, element `null` as `undefined`, chain read not joined, plain read not joined, tuple refusal off). The 2 survivors drop `types.resolve` of the array and of the element: they matter only for a TSIR `alias` declaration, which the front never builds, so they are equivalent on every reachable input.
- Probes through the real compiler, removed after: elements that are unions, literal unions, arrays, booleans; a declared type wider by a union, a nil, both, or `unknown`; a `while` loop; an async function; an absent chain; a generic. All elaborate, or are refused with a code, but for the two below.
- Filed, neither caused by this diff nor special to a taking call: **T-P6-155** (a `void[]` element read by `pop`, an index or `find` compares unequal to `undefined`: silent wrong value) and **T-P6-156** (`const x: number | undefined = undefined` emits an untyped `none`, which Lean rejects).
- Pre-merge gate on the rebased tree: `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 3745 passed, 242 files, record 84d2cea9989a8378; `typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff`, `gen-corpus-lean --check`, `gen-loop-examples --check`, steps `74-corpus-lean`, `84-translate-imports`, `88-census-generality-fresh` → exit 0 each; the eight listed files: 311 of 312, the one failure fixed as above.
- `main` then moved by T-P6-150 (front only) and plan commits: rebased; typecheck, hygiene, both generators, step 88 and 6 affected test files → exit 0 each.
- Deviations judged: 1 (`builders.ts`) needed and amended on `main`; 2 (axiom audit) not applicable, no Lean file in the diff and the corpus byte-identical; steps 71 to 73 not applicable, no front or TSIR input.
- R4: no regenerated artifact listed or changed. hub packages/translate/src/expr.ts: co-holder T-P6-145 claimed at 22:06Z, no commits to compare.
- `pnpm check`: deferred to the sentinel (§9.2). Baseline-only: not applicable. Flakes: none.
