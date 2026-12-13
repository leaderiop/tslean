---
id: T-P2-144
title: "Front's cross-extraction src memos stop crediting their coverage to the first test in file order (T-P2-121 blocker)"
phase: P2
lane: front
status: review
owner: wf60-impl-T-P2-144
claimed_at: "2026-12-13T04:28:39Z"
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/origin.ts"
  - "packages/front/src/registry/index.ts"
  - "packages/front/test/src-memo-order.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P2-144 — Front's cross-extraction src memos stop crediting their coverage to the first test in file order

> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) Decision 13 (cost at the root, each change gated on identical mutant statuses at the same commit). Filed by wf59-impl-T-P2-121 (continuing as wf57-impl-T-P2-121, PROTOCOL §6 step 5) from T-P2-121's order check (2026-12-13). T-P2-121 depends on it.

## Goal

On T-P2-121's branch rebased on this task, two whole-package front enumerations whose vitest results caches order the test files differently give the identical plan kind, static flag **and test filter** for every mutant, and no mutant status changes at the same commit.

## Why (measured)

T-P2-121 makes front's mutants non-static (its branch at `ae7fea39`: 30,991 mutants, **574 static** against 25,114 in T-P2-64's census), so most front mutants now run only their covering tests (the test filter). Two enumerations at `ae7fea39` with the scratch detail driver T-P2-141 used (the CLI's output plus each mutant's test filter, hit limit and covering tests), the second with the vitest results cache mirrored so that every one of the 128 cached front files runs in the reverse order (8,128 of 8,128 file pairs inverted): plan kind and static flag identical for all 30,991 mutants; **test filter different for 32**: 31 in `packages/front/src/origin.ts` lines 85 to 111 (`readPackage`) and 1 at `packages/front/src/registry/index.ts:59` (the `catalogueOwners().map(({ owner }) => owner)` callback). Both are module-level memos that outlive an extraction:

- `origin.ts`'s `packageDirectories` (a `Map` keyed by directory): `readPackage` runs once per directory per worker, so only the first test in file order that resolves a library origin under a directory covers it (filter sizes 847 against 875 tests in the two orders);
- `registry/index.ts`'s `cataloguedOwners ??=`: built once per worker, covered by the first test that asks.

Every other module-level cache in `packages/front/src` is a `WeakMap` keyed by a per-extraction object (context, adapter, program, node), so it is rebuilt per extraction and covered by every extracting test. A test filter that depends on file order is a plan that depends on the run, so T-P2-121 is not shipped with it (orchestrator rule, 2026-12-13).

**Status risk to check, same cause (not measured):** front's mutation run has `isolate: false` and runtime mutant activation for non-static mutants. If a worker's `src` modules (and these memos) survive from the dry run and from one mutant run to the next, a mutant inside `readPackage` or inside the `cataloguedOwners` initialiser may never execute in its own run (the memo answers), and survive where it was killed while static.

## Read first

- T-P2-121's handoff (the two enumerations, the comparison, the scratch driver and comparison script it describes).
- `packages/front/src/origin.ts` (`packageDirectories`, `readPackage`, `nearestPackage`), `packages/front/src/registry/index.ts` (`isCataloguedOwner`).
- `packages/front/test/support/extract-cache.ts` (`memoInTests`: what a test-side memo does about the same problem).

## Instructions

1. Make each memo's coverage independent of test order, the smallest change that keeps behaviour: for example scope `packageDirectories` to one extraction (key it by the program, as `programPaths` already is, or pass it through the extraction) so every extraction re-reads its package files; and build the catalogued-owner set eagerly or per extraction. State why the alternative was rejected and the measured cost (an extraction's extra `package.json` reads).
2. Audit `packages/front/src` for any other module-level memo that outlives an extraction (a `Map`, `Set`, `let … ??=` or counter not keyed by a per-extraction object) and treat it the same way or record why it cannot change a plan.
3. Gate: on T-P2-121's branch rebased on this task, two whole-package front enumerations with mirrored vitest results caches give identical plan kind, static flag and test filter for every mutant; and over the changed mutants (an area narrowed to the changed lines of `origin.ts` and `registry/index.ts`), statuses at `main` before and after the change are identical by mutant key (T-P2-103's method).

## Acceptance criteria

- [x] the two memos (and any other the audit finds) no longer credit coverage by file order; the audit result in the handoff
- [x] two front enumerations with opposite file orders: identical plan kind, static flag and test filter for every mutant (cite both and the comparison)
- [x] identical mutant statuses before and after over the changed lines, at one commit (cite both reports and the comparison)
- [x] `npx vitest run packages/front` green, test count only grown by this task's tests
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A memo moved into a `beforeAll` or computed at module load makes its mutants static (deterministic, but a static mutant runs the whole suite).
- `readPackage` reads the file system: a per-extraction scope must not change which package a file resolves to (`origin.ts`'s `nearestPackage` walk, the `visited` list).

## Out of scope

- T-P2-121's test changes; the score itself (T-P2-64 and its areas); the vitest runner's module reuse between mutant runs (record evidence if found, file it separately).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-13 · wf59-impl-T-P2-121 (as wf57-impl-T-P2-121) · created
- Filed from T-P2-121's order check: 32 of 30,991 front test filters follow vitest's file order through two module-level `src` memos. T-P2-121 is blocked on this task.

### 2026-12-13T09:50Z · wf60-impl-T-P2-144 · todo → claimed → in-progress → review
- Claim: `dc32dbfd` (`plan(claim)`, under the lock). Branch `tsl/T-P2-144-front-src-memo-order`: `4c12c773` (the fix and the test), `0154261c` (the scan walks `src` with the typed `fs` API), `de8b0fb3` (the scan accepts the `;` of Stryker's instrumented copies), and this entry.
- Did (instruction 1):
  - `origin.ts`: the module-level `packageDirectories` `Map` is now one map per program (`packageDirectoriesByProgram`, a `WeakMap<Program, …>` like `programPaths`, read through `packageDirectoriesOf(program)` at the end of the file). `readPackage` and `nearestPackage` take that map as a parameter named `packageDirectories`, so their bodies are byte-identical (same mutant keys; only the two signature lines, the `readPackage` call at l.125 and the `nearestPackage` call at l.190 changed). The `nearestPackage` walk and its `visited` list are untouched: a file resolves to the same package as before within an extraction.
  - `registry/index.ts`: `isCataloguedOwner` reads the catalogue at each call (`ref.family !== undefined || catalogueOwners().some(({ owner }) => owner === ref.owner)`), no module-level `cataloguedOwners ??=`.
  - Alternatives rejected: an eager module-load set (or one built in the `LibraryRegistry` constructor: the default `libraryRegistry` is built at module load) makes those mutants static, the task's first Pitfall; a lazy set on the registry instance is still a module-level memo (one shared `libraryRegistry` per worker), so the same order dependence. For `origin.ts`, passing the map through the extraction would touch `extract.ts`/lowering signatures outside `touches`; the program is already the per-extraction key `programPaths` uses.
  - Measured cost (temporary instrumentation in a scratch test, removed; `extractProgram` twice in one process, old code vs new): the `fixtures` corpus: `package.json` reads 5 then **0** (old) against 5 then **5** (new), 409 `isCataloguedOwner` calls per extraction; `effect-adapter` fixture: 4 then 0 (old) against 6 then 6 (new). A catalogue-owner check costs about 6 µs (40 owners; 10,000 calls timed), so 409 calls ≈ 2.5 ms per corpus extraction (≈1.8 to 2.1 s wall). Extraction wall times old/new within noise (2,119/1,850 ms against 2,064/1,763 ms).
- Audit (instruction 2): every module-level binding in `packages/front/src` that is a top-level `let` or an empty, non-read-only `Map`/`Set`/array. Besides the two memos: `trust.ts assumptionCounter` (reset per extraction by `resetTrustAssumptionIds`, no branch reads its history), `specs.ts liveSpecDirs`/`signalHolds`/`signalCleanupInstalled` (filled and released within one spec pass), `tsapi.ts nativeReadProbe` (a test seam), `tsapi.ts panics`/`infinitePanics`/`lastPanicQuery` (read only as differences around one query in `certain`). None can change a plan: no branch takes a different path because an earlier test ran. Every other module-level cache is a `WeakMap` keyed by a program, checker adapter, lowering context or node; the `libraryRegistry` promise is built at module load (static, order-independent). The new test pins this audit: "no other module-level memo in packages/front/src outlives an extraction" fails on any new such binding outside the allowlist (each entry carries its reason) and on a stale allowlist entry. It scans the source text; under Stryker it reads the instrumented copies (Babel reprints with `;`, hence `de8b0fb3`; checked by instrumenting `src` with Stryker's own instrumenter: the scan finds exactly the 8 allowed entries).
- Acceptance:
  - the two memos and the audit: [x] (above; the order gate below shows no file-order dependence left).
  - **two enumerations with opposite file orders: identical.** Scratch worktree `../tsl-T-P2-144-enum` (detached): this branch with T-P2-121's 11 branch commits cherry-picked on top (`67bf0420`..`4c0085df`; T-P2-121's branch untouched), `47bd3b42`; `pnpm install --offline --frozen-lockfile` there. Driver: my scratch reporter plugin plus a worker using the committed `enumerationOptions` (the CLI's run, with a reporter that also records per mutant the test filter and covering tests as sorted-id hashes, their sizes, and the hit limit; then empties the plan). Cache A: T-P2-121's A cache plus the three front files added since (distinct durations); cache B: A's front durations mirrored, so the sequencer (vitest `BaseSequencer`: longer first) runs the 130 front unit files in exactly the reverse order (**8,385 of 8,385 file pairs inverted**, no ties). A: dry run 7,842 tests in 16 min 46 s, exit 0; B: 7,842 tests in 18 min 4 s, exit 0. Result over **31,011** mutants (both): **plan kind 0 differences, static flag 0, test filter 0**, filter size 0, hit limit 0, covered tests 0; 574 static in both (T-P2-121's count, unchanged). `readPackage`'s mutants are now covered by 1,262 tests in both orders (847 / 875 before). Evidence (scratch, gitignored): `../tsl-T-P2-144-enum/.tmp/enum/{A,B}/` (`detail.jsonl`, `results-before.json`, `results-after.json`, `head.txt`), `A.log`, `B.log`, `compare-AB.json`. Two false starts of A, recorded in `.tmp/enum/failed1`, `failed2`: (1) the scan test failed in the dry run (the instrumented copies end statements with `;`: fixed in `de8b0fb3`); (2) `scale-sweep` "20,000 interfaces in one module are extracted within 20 s" took 35.7 s when the 1-minute load spiked to 49.65 (other agents); alone at load 15.76 it passed (§11.10); re-run waited for load ≤ 24. [x]
  - **identical mutant statuses before and after over the changed lines.** Both sides without T-P2-121, same Stryker budget (committed `stryker.config.mjs` plus `timeoutMS: 300000, timeoutFactor: 5, dryRunTimeoutMinutes: 120, incremental: false`, `TSL_STRYKER_BREAK=0`, concurrency 4). Before: `dc32dbfd` (this branch's base) in scratch worktree `../tsl-T-P2-144-before`, `TSL_STRYKER_MUTATE=origin.ts:24-24,85-111,113-113,125-125,190-190, registry/index.ts:57-61`: 34 mutants (29 static), 17 Killed, 12 Survived, 5 NoCoverage, 90 min 35 s. After: this branch at `de8b0fb3`, same ranges plus the new helper `origin.ts:201-214`: 43 mutants (38 static), 24 Killed, 14 Survived, 5 NoCoverage, 101 min. Compared by mutant key, then for moved positions by (file, mutator, replacement, original text, occurrence): **28 mutants on both sides (27 same key, 1 moved), 28 of 28 statuses identical** (all of `readPackage`'s, which answers the status risk: at `main` these are static, so they run with a full reload; after the change a mutant there executes in every extraction, never answered by a memo from an earlier run). Only before: the 6 mutants of the removed `cataloguedOwners ??=` lines (6 Killed). Only after: 9 mutants of the new `isCataloguedOwner` line (9 Killed) and 6 of `packageDirectoriesOf` (4 Killed, 2 Survived: `directories === undefined` → `true` and the `packageDirectoriesByProgram.set(…)` call removed; both make a fresh map per call, which re-reads `package.json` per `resolveOrigin` and returns the same metadata: equivalent on every reachable input, performance only; the same as implementer mutation M2 below). The 5 NoCoverage (l.87 `&& null`, the `name`-not-a-string and `catch` branches of `readPackage`) are the same 5 before and after. Reports: `../tsl-T-P2-144-before/.tmp/area/report.json`, `.tmp/area/report.json` (this worktree), comparison `.tmp/area/compare.json`. Deviation: the area is the changed lines plus `readPackage`'s body (the status risk); the enclosing block mutants of `nearestPackage` (l.113-137) and `resolveOrigin` (l.181-200) are not in it (each ~8 min per static mutant at `main`; their bodies did not change). [x]
  - `npx vitest run packages/front` at `de8b0fb3` (`.tmp/front2.json`): exit 0, **8,134 passed of 8,134**, 133 files; the diff changes no other test file, so the count grew only by this task's 2 tests (the new file). [x]
  - `pnpm check` exits 0: deferred to §9 step 5.
- Cheap gates and pre-review gate: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → 685 tasks valid (stale-tracker warning only, a branch); check-steps one at a time (`node --input-type=module -e '…' ./scripts/check-steps/<NN>.mjs`): `71-census-freshness` exit 0 (fresh), `71-tsir-determinism` exit 0 (2 files byte-identical across two processes), `72-tsir-goldens` exit 0 (52 goldens byte-identical), `73-assumptions` exit 0 (370 assumptions, 0 undeclared). No generator output changes. `src-memo-order.test.ts` spawns nothing itself and reaches no child-process API through relative imports (like `origin.test.ts`, it extracts through `withProject`): not a SPAWNING_TESTS file. `git diff --name-only main...HEAD`: the 3 `touches` paths plus this task file; tracker diff empty.
- Implementer mutations (each against `src-memo-order.test.ts` and, for the registry, `origin.test.ts` + `lower-expr.test.ts`): M1 `packageDirectoriesOf` returns one module-level map → "each extraction reads the package.json … again" fails (stale `probe-lib`) and the scan names it; M3 the `cataloguedOwners ??=` memo restored → the scan fails naming `registry/index.ts cataloguedOwners` (re-checked after `0154261c`); M4 `.some` → `.every` → "derives the ES entries from the catalogue …" and "lists the adapter entries …" fail; M6 `isCataloguedOwner` → `true` → "derives the ES entries …" fails; M7 a stray `const strayMemo = new Map<string, number>()` in `origin.ts` → the scan names it. Not killed, argued equivalent: M2 the per-program map never stored (performance only, as above). Not this task's guard: dropping the pre-existing `ref.family !== undefined ||` survives those two files (it was there before; the area run shows the new line's `LogicalOperator`/`ConditionalExpression` mutants all Killed).
- Evidence: scratch only (the paths above). Scratch tooling in this agent's private scratch directory (not committed): `t144-detail-plugin.mjs`, `t144-detail-worker.mjs`, `t144-run-enum.sh`, `t144-cache.mjs`, `t144-compare-detail.mjs`, `t144-area.config.mjs`, `t144-run-area.sh`, `t144-compare-area.mjs`, `t144-instrument.mjs`. The two scratch worktrees `../tsl-T-P2-144-enum` and `../tsl-T-P2-144-before` (detached, nothing to merge) are left for the reviewer and can be removed with `git worktree remove`.
- Stryker cap: each run started at load ≤ 24 with 1 `exec stryker run` plus 1 runner worker on the machine (2 < 3); one at a time from this agent.
- Next: T-P2-121 rebases onto this task once merged and re-runs its mirrored enumerations (this entry's A/B already shows its branch on top of this one with no difference).
