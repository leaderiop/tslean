---
id: T-P6-54
title: "Local time behind a parametric `Zone` (realm.8): `TsLean.JsDate.Zone` with law fields, LocalTime and UTC per ECMA-262 §21.4.1.25-26, local get*/set*, `getTimezoneOffset` as an exact JsNum; multi-zone Node grids and a per-zone DRT"
phase: P6
lane: lean
status: done
owner: wf118-impl-T-P6-54
claimed_at: 2026-12-19T04:06:51Z
size: L
priority: normal
depends_on: [T-P6-52, T-P6-53]
human_gate: null
touches:
  - "lean/TsLean/Lib/Date.lean"
  - "lean/TsLean/Lib/DateZone.lean"
  - "lean/TsLean.lean"
  - "lean/TsLean/Tests/DateZone.lean"
  - "lean/TsLean/Tests/GridDateZones.lean"
  - "lean/TsLean/Tests/GridDate.lean"
  - "lean/TsLean/Tests.lean"
  - "packages/tsir/src/builtins/es/date-regexp.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/**"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/test/rest-migration.test.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/ownership/realm.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/builders.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/translation.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/test/drt-local-time.test.ts"
  - "packages/drt/test/date-zones.test.ts"
  - "packages/drt/test/fixtures/date-zones/**"
  - "packages/front/test/date-local-time.test.ts"
  - "packages/front/test/fixtures/date-local-time/**"
  - "packages/front/test/date-objects.test.ts"
  - "packages/front/test/fixtures/date-objects/**"
  - "packages/front/test/date-intl-model.test.ts"
  - "packages/front/test/fixtures/date-intl-model/**"
  - "packages/front/test/date-setters-local.test.ts"
  - "packages/front/test/call-result-provenance.test.ts"
  - "packages/front/test/fixtures/date-setters-local/input.ts"
  - "packages/front/test/fixtures/date-setters-local/tempo-shape.ts"
  - "packages/front/test/fixtures/call-result-provenance/tempo-shape.ts"
  - "packages/front/test/ownership-realm.test.ts"
  - "packages/front/test/ownership-integration.test.ts"
  - "packages/front/test/mutation-ownership-params-realm.test.ts"
  - "packages/translate/test/date-local-time.test.ts"
  - "packages/translate/test/fixtures/date-local-time/**"
  - "packages/translate/test/date-setters-local.test.ts"
  - "packages/translate/test/date-objects.test.ts"
  - "packages/translate/test/local-builder-rebinding.test.ts"
  - "features/step-definitions/ExtractSteps.ts"
  - "features/ts_lean_extract.feature"
  - "scripts/grids/date.mjs"
  - "scripts/grids/date-zones.mjs"
  - "spec/components/006-jsnum-semantics.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/013-tsl-report.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/behaviors/004-tier1-ownership.md"
  - "spec/invariants.md"
  - "spec/README.md"
  - "fixtures/README.md"
  - "packages/cli/test/verify.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/census/generality/**"
hub_exclusive: []
kpis: [TSL-C3, TSL-S3]
adrs: [ADR-EL-008, ADR-EL-014]
evidence: []
ccr: CCR-EL-314
---

# T-P6-54 — Local time behind a parametric Zone (realm.8)

> **Status:** `todo` · **Size:** L · **Lane:** lean (+ translate, drt) · **Priority:** normal
> **Depends on:** [T-P6-52](T-P6-52-date-objects-realm-7.md) (the `Date` cell, realm.7), [T-P6-53](T-P6-53-date-setters-on-a-local-receiver.md) (setters on a local)
> **Filed by:** D-17 (H-17 resolved, option (a) amended, owner-delegated agent panel wf_33cfb128-c40, 2026-12-15).
> **Unblocks:** [T-P6-55](T-P6-55-date-time-string-format-parse.md), [T-P6-59](T-P6-59-realm-reliance-census-column.md), [T-P6-03b](T-P6-03b-generality-proofs-b.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

The local-time members tempo's core uses (`getDate`, `getMonth`, `getFullYear`, `getDay`, `getHours`, …, `setDate`, `setMonth`, `setFullYear`, `setHours`, `getTimezoneOffset`) translate to Lean functions over a lawful, universally quantified `Zone`; spec 007 §10 gains realm.8 under CCR-EL-314; the DRT runs Date programs once per zone of a pinned TZ matrix.

## Why

H-17 / [D-17](../../../../.tasks/decisions/D-17-date-realm-assumptions.md): every tempo core function reads calendar fields in local time (ECMA-262 §21.4.1.25 `LocalTime`). The model must be parametric so every theorem holds for every zone, and only the DRT instantiates one.

## Spec text (verbatim; lands under CCR-EL-314)

Add to the verbatim block of spec 007 §10, as the eighth assumption:

> every local-time operation of a run reads one host time-zone offset function, which does not change during the run (e.g. `process.env.TZ` is not reassigned), and LocalTime and UTC are computed from it as ECMA-262 §21.4.1.25-26 specify

In the same CCR: "seven" becomes "eight" and `a:realm.1`…`a:realm.7` becomes `a:realm.1`…`a:realm.8`. The H-17 row's clause "its offset function is the one the oracle reports" is **not** part of the assumption: it is a DRT rule for building the test model, never a proof premise; state it in the DRT spec text. Extend §10's exclusions paragraph with `process.env.TZ` reassigned mid-run (unverified code in the same process; reported, not enforced), and state the parametric Zone posture and the located `a:realm.8.<name>.<n>` rule (a local-time read names its reliance like realm.6/7). Update `spec/README.md` (Change History), and run check-registries, check-links and check-ccr.

## Lean posture (binding, D-17)

- `TsLean.JsDate.Zone` is a **structure**, not a bare `Int -> Int`. It holds an offset `off` (integral ms, `|off t| < msPerDay`); whole minutes, a ±14 h range and at most one transition per day are **not** assumed.
- The local-to-UTC direction is not a free second parameter: it is derived from `off`, or tied to it by Prop law fields encoding §21.4.1.26 (in a gap, the offset before the transition; in an overlap, the earliest instant). Laws are Prop fields with no axioms (`check-lean-axioms` passes).
- `UTC(t) = t - off t` is forbidden, and so is any unhypothesised `LocalTime (UTC x) = x` lemma.
- Every theorem quantifies over all Zones; only the DRT instantiates one.
- `getTimezoneOffset` is the exact JsNum `(t - LocalTime(t)) / msPerMinute`, fractional for LMT seconds offsets, never rounded. get* on NaN gives NaN, set* on NaN keeps NaN, TimeClip after every set.

## Conformance evidence (binding, D-17)

- Grids and DRT run under a pinned TZ matrix: UTC, America/New_York, Europe/London (including pre-1970), Australia/Lord_Howe (30-minute DST), Asia/Kathmandu (+05:45), Pacific/Apia (2011 skipped day), America/Sao_Paulo (pre-2019 midnight gaps), Europe/Amsterdam (pre-1937 sub-minute LMT), Antarctica/Troll (2 h DST). Rows include instants inside gaps and overlaps.
- The offset table is exported at ms precision as `Date.UTC(local fields of t) - t`, never from `getTimezoneOffset` minutes. The Node, ICU and tzdata versions are recorded in the grid output.
- If V8 disagrees with §21.4.1.26, that is a finding against realm.8's engine-conformance half: report it; the model does not adapt. Values the engine defines itself fail `unsupported`.
- The DRT runs tempo and Date programs once per zone, instantiates `Zone` from the offset table, and reports the zones covered; canary rows cover the realm.7/realm.8 exclusions (cross-realm Date, `Object.create(Date.prototype)`, `setPrototypeOf`, `TZ` reassigned mid-run).

## Acceptance criteria

- [x] `~/.elan/bin/lake build TsLean` and `node scripts/check-lean-axioms.mjs TsLean` → exit 0; `Zone` has the law fields above and no lemma states `LocalTime (UTC x) = x` without hypotheses
- [x] the multi-zone grid agrees with Node in every zone of the matrix, gap and overlap rows included, with versions recorded — `pnpm vitest run packages/translate/test/date-local-time.test.ts` → exit 0
- [x] the per-zone DRT passes and lists the zones covered — `pnpm vitest run packages/drt/test/date-zones.test.ts` → exit 0
- [x] every module carries `a:realm.1`…`a:realm.8`; a local-time read names a located `a:realm.8.<name>.<n>`
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 after regeneration
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A naive or independent UTC inverse is unsound for every DST zone (D-17 soundness risk "Gap/overlap disambiguation").
- UTC-only evidence proves nothing about realm.8: the matrix is mandatory.
- `Intl` stays refused with no assumption; realm.8 says nothing about locale data. `toString`/`toLocale*` stay refused (string hint).
- `new Date()`/`Date.now()` stay `TSL-E214` here (T-P6-60, H-18).

## Out of scope

- String parsing (T-P6-55); clock reads (T-P6-60); `Intl`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-19T09:40Z · wf118-impl-T-P6-54 · in-progress → review
- Did: `lean/TsLean/Lib/DateZone.lean` (new): `class Zone` (`off`, `off_bound` |off t| < msPerDay, a `next`/`next_gt`/`next_const` segment hint that restricts nothing: `Zone.ofOff` gives `next t = t+1` for any `off`), `localTime`, `utcOfLocal` derived from `off` by an exact window search (`utcOfLocal_hit`: earliest instant in an overlap; `utcOfLocal_gap`: offset before the transition; `localTime_utcOfLocal` only under `∃ u, localTime u = x`), the local getters, exact `getTimezoneOffset` (`.frac` for an offset with seconds), the local setters (`clipLocal` = TimeClip(UTC(MakeDate))), `Zone.ofTable`, `Zone.parse`, `Zone.ofEnv` (env `TSL_ZONE`, UTC when unset); no axioms. `lean/TsLean/Tests/DateZone.lean` (gap, overlap, LMT, NaN, text form, theorems instantiated); `scripts/grids/date-zones.mjs` + generated `GridDateZones.lean` (9 zones, 5466 guards, rendered from the pinned snapshot `packages/translate/test/fixtures/date-local-time/zones.json`, versions recorded). Forms `Date.getLocal` / `Date.setLocal` (tsir forms.ts, ES rows), front (`lower/expr.ts` refuses only `getYear`/`setYear`; local setters join `REBINDABLE_MEMBERS`; `ownership/realm.ts` realm.8 + `localTimeReliances`; `extract.ts` located `a:realm.8.<name>.<n>`), translate (facade rows, builders, `program.ts#programReadsLocalTime`, function block and oracle modules bind `variable [TsLean.JsDate.Zone]`, oracle `main` reads `Zone.ofEnv`), DRT (`DrtOptions.zone` checked against the process's `TZ`/`TSL_ZONE` by `zoneProblem`, `DrtReport.zone`), spec 006/007/013/016, BEH-004, invariants, README (CCR-EL-314), tests and fixtures listed in touches.
- Acceptance: `lake build TsLean` exit 0; `node scripts/check-lean-axioms.mjs TsLean` exit 0 (clean); `npx vitest run packages/translate/test/date-local-time.test.ts` exit 0 (4/4: live re-derivation of zones.json identical, ~2.6k Node-vs-Lean guards over 9 zones incl. gap/overlap setters, control rejected); `npx vitest run packages/drt/test/date-zones.test.ts` exit 0 (5/5; prints `DRT zones covered: UTC, America/New_York, Europe/London, Australia/Lord_Howe, Asia/Kathmandu, Pacific/Apia, America/Sao_Paulo, Europe/Amsterdam, Antarctica/Troll`); `npx vitest run packages/front/test/date-local-time.test.ts` exit 0 (6/6); spec check-registries / check-links / check-ccr exit 0; `node scripts/tsl-census.mjs --corpus generality --check` exit 0 (TSL-C3 13.33 % → 13.52 %, tempo 19 → 20); `node scripts/gen-lean-grids.mjs --check`, `gen-tsir-goldens --check` (53), `gen-corpus-lean --check` (158) exit 0; `check-plan --touches-diff T-P6-54` all 114 paths inside touches; typecheck, front-hygiene, lean-seam, translate-imports, builtin-ids exit 0. Whole suites: tsir 2109/2109, front 11127+ (all after updates), translate 3339/3339 (after the rebinding pin), drt (in the vitest phase).
- Tree: 9e7a2793ecdd9e826dc7311e5f34cbd42a6a94ae before this entry; base main 172712309.
- Baseline-only: no. §7 exception (a) (scripts/grids/** touched): `pnpm check` run once detached: every step ok except 83-builtin-ids (Date.getLocal/Date.setLocal not named in spec 006; fixed by naming them in EL-COMP-006 §4 after a plan(amend), step 83 rerun alone exit 0); the vitest phase did not run there, so `run-check.mjs --vitest-only` ran once: 14 unexpected failures, all fixed or load flakes (below), the 3 KNOWN-FAILURE evaluate-decision rows still failing. Fixed: form-/rest-migration (pre-bump fixtures predate a:realm.8; plan(amend) for rest-migration.test.ts), test-tree-purity (the snapshot now goes to stdout), check-translate-imports (DRT test imports the translator's entry), mutation-enumerate (its dry run failed on the migration tests; passes now). Each rerun alone: exit 0. Reviewer: one full `pnpm check`.
- Probes: Lean: `utcOfLocal` takes `lmax` of the hits (latest instant in an overlap) → killed by the lake build (`utcOfLocal_hit` no longer proves); gap uses `z.off x` instead of the offset before → killed by the lake build (`utcOfLocal_gap`); `getTimezoneOffset` always `.int` (drops `.frac`) → killed by `Tests/DateZone.lean` LMT guard (and GridDateZones' V8-FINDING rows). TS: located realm.8 reliances dropped (extract.ts) → killed by front `date-local-time.test.ts`; `zoneProblem` TZ check removed → killed by drt `date-zones.test.ts` "refused before anything runs"; `programReadsLocalTime` returns false → killed by translate `date-local-time.test.ts` "binds the zone"; `setMilliseconds` dropped from `REBINDABLE_MEMBERS` → killed by `local-builder-rebinding.test.ts` "rebindable members"; oracle `main` ignores `TSL_ZONE` (`ofTable 0 []`) → killed by drt `date-zones.test.ts` every-zone run (New York divergences). 8 killed, 0 survivors. No Stryker (D-21).
- Regenerated artifacts: changed. TSIR goldens (every module gains `a:realm.8`), catalogue golden (16 Date rows gain forms), census generality, `.reports/tsl/drt/pr.json` (module hashes only: totals and every function report identical), `.reports/tsl/verify/report.json` and digest: claims part diff is one added register entry `"a:realm.8": "realm"`; Lean corpus unchanged (158 files).
- Flakes: under load 35-65 (a concurrent full run elsewhere): `packages/cli/test/analyze.test.ts` "analyzes a project…" (passed alone, load1 28.6), `packages/smt/test/check-isolation.test.ts` and `tests/mutation-gate.test.ts` (passed alone, load1 37.3). Note: the vitest-only run was started at load1 35.6 by mistake (above the 24 guard) and let finish.
- Evidence: branch tsl/T-P6-54-local-time-zone; `.reports/tsl/census/generality/`, `.reports/tsl/drt/pr.json`, `.reports/tsl/verify/report.json`.
- Deviations: 1. spec 009 dropped from touches (T-P4-29 claimed it first); the DRT rule ("the oracle's zone is the run's", never a premise) is stated in spec 007 §10 *The DRT rule* instead — accepted (follow-up: mirror a sentence in EL-COMP-009 when T-P4-29 lands). 2. Touches amended on main five times (translation.ts, receiver-mutation.ts + rebinding test, three fixture comment files, spec 006, rest-migration.test.ts), each a §5 plan(amend). 3. V8 finding (realm.8 engine half): V8 truncates `getTimezoneOffset` to whole minutes where the offset has seconds (17 grid rows, e.g. New York −3e12 gives 296 vs exact 296.033…, Amsterdam LMT −17 vs −17.5); the model keeps the exact value, rows labelled V8 FINDING (also in spec 007 §10). No §21.4.1.26 disagreement found (all gap/overlap rows agree). 4. "Values the engine defines itself fail `unsupported`": none arose for local time (the zone is total); the `Date.UTC` failures carry over. 5. The DRT runs a Date program shaped on tempo's `addDay`/`monthEnd` per zone; tempo's own modules are not in a DRT corpus (no generality DRT exists). 6. Each zone's DRT run is a child process (realm.8: TZ never reassigned in a run), so `tsrunner.ts` is unchanged. 7. Node 26.13.0 (ICU 78.3, tzdata 2026e) and Node 22.23.1 (tzdata 2025c) give identical tables and rows; CI's Node 22.22 is expected to match, and the re-derivation test names both version sets if it does not.
- Open: none filed. Risk: a future tzdata release changing a matrix zone's history fails `date-local-time.test.ts` (by design: regenerate with `node scripts/grids/date-zones.mjs --snapshot > packages/translate/test/fixtures/date-local-time/zones.json`, then `node scripts/gen-lean-grids.mjs`).
- Next: reviewer runs one full `pnpm check`; mind T-P4-29's spec/README.md Change History overlap (append-only) at merge.

### 2026-12-19T07:05Z · wf118-rev-T-P6-54 · review → in-progress (changes requested)
- Reviewed: diff of dedfd12e5 against main 172712309 (§9 steps 1-4). Tracker diff empty; `check-plan --touches-diff T-P6-54`: 114 paths, all inside touches on main; the `vitest.config.ts` hunk is `SPAWNING_TESTS` membership only. §7 exception (a) applies (`scripts/grids/**`), so the next approval is solo (full gate once, merge), not `train: ready`.
- Acceptance re-run (reviewer, worktree): `lake build TsLean` exit 0, `lake build TsLean.Tests.DateZone TsLean.Tests.GridDateZones` exit 0; `check-lean-axioms TsLean` clean; `npx vitest run packages/translate/test/date-local-time.test.ts packages/front/test/date-local-time.test.ts` 10/10; `npx vitest run packages/drt/test/date-zones.test.ts` 5/5, prints the 9 zones covered; all 52 TSIR goldens carry `a:realm.8`; check-registries / check-links / check-ccr exit 0; `tsl-census --corpus generality --check` exit 0. Cheap gates: `typecheck:packages` 0, front-hygiene ok, `check-plan` 0, `gen-lean-grids --check` 0. Lean posture checked by reading `DateZone.lean`: `utcOfLocal` derived from `off`; `utcOfLocal_hit` (earliest instant) and `utcOfLocal_gap` (last instant of the last local time before `x`, i.e. §21.4.1.26's `tBefore`) proved; the round trip only under `∃ u, localTime u = x`; `setFullYear` on NaN starts from +0.
- Reviewer mutations (independent): (1) `setFullYear` on an invalid date from `localTime 0` instead of +0 → killed by `GridDateZones.lean` (4 guards). (2) `Date.setLocal.accepts` drops the plain-number argument check → SURVIVED (`packages/tsir/test` whole, front `date-local-time`/`date-setters-local`/`date-objects`: all pass). (3) `translation.ts` `funBase = funsAt + 2` (drop `+ zone.length`) → SURVIVED (translate `date-local-time`, `date-setters-local`, `sourcemap`, `date-objects`, `local-builder-rebinding`, `constant-line-sites`, `mutation-names-sourcemap`, `funs`, `mutation-emit-translation`, `long-function-body`, the whole `packages/cli/test`: all pass). (4) `mergeReports` drops `p.zone !== first.zone` → SURVIVED (no test of `mergeReports` mentions a zone).
- Findings (fix all, then back to review):
  - [ ] **F1 (survivor 2, reachable).** No test covers `Date.setLocal`'s plain-number argument guard (`packages/tsir/src/builtins/forms.ts`). Probe: `export function optMin(t: number, m: number | undefined): number { return new Date(t).setHours(1, m) }` is refused `TSL-E214` today. Under the mutant it extracts and translates to `TsLean.JsDate.setHours ofTime_1 (TsLean.JsNum.int 1) (some m) none none` with `m : Option TsLean.JsNum`, which is ill-typed Lean (and JS gives NaN for `setHours(1, undefined)`). Add a test that kills it, at the forms level like `packages/tsir/test/mutation-forms.test.ts` or at extraction with that fixture shape. Both are inside touches, e.g. `packages/front/test/date-local-time.test.ts` plus its fixture.
  - [ ] **F2 (survivor 3).** Nothing pins `DeclarationOutcome.leanLine` in a module that binds the zone. Dropping `+ zone.length` moves every function's `leanLine` and source-map line one line up (onto `variable [TsLean.JsDate.Zone]` or the previous def), and no test notices. Add an assertion, e.g. in `packages/translate/test/date-local-time.test.ts`: for each declaration of the local-time fixture, the line at `leanLine` of the emitted module starts with `def <name>`.
  - [ ] **F3 (survivor 4).** `mergeReports`' new zone guard and the merged report's `zone` are untested. Add a `packages/drt` test (in `date-zones.test.ts`, which is in touches): two shard reports with different `zone` are rejected ("shard reports of different runs"), and same-zone shards merge with `zone` kept.
  - [ ] **F4 (spurious DRT divergence, product path; spec overclaims).** `runDrt` with no `zone`, which is the path the CLI `ts-lean drt` always takes, runs the Node side in the host's zone while the oracle's `main` falls back to UTC (`Zone.ofEnv`, `TSL_ZONE` unset). Reproduced: the date-zones fixture run in a child process with `TZ` and `TSL_ZONE` both removed, on this machine (host zone CET), gives verdict `fail` with 9 divergences (every local-time function: hourOf, dayOf, fieldsOf, offsetOf, atLocalHour, atLocalTime, atLocalDate, monthEnd, sameLocalDay). Spec 007 §10 *The DRT rule* says "The DRT runs a program once per zone of a pinned matrix …", but only the test harness does. Fix inside touches: when a run reads local time, an unstated zone must not compare against a UTC oracle. Options: refuse with a clear reason in `runDrt`, or make the zone-less default consistent by setting the Node workers' `TZ=UTC` (oracle and Node both UTC, reported as such). Also make §10 say what the product DRT does. File the per-zone product run (CLI `--zone` / the matrix, deriving the table in the DRT package) as a follow-up task by §6 step 5 and name it in the handoff. A tiny `scripts/` or `packages/cli` change needs a §6.3 amendment.
- Not findings: deviations 1-7 accepted on the evidence (spec 009 overlap with T-P4-29; the V8 finding is consistent with §21.4.4.11; `tsrunner.ts` unchanged because each zone is its own process). Implementer full-check exceptions: noted. The vitest-only run started above the load guard is a §14 slip, recorded, with no effect on evidence.
- Next review: steps 1-4 on the new diff, the finding-specific tests and mutations (2)-(4) re-applied, then the solo full gate (§7 (a)) and merge.

### 2026-12-21T18:05Z · wf118-impl-T-P6-54 · in-progress → review
- Did (review findings F1-F4 of wf118-rev-T-P6-54):
  - F1: `packages/front/test/fixtures/date-local-time/input.ts` gains `optMin(t: number, m: number | undefined)` = `new Date(t).setHours(1, m)`; `packages/front/test/date-local-time.test.ts` asserts it stays `TSL-E214`, has no `libCall` form and carries the message "a `Date` setter argument that is not a plain number".
  - F2: `packages/translate/test/date-local-time.test.ts` "each declaration's leanLine is its `def` line in a module that binds the zone": the emitted module contains `variable [TsLean.JsDate.Zone]`, and for every function of the fixture the line at `leanLine` matches `^\s*def <name>`.
  - F3: `packages/drt/test/date-zones.test.ts` "mergeReports keeps the shards' zone and rejects shards of different zones": two UTC shards of a real run merge with `zone: "UTC"` and every function; shards with zones UTC/New York, or UTC/none, throw "drt: shard reports of different runs"; two zone-less shards merge with no zone.
  - F4: refuse, not silently re-zone. `OracleEntry.readsLocalTime` (`packages/translate/src/oracle.ts`, set on every entry of a program whose oracle binds the zone), carried by `DrtFunction.readsLocalTime` (`packages/cli/src/pipeline/drt-corpus.ts`, the CLI corpus view). `runDrt` without `DrtOptions.zone` calls `zonelessProblem` (`packages/drt/src/run.ts`): a program that reads local time is refused before anything runs unless the process's resolved zone (`Intl.DateTimeFormat().resolvedOptions().timeZone`) is UTC (`UTC`, `Etc/UTC`, `Etc/GMT`, `GMT`, `+00:00`) and `TSL_ZONE` is unset; such a run reports `zone: "UTC"`. A program that reads no local time is unaffected (the apps corpus binds no zone: `pr.json` unchanged). Spec 007 §10 *The DRT rule* now says the per-zone runs are the harness's, what the product run does, and names T-P6-77 (Change History 1.32 extended, same CCR-EL-314). Tests: date-zones.test.ts "a run that states no zone (the CLI's `ts-lean drt`) …" (refused in a child with TZ=Europe/Berlin and TSL_ZONE unset: the reviewer's repro, now a refusal; refused with TZ=America/New_York; refused in UTC with TSL_ZONE set; passes with 0 divergences and `zone: "UTC"` under TZ=UTC and TZ=Etc/UTC; `zonelessProblem` unit rows); the existing "wrong zone" canary drops `readsLocalTime` to keep showing that a model of the wrong zone diverges; new `packages/cli/test/drt-local-time.test.ts` (the CLI corpus view carries `readsLocalTime` on every function of the date-zones fixture, so `zonelessProblem` refuses it in Europe/Berlin), classified in `SPAWNING_TESTS` (rule (d): it reaches `lean/toolchain.ts`).
  - Follow-up filed (§6 step 5): **T-P6-77** (plan commit d17f023e4 on main) — the per-zone product DRT: `ts-lean drt --zone <name>` / the matrix, the offset table derived in `@ts-lean/drt`. Not added to T-P6-EXIT's `depends_on` (not a P6 exit gate; the exit task may pick it up).
- Acceptance (this round): `npx vitest run packages/front/test/date-local-time.test.ts` 7/7; `npx vitest run packages/translate/test/date-local-time.test.ts -t leanLine` 1/1; `npx vitest run packages/drt/test/date-zones.test.ts` 9/9; spec check-registries / check-links (288) / check-ccr (343) exit 0. Earlier acceptance lines unchanged by this diff (Lean, grids, census, goldens untouched).
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-lean-seam.mjs` ok (a first draft imported the CLI pipeline from a drt test, rule (c) violation; moved to the cli test); `node scripts/check-plan.mjs` exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-54` exit 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` ok (the oracle table's new field changes no Lean output).
- Pre-review gate (whole suites, sequential): `npx vitest run packages/drt` 28 files / 512 tests pass; `packages/cli` 42 / 929 pass (after the seam fix; the run before it failed only `lean-toolchain.test.ts` "the repository passes" on that violation); `packages/front` 185 / 9034 pass; `packages/translate` 209 / 3340 pass; `packages/tsir` 36 / 2109 pass; `npx vitest run tests/vitest-projects.test.ts packages/cli/test/drt-local-time.test.ts` 8/8 (after the SPAWNING_TESTS entry).
- Mutations (implementer): reviewer's (2) `Date.setLocal.accepts` argument check → `true` (forms.ts line 1280) → killed by front `date-local-time.test.ts` "a local setter argument that is not a plain number stays TSL-E214"; reviewer's (3) `funBase = funsAt + 2` → killed by translate `date-local-time.test.ts` "each declaration's leanLine is its `def` line"; reviewer's (4) `mergeReports` drops `p.zone !== first.zone` → killed by date-zones "mergeReports keeps the shards' zone …"; merged report's zone `undefined` instead of `first.zone` → killed (same test); `runDrt` ignores `zonelessProblem` → killed by date-zones "is refused in a process that is not in UTC …"; zone-less local-time run reports no zone (drop the `"UTC"` default) → killed by "runs in UTC … reports the zone as UTC" and the mergeReports test; `zonelessProblem`'s TSL_ZONE-set guard removed → killed (refusal test + unit rows); its `local === undefined` early return inverted → killed (wrong-zone canary, refusal test, unit rows); its `UTC_ZONES` check removed → killed (refusal test + unit rows); `drt-corpus.ts` drops `readsLocalTime` → killed by cli `drt-local-time.test.ts`; `oracle.ts` never marks entries → killed by date-zones' beforeAll assertion (suite fails). 11 killed, 0 survivors. No Stryker (D-21).
- Tree: base d11e92906 (this entry's commit follows); main at 936e01033 (not rebased: the reviewer rebases per §9).
- Baseline-only: n/a (implementer runs no full check this round; §7 exception (a) was used in the first round; `pnpm check` exits 0: deferred to §9 step 5, solo per the review note).
- Deviations: 1. Touches amended on main twice this round: +`packages/cli/src/pipeline/drt-corpus.ts` (11a273ac4, earlier in this round) and +`packages/cli/test/drt-local-time.test.ts` (936e01033); `vitest.config.ts` changed only in `SPAWNING_TESTS` (§8, inside). 2. `ts-lean drt` on a non-UTC host with a local-time program now ends with the thrown `drt: … reads local time (realm.8) …` error (uncaught in `commands/drt.ts`, which is outside touches; exit 1 with the reason), instead of a spurious `fail`; a clean exit-2 message belongs with T-P6-77's CLI work.
- Open: T-P6-77. Load during the suites 8-23 (under the 24 guard); no flakes seen.
- Next: reviewer re-applies mutations (2)-(4), runs the solo full gate (§7 (a)), merges; T-P4-29 spec/README.md overlap (append-only) still applies.

### 2026-12-21T21:40Z · wf118-rev-T-P6-54 · review → done (approved, solo)
- Reviewed: round 2, diff d11e92906..d8cbc033e (F1-F4 fixes) plus the whole branch against main 936e01033 (§9 steps 1-4), then rebased onto main 936e01033 (only plan commits d17f023e4, 936e01033 since the base; clean rebase, head 93f88e6c1). Tracker diff vs main empty; `check-plan --touches-diff T-P6-54`: 116 paths, all inside touches on main; `vitest.config.ts` hunk is `SPAWNING_TESTS` membership only (+`packages/cli/test/drt-local-time.test.ts`, which reaches `lean/toolchain.ts`: rule (d)). F1-F4 each addressed as asked; F4 chose the refusal, and spec 007 §10 *The DRT rule* now states the product run (UTC only, else refused) and names T-P6-77 (filed on main, d17f023e4). Deviations judged: (1) the two touches amendments are §6.3 plan commits on main, accepted; (2) the uncaught `drt: … reads local time (realm.8) …` error in `ts-lean drt` (exit 1 with the reason) is acceptable as a refusal before anything runs, the clean exit-2 path belongs with T-P6-77 (commands/drt.ts outside touches); (3) T-P6-77 not in T-P6-EXIT's depends_on: accepted (a product extension, not an exit gate of D-17's evidence, which the harness matrix delivers).
- Acceptance re-run (reviewer, worktree): `lake build TsLean` exit 0; `node scripts/check-lean-axioms.mjs TsLean` clean; `npx vitest run packages/translate/test/date-local-time.test.ts packages/front/test/date-local-time.test.ts packages/cli/test/drt-local-time.test.ts` 13/13; `npx vitest run packages/drt/test/date-zones.test.ts` 9/9 (the matrix test asserts the zones covered); every TSIR golden carries `a:realm.8` (only `manifest.json` lacks it); check-registries && check-links && check-ccr exit 0 (343 cited); `tsl-census --corpus generality --check` exit 0; `pnpm check` exit 0 (below).
- Cheap gates: `pnpm typecheck:packages` 0; front-hygiene ok; check-lean-seam ok; `check-plan` 0; `gen-lean-grids --check` 0; after rebase `gen-tsir-goldens --check` (53 byte-identical), `gen-corpus-lean --check` (158 byte-identical), census `--check` 0.
- Reviewer mutations (independent; round-1 survivors re-applied + new F4 code): (2) `Date.setLocal.accepts` argument check → always accept → killed by front `date-local-time.test.ts` "a local setter argument that is not a plain number stays TSL-E214"; (3) `funBase = funsAt + 2` → killed by translate "each declaration's leanLine is its `def` line"; (4) `mergeReports` drops `p.zone !== first.zone` → killed by date-zones "mergeReports keeps the shards' zone …"; (5) `hostZoneName` → constant "UTC" → killed by "is refused in a process that is not in UTC …"; (6) `zonelessProblem`'s TSL_ZONE guard → `if (false)` → killed (refusal test + unit rows); (7) zone-less local-time report zone default "UTC" → undefined → killed (UTC run test + mergeReports test); (8) `renderProgramOracle` never flags `readsLocalTime` → killed by cli `drt-local-time.test.ts`; (9) `drt-corpus.ts` drops `readsLocalTime` → killed by cli `drt-local-time.test.ts`. 8/8 killed, 0 survivors. No Stryker (D-21). Note (nit, not a bounce): the mergeReports test reads `utcRun` from the preceding test, so it must be run together with it (`-t "states no zone"`).
- Hubs (§8.1): `packages/front/src/lower/expr.ts`, `packages/translate/src/expr.ts`, `packages/tsir/src/builtins/forms.ts`, `packages/translate/src/facade.ts`: no other active task holds them; clean.
- R4: main moved by plan commits only; TSIR goldens and Lean corpus `--check` byte-identical on the rebased tree; the digest is checked by `packages/cli/test/verify.test.ts` in the full run (pass); claims part change stays the one added register entry `"a:realm.8": "realm"` reviewed in round 1.
- Full gate (solo, §7 exception (a): `scripts/grids/**`): `pnpm check` on 93f88e6c1, started at load1 17.1, exit 0, "run-check: all steps passed"; vitest 608/609 files, 17579/17582 tests, the 3 failures are the KNOWN-FAILURE `evaluate-decision.differential` rows. baseline-only: yes. train: solo.
- Main moved after the full run (ed00f322a docs/README/.github community files, d9f7b89cc dependabot config: no package, spec, Lean or check-step input): rebased onto d9f7b89cc (clean); re-ran what they can affect: `npx vitest run tests/nightly-workflow.test.ts tests/mutation-ledger.test.ts tests/test-tree-purity.test.ts` 122/122, `check-plan` 0, `--touches-diff` 116 inside, tracker diff empty.
- Verdict: approved; merged by the reviewer (status done).
