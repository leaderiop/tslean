---
id: T-P2-121
title: "Front's mutants stop being static: move the extractions front test files make while collected into their tests (T-P2-102 row 1)"
phase: P2
lane: front
status: review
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
  - "packages/front/test/error-constructors.test.ts"
  - "packages/front/test/string-relational-comparison.test.ts"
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
- [x] the enumerator's static count at the head and the summed covering-test time, against the census (25,114 static; 9,223 machine-h), in the handoff
- [x] identical mutant statuses before and after over one area at one commit (cite both reports and the comparison)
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


### 2026-12-13T05:50Z · wf59-impl-T-P2-121 (continuing as wf57-impl-T-P2-121; owner and claimed_at kept) · blocked → in-progress → blocked
- Unblocked by T-P2-141 `done` (`6f0cd758`). Rebased onto it, `pnpm install --offline --frozen-lockfile` **in this worktree** (patched `@stryker-mutator/core` 10.1.1 linked; the primary checkout untouched), then onto `c235e612` (the filing below). Branch commits after the earlier two code commits (`bdff4586`, `159db7a8` after the rebases): `8dd07cfc`, `948e5248`, `1c07fab6`, `ad82279d`, `fd1f9838`, and this one. Measured at pre-rebase twins with the same `packages/` tree: `987cd794` = `948e5248`, `ae7fea39` = `1c07fab6`.
- Did (instruction 1, §6.3 `touches` amendments, each file converted as before: a collection-time or hook extraction becomes a `memoInTests`/`extractCached` read from the test or a `beforeEach`; no assertion changed):
  - Collection probe at the rebased head (Method step 5; `.tmp/probe2`, 115 profiles, 105 files attributed): 4 files added to `main` since the claim extract at collection: `explicit-stack-walk` 3,190 ms (an `async describe` over the corpus, now `extractCached("tsconfig.json", fixtures)` from a `beforeEach`), `literal-tag-unions` 249, `variant-shape-collision` 196, `template-literal-string-keys` 152 (module-level IIFEs, now `memoInTests`). Commit `8dd07cfc`.
  - The probe's per-file attribution is incomplete (95 to 105 of 128 files attributed per run; the re-run `.tmp/probe3` then showed `synthesized-names` 415 ms, unattributed before), so I backed it with a **source scan** of the four shapes (`async describe`, module-level async IIFE, an awaited extraction outside any async function, an extracting `beforeAll`). It found 3 more the probe never attributed in 3 runs: `primitive-unions` and `synthesized-names` (IIFEs), `overloaded-declaration` (`async describe`). Commit `948e5248`. Probe after them (`.tmp/probe4`, 118 profiles, 103 attributed): **no file at or above 10 ms** (largest 3 ms).
  - The enumeration at `948e5248` (below) still had 12,614 static mutants: `destructuring-declarations` and `flag-dependent-types` extract in a file-level `beforeAll`, which runs outside any test (the task's first Pitfall). Both now read one `memoInTests` value (the two extractions, in their old order) from a `beforeEach` with the same 120 s timeout. Commit `1c07fab6`.
  - **Regression guard** (`memo-in-tests.test.ts`, commits `ad82279d`, `fd1f9838`): "no front test file extracts while collected or in a beforeAll": a self-test of the scan (each shape found; a test body, an async helper with a multi-line signature, `async` earlier on the line, a lazy `??=` memo and a template-literal script not flagged) and the scan of every `packages/front/test/*.test.ts`. It exists because 9 such files landed on `main` after T-P2-102's census. Reads files only (no spawn: not a SPAWNING_TESTS file).
- Acceptance:
  - **static count and summed covering-test time** (scratch driver below; its `enumeration.json` is the CLI's `--json --timing` output, built with the exported `enumerationOptions`/`capturePlan`/`buildPlan`/`render`): at `ae7fea39` **30,991 mutants, 574 static (574 hybrid, 0 only-static)**, summed covering-test time **3,877 to 5,032 machine-h** over three runs at that commit (load-dependent clock: 5,031.9 / 3,877.2 / 4,107.0), against the census's 25,114 static and 9,223 machine-h (c641b568, 29,257 mutants) and T-P2-141's `main` measurement of 26,328 static and 10,088 machine-h (30,532 mutants). Intermediate: at `987cd794` (before the two `beforeAll` files) 12,614 static (12,580 hybrid, 34 only-static), 5,194.6 machine-h. Dry run 7,823 tests in 18 to 21 min, exit 0 each time. The 574 left are in 28 files (largest: `lower/module-init.ts` 81, `registry/effect.ts` 62, `lower/expr.ts` 47, `adapters/effect.ts` 45, `types.ts` 38). [x]
  - **identical statuses over one area at one commit** (T-P2-103's method): area `packages/front/src/diagnostics.ts` (a complete file, 10 mutants, reached by every extraction's refusals), same `src` both sides (`main` `6f0cd758` in a detached scratch worktree, now removed, against this branch at `ad82279d`; `git diff main HEAD -- packages/front/src` empty), each `TSL_STRYKER_PACKAGE=front TSL_STRYKER_MUTATE=packages/front/src/diagnostics.ts TSL_STRYKER_BREAK=0 npx stryker run <wrapper>` with the wrapper spreading the committed `stryker.config.mjs` plus `timeoutMS: 300000, timeoutFactor: 5, dryRunTimeoutMinutes: 120` (same budget both sides), compared by `mutantKey` (status with Timeout split by reason, static flag, covering tests by name). Before: 8 Killed, 2 Survived, **8 of 10 static** (each ran every test), wall 38 min 13 s, CPU 6,356 s (load 13 to 26). After: **8 Killed, 2 Survived, 0 static** (the 8 covered by 1,167 tests each), wall 29 min 38 s, CPU 4,807 s (−24 %; load 8 to 26). **10 of 10 statuses identical by key.** Reports: `.tmp/area-before/report.json`, `.tmp/area/report.json` (this worktree, scratch). [x]
  - `npx vitest run packages/front` at `ad82279d` (`.tmp/head-front2.json`): exit 0, **7,985 passed of 7,985**, 132 files. `main` `6f0cd758` (`.tmp/main-front.json`): 8,117 passed, 131 files. The difference is exactly `lower-panic.test.ts` 311 → 167 (its per-(target, query) tests became per-target tests, as recorded in the earlier entry: no group is left unfaulted) and the new `memo-in-tests.test.ts` (+12); the other 130 files have `main`'s count. Same deviation as before; left unticked for the reviewer.
  - `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` → 0 lines. [x]
  - `pnpm check` exits 0: deferred to §9 step 5.
- **Order check (orchestrator's request): NOT identical. Blocked.** Two enumerations at `ae7fea39` with the scratch detail driver (also recording per mutant the test filter as sorted test ids, the hit limit and the covering tests): A with the results cache the previous runs left, B with that cache's front durations mirrored (`.tmp/enum2/B/results-before.json`), so vitest's sequencer ran all 128 cached front files in exactly the reverse order (8,128 of 8,128 file pairs inverted; e.g. `corpus-accounting` 74th → 53rd, `receiver-mutation` 16th → 111th). Result over 30,991 keys: **plan kind 0 differences, static flag 0, test filter 32** (hit limit and covering tests the same 32): 31 in `packages/front/src/origin.ts` lines 85 to 111 (`readPackage`; filters of 847 against 875 tests) and 1 at `packages/front/src/registry/index.ts:59` (the `catalogueOwners().map(({ owner }) => owner)` callback). A third run (A1, 291 of 8,128 pairs inverted against A) also agreed on every plan kind and static flag and differed in the covering-test count of the same kind of 32. Cause: two module-level memos in `src` that outlive an extraction, `origin.ts`'s `packageDirectories` (a `Map` by directory) and `registry/index.ts`'s `cataloguedOwners ??=`: only the first test in file order runs them. Every other module-level cache in `packages/front/src` is a `WeakMap` keyed by a per-extraction object. It is a `src` change, out of this task's scope, so I did not ship order-dependent plans: **filed T-P2-144** (`c235e612`, `plan(tasks)`, under the lock; this task's `depends_on` gains it on `main` and here). It also asks to check a status risk with the same cause: with `isolate: false` and runtime activation, a memo that survives into a mutant run could keep a mutant inside it from executing.
  - Unblocking condition: **T-P2-144 `done`**. Then: rebase, `pnpm install --offline --frozen-lockfile` in this worktree, re-run the two mirrored-cache enumerations (they also re-measure the static count), require identical plan kind, static flag and test filter for every mutant, re-run the pre-review gate, set `review`. This task's test changes need nothing more for the area gate unless T-P2-144 changes `diagnostics.ts`'s coverage.
- Cheap gates and pre-review gate (at `ad82279d`, re-run where noted at `fd1f9838`): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → 684 tasks valid (stale-tracker warning only, a branch); check-step 65 (`node --input-type=module -e '…' ./scripts/check-steps/65-mutation.mjs`) → "consistent for tsir, front, translate", exit 0; `npx vitest run tests/vitest-projects.test.ts` → 7 passed; `npx vitest run packages/front` → above; `npx vitest run packages/front/test/memo-in-tests.test.ts` at `fd1f9838` → 12 passed. Tests only: no generator output and no check-step 71 to 77 input changes. `git diff --name-only main...HEAD`: 42 paths, all in `touches`, plus this task file; tracker diff empty.
- Implementer mutations: (a) **conversions → guard**: every one of the 40 converted test files restored to `main`'s version at once → "every front test file extracts inside its tests" fails and names all 40 (52 offences: async describes, IIFEs, `lower-panic`'s top-level loop, the two `beforeAll`s); each of `explicit-stack-walk`, `primitive-unions`, `destructuring-declarations` alone → named. (b) **the scan's own branches → its self-test** ("the scan finds each shape…"): G1 async-describe detector removed, G2 IIFE detector removed, G3 top-level-await scan removed, G4 `beforeAll` scan removed, G5 `beforeAll` front-work filter always true, G6 template-literal exemption removed, G7 same-line `async` exemption removed, G8 enclosing-`async` exemption removed, G9 top-level-statement test removed: each killed; G10 comment-line skip removed **survived** first, then killed by the added case (a comment saying "async" between a top-level loop and its await, `fd1f9838`). `memoInTests` itself is unchanged since the earlier entry's M1 to M9.
- Scratch tooling (not committed; in the orchestrator's private scratch directory for this run): `enum-detail-driver.mjs` (the enumerator's worker plus a detail reporter; detail streamed as JSON lines because one `JSON.stringify` of 30,991 filters exceeds V8's string limit, 842 MB per run), `compare-detail.mjs` (streamed, split on `\n` only, T-P2-141's U+2028 finding), `reverse-cache.mjs`, `cache-order.mjs`, `compare-area.mjs`, `area-wrapper.config.mjs`. Two false starts, no effect on results: the first driver deadlocked (its own plugin import waited on its top-level await; killed after 20 min at 0 CPU-s), and one run's detail dump overflowed (its plan output was valid and is the A1 run).
- Stryker cap: each Stryker stage started only with load ≤ 24 and fewer than 3 runs on the machine (runner worker counted); one at a time from this agent.
- Evidence (scratch, gitignored, this worktree): `.tmp/probe2`..`.tmp/probe4`, `.tmp/enum2/{A0,A1,A,B}` (each `enumeration.json`, `results-before.json`, logs; `A`, `B` with `detail.jsonl`), `.tmp/area`, `.tmp/area-before`, `.tmp/head-front2.json`, `.tmp/main-front.json`.

### 2026-12-13T11:30Z · wf60-impl-T-P2-121 (continuing as wf57-impl-T-P2-121; owner and claimed_at kept) · blocked → in-progress → review
- Unblocked by T-P2-144 `done` (`31e15ab4`, train wf60-train-1). Rebased onto `main` `31e15ab4` cleanly (the 11 earlier branch commits are now `ed46209b`..`2e2cbfa1`), `pnpm install --offline --frozen-lockfile` **in this worktree only** (already up to date).
- Did: the regression guard ("no front test file extracts while collected or in a beforeAll", `memo-in-tests.test.ts`) failed on the rebased tree, naming 2 files `main` gained since: `error-constructors.test.ts` (T-P6-17, an `async describe` over `extractCached`) and `string-relational-comparison.test.ts` (T-P6-20, a module-level async IIFE). Converted as the others (`extractCached` from a `beforeEach`; `memoInTests` with `await extracted()` in each test); no assertion changed. §6.3 `touches` amendment: both files added (neither is in the `touches` of any claimed, in-progress, review or blocked task; T-P6-31's are other front files). Commit `f0cd9ec8`.
- **Order check (the unblocking condition): identical.** Two enumerations at `f0cd9ec8` (scratch driver: the committed `enumerationOptions` of `scripts/mutation-enumerate.mjs` with a reporter that records per mutant the plan kind, static flag, `runOptions.testFilter` (sha256 of the sorted ids, first 16 hex, and its size), `hitLimit`, `coveredBy` (hash and size) and early status, then hands the event to the module's own `capturePlan`; `enumeration.json` is `render(buildPlan(…, timing: true), { json: true })`, the CLI's `--json --timing` output). Cache A: the worktree's vitest results cache with distinct durations added for the 4 front files it lacked; cache B: A's front durations mirrored, so the sequencer (longer first, no failed entries) runs the 132 files of the front mutation run in exactly the reverse order (**8,646 of 8,646 file pairs inverted**). A: dry run 7,927 tests in 18 min 2 s, exit 0; B: 7,927 tests in 19 min 58 s, exit 0. Over **31,153** mutants (both, same keys): **plan kind 0 differences, static flag 0, test filter 0**, filter size 0, hit limit 0, covering tests 0, early status 0; the two `detail.jsonl` files are byte-identical (`cmp`). `readPackage`'s mutants (`origin.ts` 85-111) are filtered on 1,285 tests in both orders (847 / 875 before T-P2-144).
- **Static count at the head** (the same runs): **574 static (574 hybrid, 0 only-static) of 31,153**, summed covering-test time **3,807 / 4,388 machine-h** (A / B; load-dependent clock, load 5 to 20), against the census's 25,114 static and 9,223 machine-h. The 574 are in 28 files (largest unchanged: `lower/module-init.ts` 81, `registry/effect.ts` 62, `lower/expr.ts` 47, `adapters/effect.ts` 45, `types.ts` 38). [x] (still)
- **Area gate** (identical statuses, `diagnostics.ts`): not re-run. T-P2-144 changed only `origin.ts` and `registry/index.ts`, and this rebase only 2 more test files; at the head `diagnostics.ts`'s 10 mutants are 0 static, 8 covered by 1,192 tests and 2 by 1 (the earlier entry's run had 8 covered by 1,167: the added tests of `main` since). The earlier comparison (10 of 10 identical) stands. [x] (earlier entry)
- `npx vitest run packages/front` at `f0cd9ec8` (`.tmp/head-front3.json`): exit 0, **8,087 passed of 8,087**, 136 files. `main`'s count, derived per file: the three files whose tests the branch changes run at `main`'s version (`.tmp/main-three.json`: `lower-panic` 311, `error-constructors` 14, `string-relational-comparison` 9, all passed; branch: 167, 14, 9), so `main` = 8,087 − 12 (`memo-in-tests.test.ts`, new) + 144 = **8,219** in 135 files; the only differences are `lower-panic`'s per-(target, query) tests becoming per-target tests (no group left unfaulted, as recorded before) and the new file. Same deviation as before; left unticked for the reviewer.
- `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` → 0 lines. [x]
- `pnpm check` exits 0: deferred to §9 step 5 (no §7 (a)/(b) path in the diff: tests and this task file only).
- Cheap gates and pre-review gate (at `f0cd9ec8`): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → 688 tasks valid, exit 0 (stale-tracker warning only, a branch); check-step 65 (`node --input-type=module -e '…' ./scripts/check-steps/65-mutation.mjs`) → "consistent for tsir, front, translate", exit 0; `npx vitest run tests/vitest-projects.test.ts` → 7 passed (no new test file; the 2 converted files spawn nothing new); `npx vitest run packages/front` → above. Tests only: no generator output and no check-step 71 to 77 input changes. `git diff --name-only main...HEAD`: 45 paths, all in `touches` plus this task file; tracker diff empty.
- Implementer mutations (new in this entry): each converted file restored to `main`'s version alone → "every front test file extracts inside its tests" fails naming it (`error-constructors.test.ts: async describe`, `string-relational-comparison.test.ts: module-level async IIFE`); restored after each.
- Stryker cap: each enumeration started only at 1-minute load ≤ 24 with fewer than 3 runs on the machine (`exec stryker run` plus runner workers: 2 before A, 1 before B); one at a time from this agent. One false start (the worker could not resolve `@stryker-mutator/core` from the scratch directory; failed at import, no Stryker work done).
- Scratch tooling (this agent's private scratch directory, not committed): `t121-detail-plugin.mjs`, `t121-detail-worker.mjs`, `t121-files.mjs`, `t121-cache.mjs`, `t121-run-enum.sh`, `t121-compare.mjs`. Evidence (gitignored, this worktree): `.tmp/enum3/{A,B}/` (`detail.jsonl`, `enumeration.json`, `results-before.json`, `results-after.json`, `head.txt`, `wall.txt`), `.tmp/enum3/compare-AB.json`, `.tmp/enum3/cache{A,B}.json`, `.tmp/head-front3.json`, `.tmp/main-three.json`. The vitest results cache was restored to its pre-run content.
