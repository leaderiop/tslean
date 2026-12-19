---
id: T-P6-54
title: "Local time behind a parametric `Zone` (realm.8): `TsLean.JsDate.Zone` with law fields, LocalTime and UTC per ECMA-262 §21.4.1.25-26, local get*/set*, `getTimezoneOffset` as an exact JsNum; multi-zone Node grids and a per-zone DRT"
phase: P6
lane: lean
status: review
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

- [ ] `~/.elan/bin/lake build TsLean` and `node scripts/check-lean-axioms.mjs TsLean` → exit 0; `Zone` has the law fields above and no lemma states `LocalTime (UTC x) = x` without hypotheses
- [ ] the multi-zone grid agrees with Node in every zone of the matrix, gap and overlap rows included, with versions recorded — `pnpm vitest run packages/translate/test/date-local-time.test.ts` → exit 0
- [ ] the per-zone DRT passes and lists the zones covered — `pnpm vitest run packages/drt/test/date-zones.test.ts` → exit 0
- [ ] every module carries `a:realm.1`…`a:realm.8`; a local-time read names a located `a:realm.8.<name>.<n>`
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 after regeneration
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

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
