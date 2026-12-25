---
id: T-P6-197
title: "A loop over an array a false predicate claims holds only nils reads each element as that nil"
phase: P6
lane: translate
status: done
owner: wf168-impl-T-P6-197
claimed_at: 2026-12-25T06:46Z
size: S
priority: critical-path
depends_on: [T-P6-191]
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/test/array-claimed-nils.test.ts"
  - "packages/translate/test/fixtures/array-claimed-nils/**"
  - "vitest.config.ts"
  - "packages/translate/test/narrowing-filters.test.ts"
  - "packages/translate/test/fixtures/narrowing-filters/refused.ts"
  - "packages/translate/test/mutation-expr-s07.test.ts"
  - "packages/translate/test/facade.test.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-197 — a loop over an array claimed to hold only nils

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf165-rev-T-P6-191`: found by a review probe, on `main` before and after T-P6-191.

## Goal
A `for … of` over an array that a written type predicate claims holds only nils gives Node's answer, or fails the model. It never gives the answer of the claimed nil.

## Why
A silent wrong value, measured in the real compiler:

```ts
const isNull = (x: string | null): x is null => x !== ""
const allNull = (xs: readonly (string | null)[]): xs is readonly null[] => xs.length > 0
function forEvery(xs: readonly (string | null)[]): number { if (xs.every(isNull)) { let n = 0; for (const x of xs) { if (x) n = n + 1 } return n } return 0 }   // f(["q"]): Node 1, Lean 0
function forAll(xs: readonly (string | null)[]): number { if (allNull(xs)) { let n = 0; for (const x of xs) { if (x === null) n = n + 1 } return n } return 0 }  // f(["q"]): Node 0, Lean 1
```

`emitForOf` declares the loop's local at the element type the checker narrowed the array to (`null`), while the Lean list keeps the declared elements (`List (Option JsString)`). A place declared at a nil has nothing to check (`narrowedNil`), so the check of T-P6-191 does not see it. `xs.map((x) => (x ? 1 : 2))` over the same array is loud (Lean rejects it), and `xs[0]` is refused (`TSL-E103`).

## Read first
- `emitForOf` and `iterableElem` in `packages/translate/src/stmt.ts`; `storedType`, `narrowedNil` and `narrowedPayload` in `packages/translate/src/expr.ts`; `Run.claimsNil` in `packages/translate/src/model-run.ts`; T-P6-133, T-P6-191

## Instructions
1. Record the failure red, for `every` with a written predicate and for a predicate of the array, over a local, a field and an array of `T | null | undefined`; with a loop that a labelled jump leaves, and with `[...xs]`, `xs.map`, `xs.some` and a destructured element beside it.
2. Declare the loop's local at the element type the list holds, or check the claim. Do the same for an array claimed to hold one kind or one variant, if a probe shows a wrong value there.
3. Make the reference run follow the choice for a module constant.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/array-claimed-nils.test.ts` → exit 0, every row run in Node and in the real Lean compiler
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the new branches are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- A single value claimed a nil (T-P6-191).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25 · wf168-impl-T-P6-197 · in-progress → review
- Did: the defect was not the loop. Any container a written predicate changes inside is held at its declared type in Lean and read at the claimed one. A probe on T-P6-191's tree gave silent wrong values for arrays, records, tuples, maps, function results and `readonly unknown[]`, in loops, aliases, closures, destructuring and landings. So the claim is checked where the container is read, not in `emitForOf`; `stmt.ts` is unchanged.
  - `expr.ts#claimedContainer`: the contents are taken to the claimed type once, at the read (`elementNarrowing`, extended to arrays, tuples, maps, records and `unknown` elements). A false claim is a model failure. A container that lands at its own declared type is passed as it is; a tested one (`xs ? …`) is not checked.
  - `expr.ts#storedReceiver`: a field of a claimed record is read from the record stored, so a claim about another field is not checked. An optional chain checks the whole record.
  - `expr.ts#claimedResult`: the result of a local function claimed `() => null`.
  - `model-run.ts`: `claimsContents`, `receiver`, the result of a call, and `holds` by contents. A constant with a false claim is `TSL-E502`.
  - Refused (`TSL-E500`), read whole: an array claimed a tuple, a claimed function passed on, a recursive record, a record with a changed and a gained field.
  - Now emitted, before rejected by Lean or refused: proved narrowings (`xs.every((x) => x !== null)`) and a `filter` or `find` by a claim about a member or field.
- Red first: `forEvery`, `forAll` and 36 other probe functions gave wrong values; none does now.
- Acceptance, rebased onto `4fbf3d2a6`:
  - `npx vitest run packages/translate/test/array-claimed-nils.test.ts` → exit 0, 4 passed (every function, in Node and in Lean)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - mutants: 33 of 34 killed, below
  - `pnpm check` → deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `gen-loop-examples.mjs --check` → exit 0; `check-plan.mjs` valid, `--touches-diff T-P6-197` all inside; the ten static steps of §9.2 rule 3 → exit 3 (its pass); check-step `88-census-generality-fresh` → ok.
- hub `packages/translate/src/expr.ts`: clean with `tsl/T-P6-175-unknown-element-nil-test` at `69d8ee89c`, in review (`git merge-tree` → exit 0; the two were not tested together).
- Affected tests: 160 files (148 of translate, the guards of every package, `tests/vitest-projects`) → 2098 passed, 1 failed: rule (d) named my untracked probe file. Without it `tests/vitest-projects.test.ts` → 7 passed. The package suite was not run (§9.2 rule 1).
- Mutants, all killed by `array-claimed-nils.test.ts`:
  - emission: the claim never made; checked when held; no pass-through at the landing; the receiver, the stored type and the member's holder as claimed; the result not checked, also of an optional function; the kept element not checked; a gained field refused, or hiding a claim; an option read as present; the held type of an option; functions, maps, records no container; `unknown` array without extractor, or its contents as they are; recursion not stopped; a missing field dropped; a chain reading the stored record
  - reference run: contents not judged, or judged when held; the landing judged, also of an option; the receiver and the stored type as claimed; array, tuple, map and record contents; a gained field judged; the result not judged
  - survivor: the length test of two tuples. Equivalent: TypeScript refuses a predicate between fixed tuples of different lengths.
  - The first round left eight more. Two were redundant branches, now removed; the others got rows. One of those rows showed `b?.v === undefined` answering `true` for a stored `null`, a wrong value of my first version, fixed.
  - Mutants 0 to 2 and 5 to 20 ran before the rebase and that fix, and were not repeated.
- Regenerated artifacts: unchanged. Baseline-only: yes. Flakes: none.
- Deviations:
  1. The claim was made at 16.2 % idle processor, under the 25 % that §14 asks. My script printed the reading and did not test it. The next reading was 35.1 %.
  2. The change was drafted in a detached worktree on T-P6-191's branch while that task was in review, then moved onto `main` after the claim.
  3. `touches` + `narrowing-filters.test.ts`, its `refused.ts` (three refusals are now narrowings) and `mutation-expr-s07.test.ts` (two tests read a local at an array type it is not declared at).
  4. The rebase stopped on `fixtures/README.md` (append-only; all rows kept).
- Open: none.

### 2026-12-25 · wf168-rev-T-P6-197 · review → done
- Verdict: approved, merged under §9.2. baseline-only: yes. `pnpm check`: deferred to the sentinel (§9.2). hub `packages/translate/src/expr.ts`: clean with `tsl/T-P6-165-omitted-undefined-argument` (`git merge-tree`; its only conflict is the append-only `fixtures/README.md`).
- Diff: inside `touches`; no tracker edit; the four deviations are accepted. Deviation 1 (claimed at 16.2 % idle) had no effect on a result. T-P6-175, which the implementer had not tested together with this branch, is merged and is under every result below.
- Probes: about 170 functions of my own; 97 of them get past the extraction and were run over generated values in Node, in the real Lean compiler, and with `main`'s `expr.ts` beside the branch's: owned arrays, spreads, `concat` / `slice` / `reduce`, closures, optional fields and chains, nested tuples and maps, `unknown` elements, members and fields, kinds and variants, reassigned locals, open records of T-P6-160, `every` / `filter`. No wrong value on the branch (28 of them gave one on `main`), and no function that compiled on `main` is now refused.
- Reference run: some 560 constants made from those calls. It refused every one Lean fails. It is stricter than the function in one place, on the safe side: a constant that reads `xs ?? d` with a false claim of `xs` is `TSL-E502`, though the function passes `xs` on and is right.
- Mutants of my own, 28: 23 killed, by `array-claimed-nils.test.ts` after the rows below. Left, none able to give a wrong value: the `plain` test and the key test of two maps (a map of keys of another Lean type is refused `TSL-E205`), the length test of two tuples in `Run.holds` (TypeScript refuses such a predicate), and `isContainer` in `claimsContents` (without it the run only judges more). The values of an index-signature record in `Run.holds` also have no row: every read of such a constant I tried is refused earlier.
- Rows added (review): `orElse` kills "the landing an operand of `??` is given is ignored"; `mapText` kills "a map keeps its values unconverted"; `trueNoted` / `liedNoted` kill "an optional field judged without its `undefined`".
- Found by the package suite, which §9.2 leaves to the reviewer: `facade.test.ts` "binds a fallible row and keeps a pure row a term" failed. Its hand-built call reads `xs` at `number[]` with `xs` declared `number[][]`, which is no program TypeScript makes, as in the two tests of `mutation-expr-s07.test.ts`. The test now types the read as declared; `touches` amended on `main` (`cfa07f9c9`).
- Pre-merge gate on the rebased tree:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 4051 passed, 281 files (record 16deb905ffb3a9fa)
  - `npx vitest run packages/translate/test/array-claimed-nils.test.ts` → exit 0, 4 passed; `gen-corpus-lean.mjs --check` → exit 0, 158 files; `gen-loop-examples.mjs --check`, `gen-tsir-goldens.mjs --check` → exit 0
  - check-steps 53, 72, 74, 75, 79, 88 → ok. 71-census-freshness failed once (`EncodeRefusalReport.ts` and `Walk.ts` "extraction-failed" in the replay, 1-minute load about 50) and passed alone afterwards (load 47.7); it reads no file of this diff
  - `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs` → exit 0; the ten static steps → exit 3 (its pass); the guards → 259 passed; the eight listed files → 312 passed
- R4: nothing to regenerate.
- `main` moved to T-P6-194 (string enums, `packages/front`) after the suite: rebased (`fixtures/README.md` stopped twice, append-only, every row kept) and re-ran what it can affect, all exit 0: the tests of this task and of the test files both touch, the three generators' `--check`, typecheck, the static steps (exit 3, their pass) and the guards.
- `main` moved again, to T-P6-165 (one line of `omittedArguments` in `expr.ts`, apart from this diff): rebased the same way and re-ran 26 test files (this task's, T-P6-165's and every translate test that names an omission; 256 passed), the guards (259), typecheck, `gen-corpus-lean.mjs --check` and `gen-loop-examples.mjs --check` → exit 0. The whole suite was not repeated. Later commits of `main` are claims only.
