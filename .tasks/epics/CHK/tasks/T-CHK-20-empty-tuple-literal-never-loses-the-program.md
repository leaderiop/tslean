---
id: T-CHK-20
title: "An empty tuple type `[]` or literal never loses the program: contain the trust scan's type query and refuse the one declaration by kind"
phase: CHK
lane: front
status: done
owner: impl-T-CHK-20
claimed_at: 2026-10-05T13:12Z
size: S
priority: critical-path
depends_on: [T-CHK-06]
human_gate: null
touches:
  - "packages/front/src/trust.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/empty-tuple.test.ts"
  - "packages/front/test/fixtures/empty-tuple/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.19]
fulfils: []
relates: [T-CHK-04, T-CHK-06, T-CHK-13]
---

# T-CHK-20 — An empty tuple never loses the program

> **Filed 2026-10-05 under PROTOCOL §6.5** (`[claude-filer21]`), from the T-CHK-06 round-1 review.

## Goal
`export function emptyLit(): [] { return [] }` (and `const e: [] = []` in a body) no longer makes `extractProgram` throw. The one declaration is refused by kind (or extracted, if T-CHK-06's tuple admission already covers `[]`); every sibling declaration of the same program is still extracted.

## Why
`extractProgram` throws `the checker panicked on a query whose answer the lowering needs` from `certain` (`packages/front/src/tsapi.ts:283`), called by the walk of `scanAnyTypedValues` (`packages/front/src/trust.ts:72`) on the `adapter.typeAt(node)` query for the `[]` expression node. The whole program is lost (siblings included), the failure class T-CHK-04's containment rule exists to prevent (D-09 enforcement (ii)): a contained native read that panics is refused or leaves the fragment identical, never a throw out of the pipeline.

## Findings addressed
- C09.19: closed.

## Decision
- D-09 enforcement (ii) and T-CHK-04's `certain` rule.

## Read first
- `packages/front/src/trust.ts` (`scanAnyTypedValues`, how import clauses are contained and skipped), `packages/front/src/tsapi.ts` (`certain`, `typeAt`, `containFailure` usage).
- T-CHK-06 handoff (the tuple audit table: is `[]` an admitted type?).

## Deliverables
- **`trust.ts`:** the scan contains the panicking `typeAt` query for a node (skip that node as it does for import clauses) so the scan never throws. The declaration holding the node is refused by a located diagnostic of the existing kind for a value the type mapper cannot map, or extracted when `[]` is admitted by T-CHK-06; it must never be silently scanned as "no `any`-typed value" when the query panicked (that would be a soundness hole in the trust scan): a skipped node is recorded as an unknown, and an unknown makes the declaration refused. If the right fix is in the checker query instead (`typeAt` for an empty array literal), make it in `tsapi.ts` through a PROTOCOL §6.3 amendment with the V8 ordering edges added in the same commit.
- **Tests (`empty-tuple.test.ts`, fixture `empty-tuple/`):** one source with a sibling declaration `ok(): number { return 1 }` and `emptyLit(): [] { return [] }`, and a second with `const e: [] = []` in a body of `bodyLit`: `extractProgram` returns, `ok` is extracted, the `[]` declaration is refused by kind (assert the code and the declaration id, not a message substring).
- The sweep fixtures for the same inputs are added by T-CHK-13 (it depends on this task).

## Instructions
1. Reproduce both inputs; record the stack.
2. Fix the trust scan (or the query); keep every other `adapter.typeAt` read `certain`-wrapped (the source scan in `lower-panic.test.ts` stays green; extend its BARE/UNREACHED lists only with a stated reason).
3. Add the tests; run mutations: remove the containment (both inputs must fail by name); make a skipped node count as "no any" (the refusal assertion must fail).

## Tests replaced (deleted / moved)
- **New at the interface:** `empty-tuple.test.ts`.
- **Deleted (waste):** none.
- **Kept unchanged (regression guards):** `lower-panic.test.ts` source scan, the trust-scan tests.

## Acceptance criteria
- [x] Both inputs: `extractProgram` does not throw, the sibling is extracted, the `[]` declaration is refused by kind — `pnpm vitest run packages/front/test/empty-tuple.test.ts`.
- [x] Mutation results recorded (containment removed; skipped node treated as clean).
- [x] Goldens, corpus and census `cmp` byte-identical.
- [x] `node scripts/check-plan.mjs` exits 0.

## Out of scope
- The panic-sweep fixtures for the empty tuple: T-CHK-13.
- Admitting `[]` as a type if T-CHK-06 does not: T-CHK-06.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-05T13:40Z · impl-T-CHK-20 · claimed → review
- Did: `packages/front/src/trust.ts`: `scanAnyTypedValues` now contains the panicked `typeAt` query (the `certain` throw is caught at the walk), records the node's span in `unknowns` (children still walked) and returns `{ anyValues, unknowns }`; `anyAssumptions(scan)` assigns the assumption ids (so ids and order stay byte-identical). `packages/front/src/extract.ts` (added to `touches`: the refusal needs the annotate step, trust.ts alone cannot refuse a declaration): the `any` walk of every module runs once at the start of `annotate` (`scanModules`), `refuseUnanswered` refuses every extracted function, constant or outcome whose span holds an unknown with `TSL-E241` through `refuseAfterLowering` (so dependents close as for any late refusal), and `annotateTrust` reads the stored scans. New `packages/front/test/empty-tuple.test.ts` and fixtures `empty-tuple/{return,body,scan-only}`.
- Reproduction: `emptyLit(): [] { return [] }` and `const e: [] = []` threw from `certain` at `tsapi.ts:283` via `trust.ts:72` (walk through `forEachChild`), `extractProgram` lost the program. Finding: the LOWERING already contains the same panic and refuses `emptyLit`/`bodyLit` with `TSL-E241` ("the lowering of emptyLit failed: the checker panicked..."); the scan was the only leak. So for those two inputs the lowering's refusal and the scan's refusal coincide (one diagnostic: refuseAfterLowering skips none, the outcome already refused, merged codes stay `[TSL-E241]`; test asserts exactly one E241 diagnostic per file). The scan-only refusal is pinned separately (below).
- Acceptance: `pnpm vitest run packages/front/test/empty-tuple.test.ts` exit 0 (3 tests); `pnpm vitest run packages/front` exit 0 (62 files, 4204 tests, before the scan-only test was added); `pnpm vitest run tests/vitest-projects.test.ts packages/front/test/empty-tuple.test.ts packages/front/test/lower-panic.test.ts packages/front/test/effects-trust.test.ts` exit 0 (191 tests); `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `gen-tsir-goldens --check` exit 0 (48 byte-identical); `gen-corpus-lean --check` exit 0 (129); `gen-loop-examples --check` exit 0; `gen-lean-grids --check` exit 0; `gen-lean-tokens --check` exit 0; `node scripts/tsl-census.mjs` exit 0, `.reports/tsl/census/qadi.json` rewritten byte-identical to the tracked file (git diff empty); `node scripts/check-plan.mjs` exit 0.
- Tree: see commit; base 9c1b4beb.
- Baseline-only: no
- Probes: M1 containment removed (try/catch dropped): all 3 tests fail by name; M2 unknown counted as clean (`unknowns.push` removed): `scan-only` fails, the two lowering-covered tests pass (killed overall, but see Deviations 1); M3 `refuseUnanswered` call removed: `scan-only` fails. Survivors: none.
- Regenerated artifacts: unchanged (goldens, corpus, loop examples, grids, tokens, census qadi.json all byte-identical).
- Flakes: none
- Evidence: commit on branch tsl/T-CHK-20-empty-tuple-never-loses-program
- Deviations: 1. The task's mutation "skipped node counts as no any" cannot be killed by the two `[]` inputs alone, because the lowering refuses them anyway; a third test (`scan-only`, fixture `scan-only/`) faults only the reads made from `trust.ts` with `probeNativeReads` (test-only seam, allowed) so the scan's own refusal is asserted. 2. `packages/front/src/extract.ts` added to `touches` (the refusal lives in the annotate step). 3. `scanAnyTypedValues` return type changed to `AnyScan` (it and `anyAssumptions` are re-exported from `extract.ts`; no other users). 4. Census `cmp` was against the tracked `qadi.json` (git diff empty), not a second clean-main worktree run; the run rewrote only `../qadi/node_modules/.cache/tsl-census` (known T-TRK-16) and this worktree's `.reports/tsl/census/qadi.json` (unchanged content).
- Open: none (T-CHK-13 adds the sweep fixtures for the same inputs; the new refusal path is reached by `lower-panic`'s trust.ts reads, which stay `certain`-wrapped).
- Next: T-CHK-13 may add sweep fixtures; a sweep fault of the scan's `typeAt` now refuses declarations with TSL-E241 instead of throwing.

### 2026-10-05T15:50Z · reviewer-T-CHK-20 · review → done (approved)
- Reviewed bc5d0c0a (main 1465b596 is the merge base, no rebase needed). Re-ran unpiped: empty-tuple.test.ts exit 0 (3); `pnpm vitest run packages/front tests/vitest-projects.test.ts` exit 0 (63 files, 4212 tests); typecheck:packages 0; check-front-hygiene 0; check-plan 0; gen-tsir-goldens/gen-corpus-lean/gen-loop-examples/gen-lean-grids/gen-lean-tokens `--check` all 0; census run on a FRESH clean main worktree and on the branch, `cmp` of qadi.json exit 0 (both runs wrote only ../qadi/node_modules/.cache/tsl-census, known T-TRK-16).
- Probes (throwaway, removed): `[]` as return type, parameter, `[] as const`, nested `[[],[]]`, module-level `const hidden = [] as []`, arrow returning `[]`, in an imported module b.ts: every holder refused TSL-E241 (or its own earlier code), dependents closed (TSL-E217 on callers across modules), unrelated siblings (`ok`, `k`, `fine`) extracted, no throw. Type-only positions (`type E = []`, interface/union with `[]` members) never panic. Fuzz: faulting each of ~60 spread-out trust.ts-origin native reads through probeNativeReads: 0 throws out of extractProgram. Faulting the VariableStatement of `const a = 1, b = 2` refuses both declarators, not f/c.
- Mutations (independent, on empty-tuple + effects-trust tests): never-refuse killed, wrong `holds` killed, unknown dropped killed, scan emptied killed; SURVIVORS: (M4) not walking children of an unknown node (nothing asserts an `any` below an unanswered node is still recorded); (M6) dropping the extracted-outcome holders loop in `refuseUnanswered` (no reachable input: shapes/types never panic, and a class/shape holding a panicking value is already refused by the lowering).
- Deviations judged: (2) extract.ts in touches is necessary (annotate step lives there); (3) AnyScan/anyAssumptions refactor keeps ids and order (goldens, corpus, census byte-identical, front suite green); plan edge T-OUT-05 after T-CHK-20 is correct (both touch extract.ts, D-01 V8); (4) census cmp now done against fresh main.
- Gaps to file: (a) test that an `any` below a panicked node is still recorded (kills M4), (b) a fixture reaching the extracted-outcome holder branch of refuseUnanswered or deletion of that branch (M6), (c) T-TRK-16 still open (census cache write under ../qadi).
