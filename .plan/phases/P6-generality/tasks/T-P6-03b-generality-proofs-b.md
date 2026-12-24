---
id: T-P6-03b
title: "Demo properties on generality library B"
phase: P6
lane: translate
status: done
owner: wf137-impl-T-P6-03b
claimed_at: 2026-12-23T17:27Z
size: L
priority: normal
depends_on: [T-P6-02, T-P4-05, T-PS-07, T-P5-05, T-P5-06, T-P6-04, T-P6-01b, T-P6-26, T-P6-27, T-P6-31, T-P6-32, T-P6-44, T-P6-52, T-P6-53, T-P6-54, T-P6-55, T-P6-56, T-P6-57, T-P6-58, T-P6-60, T-P6-68, T-P6-75, T-P6-85, T-P6-86, T-P6-87, T-P6-88, T-P6-90, T-P6-99]
human_gate: null
touches:
  - "proof/TsLeanProofs/Generality/B/TempoProofs.lean"
  - "proof/TsLeanProofs/Generality/B/TempoProofs/Calendar.lean"
  - ".plan/reports/P6-generality-b.md"
  - "scripts/check-steps/89-generality-proofs.mjs"
  - "tests/generality-proofs-step.test.ts"
kpis: [TSL-C3, TSL-E1]
adrs: []
evidence: []
---

# T-P6-03b — Demo properties on generality library B

> **Status:** `todo` · **Size:** L · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md), [T-P4-05](../../P4-drt/tasks/T-P4-05-drt-gate.md), [T-PS-07](../../PS-smt/tasks/T-PS-07-claim-levels.md), [T-P5-05](../../P5-adapters/tasks/T-P5-05-async-adapter.md), [T-P5-06](../../P5-adapters/tasks/T-P5-06-json-adapter.md), [T-P6-04](T-P6-04-any-typed-boundaries.md); the D-13 re-admission (library B = **@formkit/tempo@e80e7f2**, expected, confirmed by [T-P6-01b](T-P6-01b-generality-readmission.md)), [T-P6-26](T-P6-26-per-flag-strict-gate.md) and [T-P6-27](T-P6-27-clause-e-flag-dependent-types.md) (scheduled before any scoring), [T-P6-31](T-P6-31-default-parameter-values.md) (default parameters: tempo's most frequent refusal), [T-P6-32](T-P6-32-date-intl-model.md) (the `Date`/`Intl` model); per [D-17](../../../../.tasks/decisions/D-17-date-realm-assumptions.md) (H-17, H-18): [T-P6-52](T-P6-52-date-objects-realm-7.md) (Date objects, realm.7), [T-P6-53](T-P6-53-date-setters-on-a-local-receiver.md) (setters on a local), [T-P6-54](T-P6-54-local-time-parametric-zone-realm-8.md) (parametric Zone, realm.8), [T-P6-55](T-P6-55-date-time-string-format-parse.md) (§21.4.1.32 parse), [T-P6-56](T-P6-56-optional-parameter-including-null.md) (`x?: T | null`), [T-P6-57](T-P6-57-string-or-date-instanceof-union.md) (`string | Date`), [T-P6-58](T-P6-58-math-member-over-literal-union-key.md) (`Math[method]`), [T-P6-44](T-P6-44-regex-match-results.md) (`fromISO`'s `match`), [T-P6-60](T-P6-60-clock-reads-per-h18.md) (clock reads, H-18 (a))
> **Unblocks:** [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

For generality library B (the date-arithmetic kind of H-4; **@formkit/tempo** under D-13, H-14), at least 3 meaningful properties are PROVEN, with DRT TESTED evidence and SMT BOUNDED checks where applicable.

## Why

The generality claim needs proofs, not only extraction rates (KPI-GATES P6 row 3).

## Read first

- the library docs/tests
- `lean/TsLean/Spec.lean`
- [D-17](../../../../.tasks/decisions/D-17-date-realm-assumptions.md) (realm.7, realm.8, the Zone posture, H-18 clock reads)

## Deliverables

- the proofs + a report file

## Instructions

1. Prove at least 3 of the properties pre-registered in [D-13 §6](../../../../.tasks/decisions/D-13-generality-corpus-readmission.md) for @formkit/tempo (`monthDays` of February, `yearDays` and leap years, `sameDay`, `diffDays` after `addDay`), or other properties taken from the same upstream tests (name the test). Every claim states the realm assumptions it rests on (T-P6-32); never add a facade to make a property provable.
2. (D-17) Each theorem quantifies over every lawful `TsLean.JsDate.Zone`, names `a:realm.7` / `a:realm.8` and the located `a:realm.7.<name>.<n>` / `a:realm.8.<name>.<n>` reliances it rests on, and carries only instant-level hypotheses, each justified from the upstream test wording: for property 4, the wall-clock time `addDay` produces is not in a gap of `off` (D-13's own "away from a DST change"); for property 1, `monthEnd`'s wall time is not in a gap; for property 3, `d`'s time value is not NaN.
3. (D-17) Properties take explicit `Date` inputs. A path through `date()`'s clock read (`new Date()` on falsy input) is modelled per H-18 (a) by T-P6-60: every read is a fresh, unconstrained value; never state a property that relies on two reads being equal.
4. Run the unblocking measurement first (the 2026-12-01 handoff below) and list each D-13 §6 core function with its extraction outcome before proving.

## Acceptance criteria

- [x] ≥ 3 PROVEN properties for this library in `report.json`
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Avoid trivial properties (a reviewer checks meaningfulness).
- The D-13 §6 properties are NOT zone-independent (D-17, Node-verified): under `TZ=Pacific/Apia`, with `d = new Date(2011, 11, 29, 12)`, copy-then-`setDate(+1)` gives Sat Dec 31 12:00 +14:00 and tempo's `diffDays` formula returns 2, not 1; `new Date(NaN).getDate() === new Date(NaN).getDate()` is false, so `sameDay(d, d)` is false for an invalid `d`.
- The reviewer rejects any hypothesis that restricts which zones are covered (`off ≡ 0`, UTC-only, a fixed offset, no transitions anywhere) rather than which instants, and any vacuous hypothesis.

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T02:10Z · wf17-plan-P6 · todo → todo (plan note: measured before scheduling; `depends_on` += T-P6-04)
- Measurement: `pnpm -s ts-lean verify --project fixtures/generality/luxon@4262a38/tsconfig.ts-lean.json --report .tmp/p6b/report.json --gate` → exit 0, "343 declarations: 65 extracted, 278 refused by the front end; 63 translated, 2 refused; 0 theorems". `ts-lean extract --json`: 292 outcomes, 13 extracted (all constants: `INVALID`, `MAX_DATE`, `VERSION`, `NBSP`, …, and `daysInYearAccurate`/`daysInMonthAccurate`), 278 refused; codes per declaration: TSL-E100 160, E244 49, E121 24, E231 14, E208 13, E213 9, E305 2, E230 2, E205 2, E313/E104/E242 1 each.
- Finding: luxon is untyped JavaScript. Every helper a meaningful property would be about (`src/impl/conversions.js`: `gregorianToWeek`/`weekToGregorian`, `gregorianToOrdinal`/`ordinalToGregorian`, `dayOfWeek`, 14 of 14 functions; `src/impl/util.js`: `isLeapYear`, `daysInMonth`, `floorMod`, `weeksInWeekYear`, …, every function) has unannotated parameters and is refused `TSL-E100` (implicit `any`). T-P6-04 makes that origin explicit and keeps it refused (its Pitfall: treating implicit `any` as `unknown` is a soundness change; type inference is out of scope), and refuses `allowJs` without `checkJs`. With `checkJs: true` in a scratch copy, `ts-lean extract` refuses the whole project: 713 type errors (365 TS7006 implicit any, 68 TS2339, 67 TS2322, 54 TS7053). The typed surface (JSDoc on the `DateTime`/`Duration`/`Interval` class methods) sits behind T-P6-05/06/09, `Intl` (TSL-E213, host-locale dependent, no task) and mutable module state (`Settings`, TSL-E231).
- Consequence: no set of construct tasks makes library B reach 3 meaningful PROVEN properties under ADR-EL-006 and T-P6-04. This needs a human decision (H-4 owns the corpus; ADR-EL-006 owns the implicit-`any` rule), not more tasks; reported to the orchestrator. `depends_on` gains T-P6-04 only, because it is the task whose outcome forces the decision.

### 2026-12-01T12:00Z · wf17-plan-H14 · todo → todo (plan amendment, PROTOCOL §6.3: retargeted to @formkit/tempo under H-14 / D-13)
- H-14 (owner, 2026-12-01) retires luxon@4262a38 (JavaScript; `allowJs` without `checkJs`) to the census `controls`; library B is now **@formkit/tempo** (`formkit/tempo@e80e7f2`, MIT, 3,424 lines, `tsc` strict 0 errors; 24 with the two clause-(e) flags on, so both stay off and its flag-dependent sites are refused or lowered by T-P6-27). Expected under D-13 and confirmed by T-P6-01b. The luxon measurement above is superseded; it moves to the controls evidence (T-P6-04, T-P6-29).
- `depends_on`: += T-P6-01b, T-P6-26, T-P6-27 (no D-13 library is scored before them), T-P6-31 (`TSL-E230` default parameters, 34 tempo declarations in the panel's extraction), T-P6-32 (`Date`/`Intl`). T-P6-04 stays (tempo has 2 written `any` sites; their origin is reported). The panel's other tempo refusal groups (`TSL-E123` `undefined | null` 29, `TSL-E103` `string | Date` 25, E104 6, E117 6, E214 5, E115 4) have no task yet: whether they lie on the pre-registered core is measured after T-P6-29, and a refusal on that path is filed then (like T-P6-03a's 2026-12-01 entries).
- Unblocking condition: every task in `depends_on` is `done`; then run `pnpm -s ts-lean verify --project fixtures/generality/<tempo dir>/tsconfig.ts-lean.json --report .tmp/tempo/report.json --gate` first and check that the D-13 §6 core extracts and translates.

### 2026-12-15T16:51Z · plan-D17 · todo → todo (plan amendment, PROTOCOL §6.3: H-17 / H-18 resolved by D-17)
- H-17 resolved 2026-12-15 (option (a), amended) and H-18 resolved the same day (option (a)) by the owner-delegated agent panel wf_33cfb128-c40; recorded in `.tasks/decisions/D-17-date-realm-assumptions.md`.
- `depends_on` += T-P6-44, T-P6-52, T-P6-53, T-P6-54, T-P6-55, T-P6-56, T-P6-57, T-P6-58 (the panel's list) and T-P6-60 (the clock-read task of H-18 (a)). No `human_gate`: H-18 is resolved, so this task waits on T-P6-60 instead of on the gate.
- Instructions 2-4 and two Pitfalls added (all lawful Zones, named realm.7/8 reliances, instant-level hypotheses only, explicit Date inputs; the Apia 2011-12-29 and NaN counterexamples; the reviewer rejects zone-restricting hypotheses). The H-17 row's claim that the four properties are zone-independent is retracted.

### 2026-12-16T19:00Z · wf97-impl-T-P6-58 (filing, PROTOCOL §6 step 5) · todo → todo
- `depends_on` += T-P6-68: tempo's `diffRound` (on `diffDays`'s path, D-13 §6 property 4) ends in `r == 0 ? 0 : r`, refused `TSL-E200` (loose equality) once T-P6-58 admits its `Math[method](value)`.

### 2026-12-18 · wf113-impl-T-P6-53 · todo → todo (plan note: `depends_on` += T-P6-75)
- `depends_on` += T-P6-75 (the provenance of a user call's result: tempo's `addDay` / `monthEnd` start with `const d = date(inputDate)`, which spec 007 §1 reads as unknown origin, so their setters stay `TSL-E313` after T-P6-53 and T-P6-54; filed by T-P6-53).

### 2026-12-23 · orchestrator · todo → todo (plan amendment, PROTOCOL §6.3: `depends_on` += T-P6-85, T-P6-86, T-P6-87, T-P6-88)
- Measured on `main` `a373a39c8` after T-P6-57 and T-P6-60, with the `extract` command of T-P6-85's filing note: 16 of 220 declarations are extracted. Of the D-13 §6 core, `diffRound` is extracted; `monthDays`, `yearDays`, `addDay` and `monthEnd` are refused `TSL-E217` through `date()`; `sameDay` and `diffDays` are refused `TSL-E230` (overloads).
- `date()` is refused through `fromISO` (`TSL-E230`, a destructuring default: T-P6-86), `iso8601Match` (`TSL-E244`: T-P6-87) and `iso8601` (`TSL-E246`: T-P6-88). The overloads are T-P6-85.
- A refusal can hide the next one: whoever finishes the last of the four re-runs the measurement and files what remains before this task is claimed.

### 2026-12-23 · wf132-impl-T-P6-86 · todo → todo (plan amendment, PROTOCOL §6 step 5: `depends_on` += T-P6-90)
- With T-P6-86, `fromISO` (on the path of `date()`) is refused `TSL-E246` at the names it binds to index reads without a default (`Y`, `M`, `tz`, `sign`, `oh`, `om`); T-P6-88 covers uses of a read, not names bound to one. Filed as T-P6-90.

### 2026-12-24T10:40Z · wf139-impl-T-P6-03b (resuming wf137-impl-T-P6-03b, owner value kept) · in-progress → review
- Did: `proof/TsLeanProofs/Generality/B/TempoProofs.lean` and `TempoProofs/Calendar.lean` (the four D-13 §6 properties, for every lawful `Zone` and every `Clock`); row `B` in check-step 89 and its test; the report `.plan/reports/P6-generality-b.md`. This session wrote no proof: it rebased wave wf137's two commits onto `main` 931b4da4d without a conflict, re-ran every measurement below (nothing is taken from wf137's runs; its cut-off full check counts for nothing), and corrected the report (Node comparison re-measured with a new program; one unclear sentence on February's premises).
- Extraction first (Instruction 4): `date`, `monthDays`, `monthEnd`, `yearDays`, `sameDay`, `addDay`, `diffDays`, `diffRound`, `dayOfYear` are all extracted, translated and built; the table is in the report.
- Acceptance:
  - ≥ 3 PROVEN: `pnpm -s ts-lean verify --project fixtures/generality/tempo@e80e7f2/tsconfig.ts-lean.json --proofs TempoProofs --proof-dir proof/TsLeanProofs/Generality/B --report .tmp/tempo/report1.json --gate` → exit 0, verdict pass; build pass; audit pass (axioms clean); 82 theorems, 82 PROVEN, kernel replay of 1011 declarations ok. The properties: `monthDays_february`, `monthDays_eq`, `yearDays_eq`, `yearDays_leap_iff`, `sameDay_refl`, `sameDay_addDay`, `diffDays_addDay`. Run twice: the two reports are byte-identical (`cmp` exit 0).
  - `pnpm check` exits 0: deferred to §9 step 5 (unticked). The implementer's run under §7 exception (a) (the diff touches `scripts/`): `node scripts/heavy.mjs --kind full -- env TSL_CHECK_PROFILE=ci pnpm check` on 6dff94e91 → **exit 1**, 18506 passed, 4 failed: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests and one load flake (below). All check-steps passed; step 89: `B (TempoProofs, …): pass, 82 theorems PROVEN`.
- Flakes: `packages/translate/test/lean-probe-cache.test.ts` > a recorded probe > "a file the probe cannot import changes nothing" (expected 1 elaboration, got 2). Failed in the full check (1-minute load 31.5 and 43.9 at two readings around it); alone → exit 0 at load 42.6, and the whole file → 94 passed at 40.5. The diff changes nothing that test reads. The cause of the second elaboration was not found.
- Baseline-only: yes, but for that flake.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (stale-tracker warning only, by design on a branch); `node scripts/check-plan.mjs --touches-diff T-P6-03b` → 0, 6 paths, all inside; grep for sorry/admit/axiom/native_decide in the two proof files → none; `npx vitest run tests/generality-proofs-step.test.ts` → 22 passed. No `packages/*` file in the diff (no package suite), no generator input, no §8.1 hub, no `spec/` change.
- Mutations (scratch copies of the fixture and the proofs, the acceptance command on each; an unmutated control → exit 0). All 19 killed:
  - source → theorem that fails: S1 `monthEnd` `setDate(1)`→`(2)`, S2 `getMonth() + 1`→`+ 2`, S3 `setDate(0)`→`(1)` → `monthDays_run`; S4 `yearDays` `getFullYear() + 1`→`+ 2`, S5 second `Date.UTC` day `0`→`1` → `yearDays_run`; S6 `sameDay` without the month, S7 first `&&`→`||` → `sameDay_run` (S7 also `sameDay_invalid`); S8 `addDay` `+`→`-` → `addDay_run`; S9 `diffDays` without the offset, S10 offset sign inverted → `diffDays_addDay_outcome`; S11 `diffRound` `r == 0 ? 0`→`1` → `diffRound_int`.
  - statement → theorem that fails: T1 `monthDays_february` always 28; T2 `monthDays_eq` without `next` (also `monthDays_february`); T3 `yearDays_eq` with year 0 admitted; T4 `sameDay_refl` without `valid`; T5 `sameDay_addDay` without `n ≠ 0`; T6 `diffDays_addDay` without `minutes`; T7 `diffDays_addDay` with result `n + 1`: each fails at the changed theorem. (T2, T4, T5 and T6 show that this proof uses the premise, not that the statement is false without it. The report gives a counterexample or a theorem for the gap, validity and year premises.)
  - step 89: row `B` removed → "maps library A to SemverProofs … and B to TempoProofs …" fails.
- Counterexamples re-evaluated on the compiled emitted code: Pacific/Apia, 29 December 2011 12:00 → `diffDays(addDay(d, 1), d)` = 2 (Node gives 2 too); offsets +23 h, -22 h for a day, 0 → a February of 31 days with only 1 March in the gap, a March of 28 with only the first of the month in it.
- Evidence: Node comparison (seeded, 9 zones, 108,000 cases) → 98,044 agree, 9,956 model stops (all explained in the report), 0 differ. `ts-lean analyze --project` → 57 functions, 57 unknown, 0 BOUNDED, 0 REFUTED. No claim is TESTED or BOUNDED: `ts-lean drt` has no `--project`.
- Regenerated artifacts: none listed, none changed.
- Deviations: (1) property 1 needs three wall-clock premises where D-17 item 7 names one; D-17 is not edited here, the report gives the counterexamples. (2) Property 2 excludes five local years, where `yearDays_defects` proves the wrong or NaN answer. (3) Property 4 excludes offsets with seconds, where the model stops (`diffDays_addDay_outcome`).
- Open: none filed. T-P6-123 (step 89 declares its inputs) waits on this task. `main` has moved since by plan commits only.
- Next: the diff matches §7 exception (a), so the reviewer runs the full check solo (§9 step 5).

### 2026-12-24T11:50Z · wf139-rev-T-P6-03b (reviewer) · review → done: **approved** (`train: solo`, §7 exception (a): the diff touches `scripts/`)
- Diff: 6 paths, all inside `touches` on `main`; no tracker edit. Every theorem quantifies over every lawful `Zone` and every `Clock`; the premises are about the dates of the call, none restricts the zone.
- Acceptance, re-run: the `verify --project … --proofs TempoProofs … --gate` command → exit 0, twice; 82 theorems, 82 PROVEN; axioms clean; the two reports are byte-identical. The located realm.7/realm.8 entries I read in `report.json` match the report's table.
- Premises not vacuous (scratch copy, 85 of 85 PROVEN): in a zone with a DST change on 10 March 2024, `diffDays(addDay(d, 1), d) = 1` across the change follows from `diffDays_addDay` (its `DaysLater` premise proven), and February 2024 has 29 days from `monthDays_february` (its three `WallClock` premises proven).
- Node, my own program on the fixture's sources, 60,000 dates in each of the nine D-17 zones: no counterexample to the four properties under their premises. The years -1, 0, 99 and the two ends of the range give the answers of `yearDays_defects`; Apia, 29 December 2011 12:00 gives 2.
- Mutations (own list; unmutated control → exit 0). Killed 13: `sameDay` without the year; `diffDays` operands swapped, divisor 86,400,001, factor 60,001; `yearDays` month 1; `monthEnd` without `setDate(1)`; `diffRound` negated; `Leap` without the century rule; year 99 admitted; April with 31 days; `diffDays_addDay` without `gap`; `sameDay_addDay` answering true; a `sorry` (stopped by the audit). Step 89, row `B` pointed at std-semver: the step and "maps library A …" both fail. Survivors 2, neither a gap in a registered property: `diffRound`'s default `"floor"` (equal to `"trunc"` on the whole numbers the theorems cover) and `addDay`'s default `count = 2` (every theorem passes `count`, as D-13 §6 does).
- Deviations accepted: (1) three wall-clock premises for property 1, all about dates, with counterexamples in the report; (2) five local years, where the library's answer is proven wrong or NaN; (3) offsets with seconds, where the model stops; (4) no TESTED or BOUNDED evidence, because `ts-lean drt` has no `--project` (the Goal says "where applicable").
- Full check, once, on 641850681 (rebased on 55937fde0): `node scripts/heavy.mjs --kind full -- env TSL_CHECK_PROFILE=ci pnpm check` → exit 0; 18507 passed, 3 failed, the 3 KNOWN-FAILURE `evaluate-decision.differential` tests; step 89 `B … pass, 82 theorems PROVEN`. The implementer's `lean-probe-cache` failure did not recur. Baseline-only: yes.
- `main` moved during that run (T-P6-104 and T-P6-103: `packages/front`, `packages/translate`). Rebased onto 60e4d9eb8 without a conflict and re-ran what they can affect, each → exit 0: `pnpm typecheck:packages`; the five generators' `--check`; step 89 (27 and 82 PROVEN); `tests/generality-proofs-step.test.ts` and `tests/vitest-projects.test.ts`; the suites `packages/front` (9804 passed) and `packages/translate` (3502 passed). The full check was not repeated.
- Cheap gates → 0: `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-03b`.
- R4: no regenerated artifact listed; none changed.
- Notes, not blocking: the report's "Not covered" does not name `addDay`'s default `count`; `WallClock` also excludes a month whose first or last day is outside the range of `Date` (April of -271821, September of 275760), which the report describes only as "not in a gap".
