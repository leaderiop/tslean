---
id: T-P6-137
title: "A destructuring declaration with a type annotation (`const { a }: { a: Len } = { a: xs }`) binds its names at the annotated type, so R-Exact judges the flow"
phase: P6
lane: front
status: done
owner: wf147-impl-T-P6-137
claimed_at: 2026-12-24T19:33:20Z
size: S
priority: critical-path
depends_on: [T-P6-108]
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/annotated-pattern.test.ts"
  - "packages/front/test/fixtures/annotated-pattern/**"
  - "packages/translate/test/annotated-pattern.test.ts"
  - "packages/translate/test/fixtures/annotated-pattern/**"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-137 — the annotation of a destructuring declaration

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf142-rev-T-P6-108`, which met it in a review probe. The unions of T-P6-108 are not needed to reproduce it: it is on `main` at b3b8a8b95.

## Goal
The value of `const <pattern>: T = e` flows into `T`, as the value of `const x: T = e` does, and each name is read from it at `T`.

## Why
`destructure` (`packages/front/src/lower/stmt.ts`) gives its temp the initializer's own type and drops the annotation, so there is no flow site and no conversion. Extracted with no diagnostic and accepted by Lean, with a **wrong value**:

```ts
type R = { readonly length: number }
export function b4(xs: string[]): boolean { const { a }: { a: R } = { a: xs }; return Array.isArray(a) } // Lean: false, Node: true
export function b6(d: Date): boolean { const { a }: { a: { getTime(): number } } = { a: d }; return Array.isArray(a) }
```

The undestructured `const o: { a: R } = { a: xs }` is `TSL-E305`. The same hole is loud in Lean when the name is used at its type: `const { a }: { a: string | number } = { a: s }` with a `typeof a` test, `a.length` on `R`, and each record member of a union (`string | Options`).

## Read first
- `lowerPatternDeclaration` and `destructure` of `packages/front/src/lower/stmt.ts`; how `const x: T = e` declares its local; T-P6-86, T-P3-15

## Instructions
1. Record the failures red: `b4` and `b6` above, a widening (a record with a missing optional field), a union of primitives, an array and a nested pattern, `let`.
2. The temp of an annotated declaration has the annotated type, so the existing flow rules and conversions apply; an annotation the mapper refuses is that refusal.
3. A pattern with no annotation keeps its lowering, byte for byte.
4. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/annotated-pattern.test.ts packages/translate/test/annotated-pattern.test.ts` → exit 0: `b4` and `b6` are `TSL-E305`, and Node-vs-Lean rows for the admitted cases of instruction 1
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/front packages/translate` → exit 0 (one load-timing failure in front, passed alone: reviewer handoff, Flakes)
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- A destructuring assignment (`TSL-E215`) and destructuring parameters (T-P6-45), unless the measurement shows the same defect.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T19:45Z · wf147-impl-T-P6-137 · in-progress → review
- Did: `packages/front/src/lower/stmt.ts`: `lowerPatternDeclaration` hands the mapped annotation to `destructure`, whose temp is declared at it, so the R-Exact flow rules and the translator's conversions judge the initializer as they do for `const x: T = e`. An annotation the mapper refuses is that refusal, located at the annotation. An initializer that is an index read which may be absent with `noUncheckedIndexedAccess` off keeps its own option type and stays `TSL-E230` (typed at the annotation it would be admitted). No annotation: the type passed is the initializer's own, as before. New: `packages/front/test/annotated-pattern.test.ts` (sources inline, no fixture directory), `packages/translate/test/annotated-pattern.test.ts` and its fixture; one `SPAWNING_TESTS` line in `vitest.config.ts`.
- Red first: on the old rule `b4`, `b6`, the tuple, nested, `let` and widening (`{ n, m }: W = p`) forms were extracted with no diagnostic; `{ n, m = 7 }: W = { n }` was `TSL-E230`, now extracted.
- Acceptance:
  - `npx vitest run packages/front/test/annotated-pattern.test.ts packages/translate/test/annotated-pattern.test.ts` → exit 0, 22 tests (`b4`/`b6` are `arrayAsRecordD`/`dateAsRecordD`; Node-vs-Lean rows for 14 functions, flag on and off). The same two with `tests/vitest-projects.test.ts`, the six destructuring files of front and translate and the seven files naming `lower/stmt` or a fixture with an annotated pattern → exit 0, 16 files, 200 tests
  - `gen-tsir-goldens.mjs --check` → exit 0, 53 identical; `gen-corpus-lean.mjs --check` → exit 0, 158 identical; `gen-loop-examples.mjs --check` → exit 0
  - `npx vitest run packages/front packages/translate` → not run: the reviewer's pre-merge gate (§9.2)
  - `pnpm check` → deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-137` → exit 0, 8 paths; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` `71-census-freshness`, `71-tsir-determinism`, `72-tsir-goldens`, `73-assumptions`, `74-corpus-lean`, `88-census-generality-fresh` → exit 0
- Tree: 5f014f4700754454443645feb7552c5a1c8bdef7 before this entry; base 41ff927fe
- Baseline-only: n/a (no full check, §9.2)
- Probes: 6 mutations, 6 killed. Annotation dropped → 15 tests (refusal rows, Lean rows); absent-read guard removed → `indexD`, `parenD`, `nameD`, `rowD`; receiver judged on the value's type → `text`; temp kept at the value's type → refusal rows, "the temp has the annotated type", Lean rows; names read at the value's type → "every function is extracted", "the temp has the annotated type"; untyped-value check inverted → "every function is extracted"
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: the two test files
- Deviations: 1. A flow the translator has no conversion for is now `TSL-E512`, loud, where the pattern used to skip the flow. Measured: a tuple whose members change type (`[string | number] = [s]`; the undestructured form is E512 too), a tagged union into a plain record (`{ t }: { t: string } = u`), and `{ k }: { k: "a" | "b" } = b ? { k: "a" } : { k: "b" }`. 2. `const { n: k }: U = { t: "a", n }` with `U` a tagged union is now `TSL-E500` (the field is read on the un-narrowed union), where it used to be emitted. The last two of 1 and 2 were emitted before this change; instruction 2 asks for the declared type, and no wrong value results.
- Open: none filed. A destructuring parameter with an annotation and a default (`({ a }: { a: R } = { a: ["x"] })`) was already `TSL-E305`: not the same defect.
- Next: the reviewer runs the front and translate suites.

### 2026-12-24T20:55Z · wf147-rev-T-P6-137 · review → done
- Did: review per §9 steps 1 to 4, one test row added, pre-merge gate (§9.2). Verdict: approved, merged at once. Nothing found in the code.
- Acceptance (reviewer's own runs):
  - `npx vitest run packages/front/test/annotated-pattern.test.ts packages/translate/test/annotated-pattern.test.ts` → exit 0, 22 tests, 23 with the added row
  - `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check` → exit 0, before and after the last rebase
  - on base 7b5948103, through `scripts/heavy.mjs --kind suite`: `npx vitest run packages/translate` → exit 0, 3667 passed; `npx vitest run packages/front` → exit 1, 9866 passed, 1 failed (Flakes)
  - `pnpm check` → deferred to the sentinel (§9.2)
- Gates on base 7b5948103: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-137` → exit 0; check-steps `71-census-freshness`, `71-tsir-determinism`, `72-tsir-goldens`, `73-assumptions`, `74-corpus-lean`, `88-census-generality-fresh` → exit 0; the 8 files the wave names → exit 0, 312 tests
- Main moved to c58e08d8c (T-P6-130, T-P6-144, T-P6-146) during the suites. Run again on that base, all exit 0: the cheap gates, the three generators, steps `71-census-freshness` and `88-census-generality-fresh`, and the test files of those three tasks with every `exact*` and `destructuring*` file, this task's two and `tests/vitest-projects.test.ts` (254 tests). The whole suites were not run again.
- Tree: a97d578cd20f988004f436a2a5d89e572fd06bec before this entry; base c58e08d8c
- Baseline-only: n/a (no full check, §9.2)
- Probes: 11 mutations of `lowerPatternDeclaration` and `destructure`, 10 killed by the tests as handed off. The survivor (no annotation → the checker's type at the pattern) refuses `const { v = 5 } = {}`, which is extracted; the row "without an annotation the temp has the type of the lowered value" was added and kills it. About 75 declarations, annotated and not, extracted and translated on `main` and on the branch: 21 without an annotation have byte-identical bodies with the flag on and off; the annotated ones get the outcome of the undestructured form wherever both were written, except deviation 2 below. 34 Node-vs-Lean guards over 20 other annotated forms agree, flag on and off.
- Regenerated artifacts: unchanged
- Flakes: `scale-sweep.test.ts` "20000 functions, each calling the previous one" took 156 s against its 150 s budget in the front suite (1-minute load 52 to 80 during the suite); alone it passed in 44 s, load 53 before and 44 after
- Evidence: the two test files
- Deviations: 1 accepted (`TSL-E512`): the undestructured forms are refused the same way. 2 accepted (`const { n: k }: U = { t: "a", n }` is `TSL-E500`): the undestructured `const u: U = { t: "a", n }; u.n` IS emitted, because the checker narrows `u`; a pattern temp has no narrowing. The refusal is loud and instruction 2 asks for the declared type. Not logged by the implementer: `{ m = 3 }: { m?: number | null | undefined }` is now `TSL-E123` and `{ m = 3 }: { m?: unknown }` `TSL-E230`, where the annotation used to be ignored; undestructured, both annotations are refused too. The claim commit without trackers (971e69fee) was repaired by 028ca95aa.
- Open: none
- Next: nothing

### 2026-12-24T20:55Z · wf147-rev-T-P6-137 · done (correction of the counts in the entry above)
- Probes, as counted from the probe files: 103 declarations (not about 75). 22 of them have no annotation, 18 are extracted, and those bodies are byte-identical to `main`. The 34 Node-vs-Lean guards cover 14 annotated functions (not 20). An annotated form and its undestructured form are admitted or refused alike; the refusal code differs for `{ m = 3 }: { m?: unknown }` (`TSL-E230` against `TSL-E101`). The verdict does not change.
