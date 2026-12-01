---
id: T-P6-36
title: "Two destructuring declarations in one module produce two outcome rows with the same id `v:<rel>#anonymous`"
phase: P6
lane: front
status: done
owner: wf31-impl-T-P6-36
claimed_at: 2026-12-01T18:43:53Z
size: S
priority: normal
depends_on: [T-P6-35]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/anonymous-outcome-id.test.ts"
  - "packages/front/test/fixtures/anonymous-outcome-id/**"
  - "fixtures/README.md"
  - "packages/front/test/sibling-declarators.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: null
---

# T-P6-36 — every outcome row has a distinct declaration id

> **Status:** `done` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** T-P6-35's review (wf27, 2026-12-01); filed by the orchestrator.

## Goal

No two outcome rows of one program share a `DeclId`. Today a declaration with no single name (a destructuring `const [a, b] = e` / `const { x } = o`, which is refused until T-P6-19) gets the id `v:<rel>#anonymous` in `packages/front/src/lower/module.ts`, so two of them in one module give two rows with one id. Reports, the census and the digest key on that id, so one row can hide or overwrite the other.

## Instructions

1. Test first: a module with two refused destructuring declarations; assert two outcome rows with distinct ids (and that this fails on main).
2. Give such a row an id that is unique and deterministic: for example the bound names (`v:<rel>#{a,b}`) or the source position. Keep it stable across runs, and keep corpus output byte-identical (or regenerate with the reason).
3. Add a program-wide check that outcome ids are unique (an internal error if not), unless T-P6-35 already added one for declarations; reuse it.

## Acceptance criteria

- [x] `npx vitest run packages/front/test/anonymous-outcome-id.test.ts` → exit 0, and fails on main
- [x] `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`, check-steps 71-census-freshness and 88 → pass
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- Lowering destructuring declarations (T-P6-19).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · orchestrator · created
- From T-P6-35's reviewer open item.

### 2026-12-01T19:10Z · wf31-impl-T-P6-36 · in-progress → review
- Did: `packages/front/src/lower/module.ts`: new `declaratorName(ctx, declaration)` (+ `patternNames`) names a module-level declarator's outcome row by its identifier, or, for a binding pattern, by the names it binds (source order, through nested patterns, rest included) and the pattern's position: `v:<rel>#{a,b}@<line>:<column>`. Used at the three places that fell back to `"anonymous"`: `lowerModuleDeclarator` (the TSL-E230 row and every later id of that declarator), the `contained` fallback of `lowerModuleConst`, and `lowerAmbient` (`declare const [p, q]`, TSL-E243). A brace never occurs in an identifier, so the id is no user declaration's id (qadi's `AuthSubject.ts` has a real constant `anonymous`, whose id `v:…#anonymous` the old fallback shared); the position separates two patterns binding the same names (`var [r]` twice) or none (`const []`, `const {}`). Deterministic (span of the pattern), no message changed. New test `packages/front/test/anonymous-outcome-id.test.ts` (5 tests) with fixture `packages/front/test/fixtures/anonymous-outcome-id/` (`input.ts`, `ambient.ts`, `tsconfig.json`); `packages/front/test/sibling-declarators.test.ts`: the pattern row is now `{q}@1:21` (2 lines); fixture provenance row in `fixtures/README.md`.
- Acceptance:
  - `npx vitest run packages/front/test/anonymous-outcome-id.test.ts` → exit 0, 5 passed; on main (commit 22b453e6, test only, before the fix) → 3 of 4 failed (distinct ids, the `{a,b}@4:14`… names, the `anonymous` constant's sole row)
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 51 goldens byte-identical
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 138 corpus files byte-identical
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → exit 0 ("qadi.json is fresh (49/986 extracted across 73 modules, qadi @ a3ac039a)"; qadi has no module-level destructuring, its `#anonymous` row is the real constant)
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 88-census-generality-fresh` → exit 0 (fresh run, TSL-C3 26/636, byte-identical)
  - `pnpm check` exits 0: deferred to §9 step 5 (reviewer / merge train; no §7 exception (a)/(b) applies)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (ok); `node scripts/check-plan.mjs` → exit 0 (590 tasks valid, 1 warning: stale tracker on the branch, by design §2).
- Pre-review gate: `npx vitest run packages/front` → exit 0, 107 files, 7323 passed. Check-steps (each its own `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN>`): 71-census-freshness 0, 71-tsir-determinism 0, 72-tsir-goldens 0, 73-assumptions 0, 74-corpus-lean 0, 88-census-generality-fresh 0. Only `packages/front` is touched.
- Tree: code tree 1e2e30af (HEAD f7bc7275 before this entry); base main 7aa4413e.
- Baseline-only: n/a (no full check by the implementer, §7)
- Probes (implementer mutations, each run on anonymous-outcome-id.test.ts + sibling-declarators.test.ts):
  - M1 pattern name → `"anonymous"` → killed (29 failures, e.g. "a destructuring row is named by its bound names…")
  - M2 drop the position (`{names}` only) → killed (28; incl. "two destructuring declarations … distinct ids": `var [r]` twice, `const []`/`const {}`)
  - M3 drop the names (`{}@l:c`) → killed (27)
  - M4 `patternNames` without recursion into nested patterns → killed ("{x,z,rest}@5:14" expected)
  - M5 `lowerAmbient` fallback reverted to `?? "anonymous"` → killed ("an ambient destructuring declaration …", "distinct ids")
  - M6 `lowerModuleDeclarator` id reverted → killed (28)
  - M7 `contained` fallback in `lowerModuleConst` reverted → SURVIVED, equivalent on every reachable input: `declaredName` runs only when the declarator's lowering throws; for an identifier declarator both forms return the identifier, and for a binding pattern `lowerModuleDeclarator` returns the TSL-E230 refusal right after `declaratorName`, before any lowering that can throw (a throw there would come from `declaratorName` itself, which the fallback would re-raise). Kept for consistency so no path can produce `#anonymous`.
- Regenerated artifacts: unchanged (TSIR goldens, Lean corpus, both censuses byte-identical; no digest input changed).
- Flakes: none. Load average during runs 28–42 (1-min).
- Evidence: commits 22b453e6 (red test), and the fix commits on tsl/T-P6-36-anonymous-outcome-id.
- Deviations:
  1. **Instruction 3 (program-wide outcome-id assertion) not landed here; filed as T-P6-38 (plan commit 801941c3 on main).** T-P6-35's `assertUniqueDeclIds` covers TSIR declaration ids, not outcome rows. A probe on main 7aa4413e shows legal TypeScript already gives several outcome rows with one id, independent of destructuring: `var v = 1; var v = 2` (two `v:#v` refused TSL-E231), interface merging (two `t:#I` typeOnly), enum merging (two `t:#E` refused TSL-E114), and `function f` + `namespace f` (`v:#f` both extracted and refused TSL-E242). An internal-error assertion would fire on all four; making them one row each (coalescing merged declarations, keeping TSIR consistent) is beyond this S task. The Goal holds for every id this task synthesizes; T-P6-38 (depends_on T-P6-36) carries the remainder and the assertion.
  2. touches amended (§6.3), neither overlapping an in-flight task: `fixtures/README.md` (provenance row, append-only §8), `packages/front/test/sibling-declarators.test.ts` (T-CHK-37's test asserted the old `anonymous` row key; its owners T-CHK-37/T-OUT-22/T-CLAIM-EXIT are done).
- Open: T-P6-38 (merged/redeclared declarations; the program-wide outcome-id assertion).
- Next: reviewer: §9 step 5 / merge train; the `pnpm check` acceptance line is yours.


### 2026-12-01T20:40Z · wf31-rev-T-P6-36 · review (approved (train))
- Reviewed: diff `main...tsl/T-P6-36-anonymous-outcome-id` against Goal/Instructions/Out of scope; files inside `touches` (the two §6.3 amendments are justified: `fixtures/README.md` is append-only, `sibling-declarators.test.ts` asserted the old row key); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. No spec/, no Lean, no regenerated artifact listed (R4: nothing to regenerate; goldens/corpus `--check` byte-identical).
- Acceptance (re-run by the reviewer, clean branch, then on the rebased tree):
  - `npx vitest run packages/front/test/anonymous-outcome-id.test.ts packages/front/test/sibling-declarators.test.ts` → exit 0, 136 passed; with `main`'s `module.ts` restored under the new test → 4 of 5 failed (distinct ids, names/position, ambient, `anonymous` constant's sole row): fails on main, confirmed.
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 51 goldens byte-identical; `gen-corpus-lean.mjs --check` → exit 0, 138 files byte-identical.
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN>` one at a time: 71-census-freshness 0 (qadi.json fresh, 49/986), 71-tsir-determinism 0, 72-tsir-goldens 0, 73-assumptions 0, 74-corpus-lean 0, 88-census-generality-fresh 0.
  - `pnpm check` exits 0: left to the merge train (§9.1); not ticked here.
- Pre-merge gate (rebased onto main cf4997ac; main moved by plan-only commits): `npx vitest run packages/front` → exit 0, 107 files, 7323 passed; check-steps above; cheap gates: `pnpm typecheck:packages` 0, `node scripts/check-front-hygiene.mjs` 0 (ok), `node scripts/check-plan.mjs` 0 (591 valid, 1 warning: stale tracker on the branch, by design §2).
- Reviewer mutations (independent; each on anonymous-outcome-id + sibling-declarators):
  - R1 `patternNames` skips rest elements → killed (1, `{x,z,rest}@5:14`)
  - R2 names sorted → killed (1)
  - R3 line/column swapped → killed (27)
  - R4 `lowerAmbient` id without the position → killed (1, ambient test)
  - Survivors: none. Implementer's M7 (the `contained` fallback) accepted as equivalent: `lowerModuleDeclarator` returns the TSL-E230 refusal for a pattern right after `declaratorName`.
- Probes at the interface (`extractProgram`): holes/defaults/nested (`const [a = 1, , ...b]` → `{a,b}@1:7`, `const { x: { y }, z = 2 }` → `{y,z}@2:7`), two patterns in one statement (`{m}@3:7`, `{n}@3:18`), top-level expression statements (`top-level@4`, `top-level@5`, distinct): all distinct. DeclId codec (`isPathId`) accepts the new form (one `#`); `programNames` in the generality census skips it (not an identifier), as it should.
- Deviation 1 (instruction 3 → T-P6-38): reproduced on the branch: `var v` twice → two `v:#v` (TSL-E231), merged `interface I` → two `t:#I`, `function f` + `namespace f` → `v:#f` extracted and refused. An internal-error assertion would fire on valid TypeScript; filing it per §6 step 5 (801941c3, depends_on T-P6-36) is correct, not silent scope loss. Accepted.
- Deviation 2 (touches amended): accepted.
- Flakes: none. Load 28–91 (1-min) during the runs.
- Baseline-only: n/a (no full check by the reviewer: merge train).
- Verdict: approved (train)
train: ready

### 2026-12-01T22:20Z · wf31-train-1 · review → done
- Train: wf31-train-1 (§9.1), carried alone; boarded on main 40e87f3c after train wf30-train-3 cleared `.git/tsl-train`. Stack applied cleanly; no regenerated artifact listed (R4: nothing to regenerate).
- full gate: train wf31-train-1, `pnpm check` on stack 13179b62 (main 40e87f3c + T-P6-36) → exit 1, baseline-only: yes. vitest 12896 tests: the 3 known `evaluate-decision.differential` failures plus 3 load-timing failures, each passing alone (§11 rule 10): `packages/front/test/scale-sweep.test.ts` "10,000 interfaces … within 20 s" (34249 ms in the gate) → 1 passed alone, load 39.52; `packages/drt/test/tsrunner.test.ts` "a nested timer (20 ms then 20 ms)" → 1 passed alone, load 37.04; `packages/cli/test/drt-gate.test.ts` "leakySpin" → 2 passed alone, load 38.64. Load during the gate 16–98 (1-min). All 92 check-steps ok (71-census-freshness, 72-tsir-goldens, 74-corpus-lean, 88-census-generality-fresh, 90-report-claims, …).
- Main moved during the gate (40e87f3c → 25208cbe: T-TRK-29, scripts/census only, plus plan commits; no package the train touches). §9.1 step 6: rebased onto 25208cbe (clean) and re-ran what those commits can affect: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 71-census-freshness 0, 88-census-generality-fresh 0, 72-tsir-goldens 0, 74-corpus-lean 0; `pnpm typecheck:packages` 0; `npx vitest run tests/qadi-snapshot.test.ts packages/front/test/anonymous-outcome-id.test.ts packages/front/test/sibling-declarators.test.ts` → 151 passed.
- Acceptance: `pnpm check` exits 0 ticked from the train gate (baseline-only).
