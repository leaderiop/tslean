---
id: T-P2-121
title: "Front's mutants stop being static: move the extractions front test files make while collected into their tests (T-P2-102 row 1)"
phase: P2
lane: front
status: in-progress
owner: wf57-impl-T-P2-121
claimed_at: 2026-12-12T17:53:51Z
size: L
priority: normal
depends_on: [T-P2-120, T-P2-141, T-P2-144]
human_gate: null
touches:
  - "packages/front/test/callable-object-types.test.ts"
  - "packages/front/test/callee-identity.test.ts"
  - "packages/front/test/collection-constructor-refusals.test.ts"
  - "packages/front/test/collection-constructors.test.ts"
  - "packages/front/test/externals-from-lowered-calls.test.ts"
  - "packages/front/test/field-callee.test.ts"
  - "packages/front/test/identity-wiring.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/null-undef.test.ts"
  - "packages/front/test/numeric-literal-range.test.ts"
  - "packages/front/test/overloaded-function-types.test.ts"
  - "packages/front/test/panic-survivors.test.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/front/test/record-field-accounting.test.ts"
  - "packages/front/test/recursive-types.test.ts"
  - "packages/front/test/rest-function-types.test.ts"
  - "packages/front/test/rest-params.test.ts"
  - "packages/front/test/scope.test.ts"
  - "packages/front/test/spread-merge.test.ts"
  - "packages/front/test/string-literal-receiver.test.ts"
  - "packages/front/test/switch-clause-exits.test.ts"
  - "packages/front/test/switch-default-fallthrough.test.ts"
  - "packages/front/test/switch-labels.test.ts"
  - "packages/front/test/switch-negative-label.test.ts"
  - "packages/front/test/this-parameter-declaration.test.ts"
  - "packages/front/test/this-parameter-generic.test.ts"
  - "packages/front/test/this-parameter.test.ts"
  - "packages/front/test/support/extract-cache.ts"
  - "packages/front/test/block-lambda.test.ts"
  - "packages/front/test/capture-read.test.ts"
  - "packages/front/test/generic-recursive-interfaces.test.ts"
  - "packages/front/test/number-literal-unions.test.ts"
  - "packages/front/test/memo-in-tests.test.ts"
  - "packages/front/test/explicit-stack-walk.test.ts"
  - "packages/front/test/literal-tag-unions.test.ts"
  - "packages/front/test/template-literal-string-keys.test.ts"
  - "packages/front/test/variant-shape-collision.test.ts"
  - "packages/front/test/overloaded-declaration.test.ts"
  - "packages/front/test/primitive-unions.test.ts"
  - "packages/front/test/synthesized-names.test.ts"
  - "packages/front/test/destructuring-declarations.test.ts"
  - "packages/front/test/flag-dependent-types.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P2-121 — Front's mutants stop being static

> **Status:** `todo` · **Size:** L · **Lane:** front · **Priority:** normal
> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) Decision 13 (cost at the root). Filed by wf49-impl-T-P2-64 (PROTOCOL §6 step 5) from T-P2-64's census (2026-12-12). **Gate:** T-P2-102 (Finding 2) and T-P2-99 (instruction 4) judged this change to be outside Decision 13's list of allowed cost changes and sent it to the owner with H-16. It stays gated on H-16 until the owner, or an owner-delegated panel, admits it: either by resolving H-16 this way, or by a superseding decision reading Decision 13's "only the changes the profile justifies" as covering it (the profile, T-P2-102 row 1, does justify it). The plan commit that records that decision sets `human_gate: null`.

## Goal

At one commit, front's mutation plan has far fewer static mutants than the census's 25,114 of 29,257 (85.8 %), and every mutant's status is identical before and after the change (D-15 Decision 13's gate), so a front area or attestation run costs what its covering tests cost instead of the whole suite per mutant.

## Why (measured)

T-P2-64's census (`node scripts/mutation-enumerate.mjs --package front --json --timing`, `main` c641b568, 2026-12-12, committed config with `isolate: false` since T-P2-103, T-P2-102's 45 dry-run failures passed through `TSL_STRYKER_SKIP_FILE`): 29,257 mutants, **25,114 static** (24,881 hybrid, 233 only-static), 4,143 non-static, 0 NoCoverage. The dry run ran 7,762 tests (net 1,321 s). Each static mutant runs every test, so the summed covering-test time is **9,223 machine-h** (survivor bound), and about **7,190 machine-h** projected for one Phase A run with T-P2-99's k = 0.78: one front attestation would take about 75 wall-days at one runner slot of concurrency 4. Every front area task (T-P2-122..135) projects 288 to 1,205 machine-h. T-P2-102 measured the static share at 86 % under `isolate: true` and left it unmeasured under `isolate: false`; the census shows it is the same.

T-P2-102 (row 1, `raw/collection-extractors.json`) traced the cause: 27 front test files extract (call tsgo for 108 to 7,956 ms) while vitest collects them, outside any test, 26 of them in an `async describe` body and `lower-panic.test.ts` in a top-level loop. Stryker's per-test coverage counts code run outside a test as static.

## Read first

- `.reports/tsl/mutation-cost/README.md` (row 1, Findings 2) and `raw/collection-extractors.json`; T-P2-99's `.reports/tsl/mutation-pilot/README.md` (k, the projection).
- D-15 Decision 13: "never sample, drop or weaken tests", "each gated on identical mutant statuses at the same commit".
- `packages/front/test/support/extract-cache.ts` (`extractCached`).

## Instructions

0. Confirm the gate is resolved (`human_gate: null` on `main`) before claiming.
1. Move each collection-time extraction of the 27 files in `touches` (T-P2-102's list) into the tests that read it (or into a per-test helper), keeping every assertion. A single extraction left at collection keeps every mutant it reaches static, so re-run T-P2-102's collection probe (`.reports/tsl/mutation-cost/README.md` "Method" step 5) at the head and treat any other front file it shows as extracting while collected the same way (a §6.3 `touches` amendment).
2. Re-run the enumerator at the head; record the static, hybrid and only-static counts and the summed covering-test time against the census figures above.
3. Gate (Decision 13): over one area of front at one commit, the mutant statuses before and after the change are identical by mutant key (T-P2-103's method). Record the comparison.

## Acceptance criteria

- [x] the gate is resolved on `main` before the claim (cite the plan commit)
- [ ] the enumerator's static count at the head and the summed covering-test time, against the census (25,114 static; 9,223 machine-h), in the handoff
- [ ] identical mutant statuses before and after over one area at one commit (cite both reports and the comparison)
- [ ] `npx vitest run packages/front` green, with the same test count as before
- [x] `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` is empty
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A `beforeAll` hook runs outside a test too: moving the extraction into a hook keeps the mutant static.
- A memo shared across tests (`extractCached`, `cached ??=`) attributes the extraction's coverage to the first test that fills it. Under `isolate: false` a module-level memo can also survive from one mutant run to the next and hand a later mutant a result computed under another mutant. Either way, mutant statuses could change: that is what the identical-status gate catches.
- Never drop, sample or weaken a test to save time (D-15 Decision 13).

## Out of scope

- `src` changes (T-P2-102 row 2, `project.ts`'s library fetch, is a separate change); the score itself (T-P2-64 and its areas).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12 · wf49-impl-T-P2-64 · created
- Filed from T-P2-64's census: the front areas and the front attestation are unaffordable while 85.8 % of front's mutants are static. Gated on H-16, which T-P2-99 escalated this change under; no gate was decided here.

### 2026-12-12T21:10Z · wf57-impl-T-P2-121 · todo → claimed → in-progress → blocked
- Claim: `62f5779f` (`plan(claim)`), with `human_gate: null`: H-16 is **Resolved** in DECISIONS-NEEDED (`1281d1f4`; `9159577f` says the resolution clears this task's gate). The resolution commits did not null the field, so the claim commit did (a deviation in form only: the loader already read the gate as resolved).
- Did (branch `tsl/T-P2-121-front-static-mutants`, `59bd5182`, `c6416de9` after the rebase onto `cb62424a` (the `plan(status)` commit that records `blocked` on `main`); measured at their pre-rebase twins `fd1b432e`, `fbeac90f`, same tree under `packages/`):
  - `support/extract-cache.ts`: `memoInTests(compute)`, a memo called from a test or a `beforeEach` (never at collection, never in a `beforeAll`). (a) In Stryker's dry run it records the mutants the computation reached (the current test's hit counts before and after) and adds them to **every** later reader's test coverage, so a mutant run of a shared extraction still runs every test that reads it (the Pitfall: a memo otherwise attributes the coverage to the first test only); (b) it reuses a value only under the active mutant it was computed under (`__stryker__.activeMutant`), so a module-level memo that outlives a mutant run under `isolate: false` is recomputed; (c) outside Stryker it is the old memo. `extractCached` is a keyed `memoInTests`.
  - The 27 files of T-P2-102's list: every `describe(…, async () => { const … = await extract…(…) })` is now `let …!` plus a `beforeEach` that reads the extraction through `memoInTests`/`extractCached`; extraction-derived `describe`-level constants moved into that `beforeEach`. No assertion changed.
  - §6.3 `touches` amendment (instruction 1): the collection probe at the head (Method step 5, `.tmp/probe`, 113 profiles, 99 files attributed) shows **none** of the 27 extracting at collection, and 4 others added since T-P2-102 that do (`tsgoApiMs` ≥ 10): `block-lambda` 676, `generic-recursive-interfaces` 753, `number-literal-unions` 300 (a module-level IIFE), `capture-read` 255. Converted the same way and added to `touches`, with the new `memo-in-tests.test.ts`. After the change the probe lists no file at or above the threshold (rerun not repeated after the 4: the 4 now run no extraction outside a test by construction, as the others).
  - `lower-panic.test.ts`: its top-level loop traced 24 targets at collection and **generated one test per (target, adapter query)** from the trace. A test cannot be created inside a test, so the trace is a `memoInTests` read in a file-level `beforeEach`, and the sweep is **one test per target** ("`<target>`: every picked panic position of every adapter query", timeout 3,600 s): every group of every target is still faulted and judged, and each failure names its query and position. `swept` is cleared at each recomputation; `afterAll` also clears `materialized`. `it.skipIf(base === undefined)` became the static `!PANIC_TRACED`.
  - `panic-survivors.test.ts`: the two unfaulted extractions of the first two `describe`s are one `memoInTests` (same input, read only); the trust-analysis `describe`'s extraction, derived sets and `bases` (computed by `inProject` at collection) are one memo; its tests pick `lowered`/`SUBSET` at test time.
- Acceptance:
  - the gate resolved before the claim: [x] (above).
  - the enumerator's static count at the head and the summed covering-test time against the census: **not measured, blocked.** `node scripts/mutation-enumerate.mjs --package front --json --timing` at `fd1b432e` (load 14 to 22, Stryker cap checked: 1 run + 1 runner worker before start): the dry run itself completed (7,632 passed, 46 skipped; 1,302 s), then the test-runner child aborted, `FATAL ERROR: Zone Allocation failed - process out of memory`; Stryker retried once (1,379 s), same abort, exit 1. Native stack resolved with `nm` on the node binary: `Builtin_JsonStringify → JsonStringify → FastJsonStringifier<unsigned short>::TrySerializeSimpleObject → OutBuffer<unsigned short>::Extend → Zone::Expand`: Stryker's child proxy `JSON.stringify`s the dry-run result (`child-process-proxy-worker.js` `serialize`), and with per-test coverage of the formerly static mutants it outgrows V8's buffer. A counting probe of `memoInTests` (temporary, uncommitted; one dry run) measured what the change adds per pass: **5.0 million** (test, mutant) coverage entries: `lower-panic` 22,572 mutants × 131 reading tests = 2.96 M, `extractCached`'s shared projects 1.06 M, `panic-survivors` 0.24 M, `callable-object-types` 0.15 M, the rest below 0.11 M each. `main`'s dry run completes (T-P2-120), so `main`'s own coverage JSON is near the same limit.
  - identical mutant statuses over one area: **not run, blocked** (both sides need a front dry run; the "after" side cannot complete one).
  - `npx vitest run packages/front` (whole package, `.tmp/head-front.json`): exit 0, **7,838 passed** of 7,838, 130 files. Baseline at the claim commit (`.tmp/baseline-front.json`): 7,968 passed, 129 files. The difference is exactly `lower-panic.test.ts` 306 → 166 (164 per-(target, query) tests became 24 per-target tests: −140) and the new `memo-in-tests.test.ts` (+10); every other file has its baseline count (the 31 converted files' total, without lower-panic: 412 + 80 + 34 + 11, equal before and after). **Deviation:** the acceptance line asks for the same test count; lower-panic's per-query tests cannot be enumerated without the trace, which may not run at collection. No assertion was dropped (every group is still faulted and judged). Left unticked for the reviewer's judgement.
  - `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` → empty (0 lines). [x]
  - `pnpm check` exits 0: deferred to §9 step 5.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → 680 tasks valid (stale-tracker warning only, a branch); check-step 65 (`65-mutation.mjs`, the skip-list consistency check: every listed front name still exists, none was a renamed lower-panic test) → "consistent for tsir, front, translate", exit 0; `npx vitest run tests/vitest-projects.test.ts` → 7 passed (`memo-in-tests.test.ts` spawns nothing: not a SPAWNING_TESTS file). No generator output or check-step 71-77 input changes (tests only).
- Implementer mutations (`memoInTests`, each run against `memo-in-tests.test.ts`, all killed): M1 mutant-key check removed → "recomputes when the active mutant changes…"; M2 reader attribution removed → "records the mutants … against each later test…"; M3 outside-a-test guard removed → "a reader outside a test adds nothing…"; M4 `>` → `>=` in the coverage diff → "records the mutants…"; M5 `before` snapshot dropped → same; M6 rejection eviction removed → "does not keep a rejected computation…"; M7 eviction guard `memo === entry` → always → "an older computation that fails after a newer one replaced it…"; M8 static branch of `countsNow` removed → "a computation run outside a test is static…"; M9 memo never stored → "computes once…". Not killed by a test, argued: `extractCached` never storing its keyed memo (performance only: the same values, one extraction per call); `swept.clear()` and `materialized.clear()` in lower-panic (reachable only when the trace memo recomputes, i.e. under a Stryker mutant run; their effect is covered by the status gate this task could not run).
- Evidence: scratch only (`.tmp/enum/head.log`, `.tmp/enum/dbg.log`, the probe summary `.tmp/probe/front-collection-cpu-summary.json`), not committed.
- **Blocked.** Unblocking condition: **T-P2-141 `done`** (filed `53319170`: front's dry run returns its per-test coverage within V8's JSON limit, with `main`'s plans unchanged). Then: rebase, run the enumerator at the head (static count and summed covering-test time against 25,114 / 9,223 machine-h), run T-P2-103's area comparison over one front area (a small file the extractions reach, both sides `TSL_STRYKER_MUTATE=<file>` from separate worktrees at the same `src`), and record both. If the attribution's 5 M entries must shrink instead, the largest share is lower-panic's file-level `beforeEach` (131 readers of the whole 24-target trace); reading the trace only in the tests that use it, or per target, is the first place to cut.
- Note: T-P0-79 (`blocked`) lists `packages/front/test/**`; not an active overlap under §3.4, but whichever lands second rebases over the other's test changes.

