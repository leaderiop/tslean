---
id: T-P6-32
title: "A pure `Date` (and the `Intl` members @formkit/tempo uses) library model: time-value arithmetic over a modelled time value, host-dependent reads behind explicit realm assumptions, no facade added to raise TSL-C3"
phase: P6
lane: lean
status: done
owner: wf77-impl-T-P6-32
claimed_at: 2026-12-15T15:58Z
size: L
priority: normal
depends_on: [T-P6-01b]
human_gate: null
touches:
  - "packages/tsir/src/builtins/es/date-regexp.ts"
  - "packages/tsir/src/builtins/es/intl.ts"
  - "packages/tsir/src/builtins/es/index.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/date-intl-model.test.ts"
  - "packages/front/test/fixtures/date-intl-model/**"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/translate/src/**"
  - "packages/translate/test/date-intl-model.test.ts"
  - "packages/translate/test/fixtures/date-intl-model/**"
  - "lean/TsLean/Lib/**"
  - "lean/TsLean/Tests/**"
  - "scripts/grids/date.mjs"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
  - "packages/tsir/test/fixtures/mutation-catalogue/**"
  - "packages/tsir/src/builtins/forms.ts"
  - "lean/TsLean.lean"
  - "lean/TsLean/Tests.lean"
  - "spec/components/006-jsnum-semantics.md"
  - "packages/translate/test/constant-calls-function.test.ts"
  - "packages/translate/test/fixtures/constant-calls-function/library-impure/input.ts"
  - "packages/cli/test/smt-differential.test.ts"
kpis: [TSL-C3, TSL-S3]
adrs: [ADR-EL-001, ADR-EL-008]
evidence: []
ccr: CCR-EL-311
---

# T-P6-32 — `Date`/`Intl` library model for @formkit/tempo

> **Status:** `done` · **Size:** L · **Lane:** lean (+ front catalogue, translate) · **Priority:** normal
> **Depends on:** [T-P6-01b](T-P6-01b-generality-readmission.md) (@formkit/tempo vendored)
> **Filed by:** wf17-plan-H14 (H-14 plan change 11). @formkit/tempo (D-13's date-kind library) is built on `new Date(…)`, the `Date` getters and setters, and `Intl.DateTimeFormat`; the panel measured `TSL-E205` on `new Date` and `TSL-E213` on the `Intl` callees.
> **Unblocks:** [T-P6-03b](T-P6-03b-generality-proofs-b.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

A `Date` value is modelled as its time value (ECMA-262 §21.4.1: an integral number of milliseconds since the epoch, or NaN), the `Date` constructor forms and members tempo's pre-registered core uses (`monthDays`, `yearDays`, `sameDay`, `addDay`, `diffDays`, `dayOfYear`, `date`; D-13 §6) translate to Lean functions over it with Node-checked grids, and every read that depends on the host (local time zone offset, `Intl` locale data) is either refused or rests on a named realm assumption that every report states.

## Why

H-14 open risk: tempo depends on `Date` and `Intl` (host time zone, ICU), so the date kind may measure host-object modelling more than arithmetic. The model must stay honest: realm assumptions explicit, and **no facade added only to raise TSL-C3** (H-14 plan change 11).

## Read first

- ECMA-262 §21.4.1 (time values, `MakeDay`, `MakeDate`, `LocalTime`, `UTC`), §21.4.2-4
- `packages/tsir/src/builtins/es/date-regexp.ts` (the catalogue rows: no facade row today), D-03 (built-in rows)
- spec 007 §10 (realm assumptions; H-12 is the precedent for adding one: it was an owner gate)
- the tempo sources and tests (`src/*.ts`, `src/__tests__/*.spec.ts`) at the pin T-P6-01b vendors

## Deliverables

- a Lean time-value model (UTC arithmetic: `MakeDay`/`MakeDate`/`Day`/`TimeWithinDay`, year/month/day decomposition) with `#guard`s against Node
- catalogue rows and translator emissions for the members on tempo's core path; every other `Date`/`Intl` member stays refused with its code
- a decision note in the handoff on local time: either (i) refuse every local-time read (`getDate`, `getMonth`, `setDate`, … in local time) and keep only UTC members, or (ii) model local time behind a realm assumption ("the host time zone is fixed for a run, and its offset function is the one the oracle reports"); option (ii) **adds a realm assumption, which is an owner decision**: propose it in DECISIONS-NEEDED (PROTOCOL §10) and do not land it before it is resolved
- the regenerated generality census

## Instructions

1. Measure tempo's core path first (`ts-lean extract` on the vendored tree after T-P6-29) and list, per core function, the `Date`/`Intl` members it reaches.
2. Model only those members. A member reached only outside the core stays refused.
3. `Intl.DateTimeFormat` (locale data) is host data: refuse it unless the owner accepts a realm assumption for it too.

## Acceptance criteria

- [x] the modelled members agree with Node on a grid (UTC dates around month ends, leap years, the epoch, year 0 and negative years, NaN dates) — `pnpm vitest run <the grid test>` → exit 0, and the Lean `#guard`s build (`~/.elan/bin/lake build TsLean`)
- [x] `node scripts/check-lean-axioms.mjs TsLean` → exit 0
- [x] the handoff lists every tempo core function and whether it now extracts, with the remaining refusals and their codes
- [x] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0, with a CCR reserved at claim (PROTOCOL §8)
- [x] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- `Date` is mutable (`setDate` mutates the receiver): the ownership rules apply as for any mutable record; a `Date` shared between two names is an alias.
- `new Date()` and `Date.now()` read the clock: refuse them (non-deterministic), never model them.
- Time values beyond ±8.64e15 ms are NaN (§21.4.1.31 TimeClip): the model must agree.

## Out of scope

- `Temporal`; `Date.parse` of non-ISO strings (implementation-defined)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/date-intl-model.test.ts`, `packages/front/test/fixtures/date-intl-model/**`, `packages/front/test/lower-expr.test.ts`; `packages/translate/test/**` → `packages/translate/test/date-intl-model.test.ts`, `packages/translate/test/fixtures/date-intl-model/**`

### 2026-12-01 · orchestrator · touches amended
- §6.3: added `packages/tsir/test/fixtures/mutation-catalogue/**`. T-P2-63's catalogue golden pins every built-in row; a catalogue change regenerates it with `TSL_UPDATE_CATALOGUE_GOLDEN=1 npx vitest run packages/tsir/test/mutation-catalogue.test.ts` (byte-stable).

### 2026-12-15 · wf77-impl-T-P6-32 · claimed → in-progress (touches amended, PROTOCOL §6.3)
- Claimed from main (499ec0219, CCR-EL-311 reserved); the claim commit adds T-P6-32 to T-BLT-EXIT's depends_on (D-01 V10: T-BLT-EXIT touches the catalogue golden), as the T-P6-07/T-P6-17/T-P6-03a claims did.
- touches +`packages/tsir/src/builtins/forms.ts`: a modelled member is a call form, and every form id is declared there (`FORM_IDS`, the `CallForm` table); T-P0-78, T-P6-07 and T-P6-17 touched it for the same reason. +`lean/TsLean.lean`, +`lean/TsLean/Tests.lean`: the append-only import blocks (PROTOCOL §8) that make `lake build TsLean` / `TsLean.Tests` build the new `TsLean.Lib.Date` and its grid. No claimed, in-progress or review task touches any of the three (§3 rule 4 checked against the six active P2 mutation-survey tasks).
- touches +`spec/components/006-jsnum-semantics.md` (§6.3, during the implementer's §7(a) full run): check-step 83 (`check-builtin-ids`, rule (b)) requires every `FormId` to be named in EL-COMP-006 §4, EL-COMP-012 §6, EL-COMP-014 §6.3 or EL-COMP-015; `Date.UTC` is numeric, so §4 of EL-COMP-006 names it (revision 1.5, CCR-EL-311). No active task touches the file.
- touches +`packages/translate/test/constant-calls-function.test.ts`, +`packages/translate/test/fixtures/constant-calls-function/library-impure/input.ts`, +`packages/cli/test/smt-differential.test.ts` (§6.3, found by the implementer's second §7(a) full run): both tests pinned `Date.now()` as an opaque external (a TSL-E502 constant `STAMP`/`PP` naming `es/DateConstructor#now`; an SMT `unknown` verdict for `dateUse`). `Date.now()` is now refused at extraction (TSL-E214), so: `stamp`/`STAMP` are asserted absent from the translator's outcomes (front-refused), the mutual-recursion row `PP` keeps its cycle walk with `Math.random()` in `ping`, and `dateUse` leaves the SMT fixture (it has no verdict to pin). No active task touches the three files.

### 2026-12-15T19:10Z · wf77-impl-T-P6-32 · in-progress → review
- Did (option (i) of the Deliverables; option (ii) proposed as owner gate H-17, plan commit `793ec4971` on main, PROTOCOL §10):
  - `lean/TsLean/Lib/Date.lean` (`TsLean.JsDate`): the UTC time-value model of ECMA-262 §21.4.1 over `Int`: `day`, `timeWithinDay`, `daysInYear`, `dayFromYear`, `timeFromYear`, `yearFromTime` (400-year-era decomposition), `inLeapYear`, `dayWithinYear`, `monthStart`, `monthFromTime`, `dateFromTime`, `weekDay`, `hour/min/sec/msFromTime`, `makeFullYear`, `makeTime`, `makeDay`, `makeDate`, `timeClip`, and `utc` (`Date.UTC`, §21.4.3.4). NaN/infinite argument → `nan`; `frac` argument → `nonIntegral`; the RESULT of a `MakeTime`/`MakeDay`/`MakeDate` double operation outside the safe range → `unsafeNumber` (operands are exact integral Numbers and the operations are correctly rounded, so only results are checked); year/month outside V8's `MakeDay` range (|y| ≤ 10^6, |m| ≤ 10^7, engine-defined per §21.4.1.28 step 7) → `unsupported`.
  - `scripts/grids/date.mjs` → `lean/TsLean/Tests/GridDate.lean` (1788 `#guard`s, Node-derived): the decomposition of 61 time values (epoch ±, month ends, Feb 29 of 2000/2024/1600/2400, 1900/2100, year 0, negative years down to -271821, both TimeClip ends) against the UTC getters; `dayFromYear`/`daysInYear` against `setUTCFullYear`; `JsDate.utc` against `Date.UTC` with 1 to 7 arguments (defaults checked), MakeFullYear 0..99, carried months/dates, NaN dates, every failure kind justified on the JS side with BigInt.
  - Call form `Date.UTC` (`packages/tsir/src/builtins/forms.ts` FORM_IDS + CallForm, 1..7 plain-number args; catalogue row in `es/date-regexp.ts`; FACADE row `TsLean.JsDate.utc` with the absent arguments filled: month 0, date 1, time fields 0). Catalogue golden regenerated (`TSL_UPDATE_CATALOGUE_GOLDEN=1 npx vitest run packages/tsir/test/mutation-catalogue.test.ts`).
  - `Date.now()` and `Date.parse(s)` were OPAQUE EXTERNALS (an external is one fixed function of its arguments: `Date.now() - Date.now()` was `0` in Lean; the task's Pitfall says refuse them): now refused `TSL-E214`, located, by resolved origin (`packages/front/src/lower/expr.ts`, `DATE_HOST_STATICS`). Aliases (`const D = Date`, `Date["now"]`, `Date()`) were already refused `TSL-E213`.
  - Spec: EL-COMP-006 rev 1.5 §4 names `Date.UTC` (check-step 83 rule (b)), EL-COMP-008 rev 1.79 (`TSL-E214` trigger, no new code), EL-COMP-016 rev 1.13 (`CallExpression` row), register entry CCR-EL-311 (spec/README rev 1.311).
- Decision note on local time (Deliverable 3): option **(i)** is what landed: every local-time read (`getDate`, `getMonth`, `getFullYear`, `setDate`, `setMonth`, `getTimezoneOffset`, …) and every `Date` object stays refused. Option (ii) needs a realm assumption, an owner decision: H-17 proposes it (A: fixed host time zone, offset function as the oracle reports; B: a `Date`-typed value is an ordinary Date with the intrinsic prototype), recommending a model PARAMETRIC in the offset function. `Intl.DateTimeFormat` (locale data) stays refused (`TSL-E205`); no `Intl` member is on tempo's core path, so `es/intl.ts` and `es/index.ts` are unchanged.
- tempo core path (measured: `pnpm ts-lean extract --json --project fixtures/generality/tempo@e80e7f2/tsconfig.ts-lean.json`, at the claim and again on the branch; D-13 §6 core and its callees), Date/Intl members reached and the outcome now:
  - `monthDays` — refused `TSL-E123` (param `undefined | null | string | Date`); reaches `monthEnd` → `getDate`/`setDate`/`setMonth`/`getMonth` (local, `setDate` mutates the receiver).
  - `yearDays` — refused `TSL-E123`; reaches `Date.UTC` (now modelled) and `getFullYear` (local).
  - `sameDay` — refused `TSL-E230` (overload set); reaches `getDate`/`getMonth`/`getFullYear` (local).
  - `addDay` — refused `TSL-E123`; reaches `getDate`/`setDate` (local, mutating).
  - `diffDays` — refused `TSL-E230` (overload set); reaches `getTimezoneOffset` (host time zone), unary `+` on a `Date` (`valueOf`, the time value) and `diffRound`.
  - `dayOfYear` — refused `TSL-E123`; reaches `Date.UTC` (now modelled), `getFullYear`/`getMonth`/`getDate` (local).
  - `date` — refused `TSL-E123`; reaches `new Date()` (clock: refused), `new Date(d)` (a `Date` object: `TSL-E205`), `fromISO` → `new Date(str)` (host time zone for an offset-less string), `setTime`/`getTime`.
  - callees: `monthEnd` `TSL-E123`, `diffRound` `TSL-E213` (`Math[method]`), `fromISO` `TSL-E305`, `iso8601` `TSL-E305`. None extracts before or after this task: no core function changes outcome, so no facade raises TSL-C3 (H-14 plan change 11). A `Date`-typed parameter itself is refused `TSL-E230` (the lib `Date` interface's overloaded members); `packages/front/test/date-intl-model.test.ts` pins that it stays refused.
- Acceptance:
  - grid vs Node: `npx vitest run packages/translate/test/date-intl-model.test.ts` → exit 0, 3 passed (the translated fixture `utc1/utc3/utc7/epoch/lastOf1999/yearDays/dayOfYear` through the real Lean compiler, 300+ rows vs fresh Node runs, labelled failure rows, a control guard rejected); `node scripts/gen-lean-grids.mjs --check` → exit 0 (GridDate 1788 guards up to date); `~/.elan/bin/lake build TsLean` → success (24 jobs); `lake build TsLean.Tests` → success (44 jobs: every GridDate guard holds).
  - `node scripts/check-lean-axioms.mjs TsLean` → exit 0 (clean).
  - tempo core list: above.
  - census: `node scripts/tsl-census.mjs --corpus generality` → exit 0, output byte-identical (tempo's core is refused before any Date member); `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; check-step 88 ok in full run 2.
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (5 registries, 261 links, 307 CCRs cited); CCR-EL-311 reserved at claim.
  - `pnpm check` exits 0: deferred to §9 step 5 (reviewer).
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 710 tasks valid (tracker staleness warnings only, by design on a branch); `node scripts/check-builtin-ids.mjs` → ok; `npx vitest run packages/tsir/test/mutation-catalogue.test.ts tests/vitest-projects.test.ts packages/translate/test/date-intl-model.test.ts packages/front/test/date-intl-model.test.ts packages/translate/test/facade.test.ts` → 5 files, 68 passed. Grid generator run twice → byte-identical (`--check` 0 after a second `gen-lean-grids.mjs date`).
- §7 exception (a) (the diff touches `scripts/grids/date.mjs`): implementer full runs, 2 of 2:
  - run 1 (load 8.9): FAILED only at check-step 83 (`Date.UTC` named in no spec section rule (b) reads); fixed by EL-COMP-006 §4 (touches amended); the run aborted there, so 84-90 and vitest did not run.
  - run 2 (load ~15): every one of the 96 non-vitest steps ok (incl. 49-lean-grids, 50, 51, 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 75, 76, 83, 88, 89, 90); vitest: 16652 tests, the 3 known `evaluate-decision.differential` failures plus 4 unexpected: (1) `packages/translate/test/constant-calls-function.test.ts` (STAMP/PP pinned `Date.now` as an E502 external) and (2,3) `packages/cli/test/smt-differential.test.ts` `dateUse` + coverage (pinned `Date.now` as an SMT `unknown`): both follow the new refusal (touches amended, commit `f193941ee`); (4) `tests/mutation-runner.test.ts > jobProblem and parseJobs` asserts the COMMITTED spool `.plan/mutation-jobs.json` is empty, and main's holds 9 jobs (plan(jobs) commits): it fails on main the same way, re-run alone → still fails (load 9.93 9.65 11.08); not this diff (the branch does not touch the spool). baseline-only after the fix: no (item 4 is a main-state failure outside the baseline list, for the train/reviewer to record).
- Pre-review gate after the fix (whole suites of the touched packages): `npx vitest run packages/translate` → 182 files, 3212 passed; `npx vitest run packages/cli` → 35 files, 885 passed; `packages/tsir` → 32 files, 2068 passed (before run 2; tsir unchanged since); `packages/front` → in full run 2's vitest, no front failure (front unchanged since); check-steps: all ≥ 49 ok in full run 2 (nothing they read changed after it).
- Implementer mutations (`mutation → killing test`):
  - Lean (`lake build TsLean.Tests.GridDate`, killed = a GridDate `#guard` fails, no compile error): dayInRange guard removed → 6 guards; `checked` always passes → 10; non-finite→NaN removed → 12; MakeFullYear removed → 100; TimeClip removed → 79; TimeClip bound off by one → 7; `frac` → `nan` → 10; leap day ignored → 100; Jan/Feb year carry dropped → 100; WeekDay epoch → 57; `Day` truncating division → 46; month range dropped → 2; month carry dropped → 100; MakeDay `date - 1` dropped → 100; DaysInYear century rule → 92; `day × msPerDay` unchecked → 1; `h × msPerHour` unchecked → 1; `min × msPerMinute` unchecked → 1; `s × msPerSecond` unchecked → 1; `hh + mm` unchecked → 1; `t1 + ss` unchecked → 1; `t2 + ms` unchecked → 1; `day × msPerDay + time` unchecked → 1; year range lower bound → 1; MakeFullYear 99 edge → 65; month boundary `<` → `≤` → 12; DateFromTime `+ 1` dropped → 57.
  - Equivalent survivors (justified): the checks of `ym = y + floor(m/12)` and of `first = DayFromYear(ym) + monthStart` (bounded by `dayInRange`: |ym| ≤ 1833334, |first| < 7·10^8, always safe), and of `first + dt` / `d - 1` (an unsafe value there makes `d × msPerDay`, checked, unsafe: the failure is `unsafeNumber` either way). Kept for one-to-one fidelity with the spec's double operations.
  - TS (vitest): `Date.UTC` accepts any argument → front `date-intl-model` (utcMaybe stays external; form judgement); `args.min` 1→0 and `args.max` 7→8 → front form-judgement test; FACADE date default 1→0 and hour default 0→1 → translate `date-intl-model` (emission regex and the Node-vs-Lean rows); host refusal removed, placement `static`→`instance`, `parse` entry dropped → front `Date.now()/Date.parse(s)` test; catalogue row without the form → `builtins-forms.test.ts` (no FormId unreachable) and front form test.
- Open / for the owner and the reviewer:
  - H-17 (Open) decides whether tempo's local-time members can be modelled; T-P6-03b's tempo properties all read local fields.
  - `Math.random()` is still an opaque external, so `Math.random() === Math.random()` is provable in Lean (the same defect `Date.now` had); outside this task's touches (Math area): recommend filing a task to refuse it like `Date.now`.
  - `model-run.ts` (module-constant reference run) has no `Date.UTC` row: a constant initialised by `Date.UTC(…)` is `undecided` → refused (conservative).

### 2026-12-15T20:05Z · wf77-rev-T-P6-32 · review → done (approved, train: solo)
- Solo exception: the diff touches `scripts/grids/date.mjs` (§7 exception (a), `scripts/**`), so the reviewer ran the full gate once and merges alone (§9 step 5); not boarded on a train.
- §9.1 read: diff (25 files) vs Deliverables / Out of scope / Pitfalls: option (i) landed (UTC only, `Date.UTC` the one modelled member; every `Date` object, local-time member and `Intl` stays refused; `Date.now()`/`Date.parse` refused per the Pitfall). Every changed path is in `touches` (the `vitest.config.ts` hunk is a `SPAWNING_TESTS` entry only, §8). Tracker diff vs main empty. Deviations judged: the §6.3 amendments (forms.ts, import blocks, EL-COMP-006, the two tests that pinned `Date.now` as an external) are each required by a gate or by the new refusal, reproduced; the H-17 filing was correct per §10.
- D-17 (plan commit `64d0dc0d8`, after this task went to review) resolved H-17 (option (a), amended: realm.7 Date objects and realm.8 time zone) and H-18 (option (a): each clock read is a fresh unconstrained host read). Per D-17 §12 this task finishes under option (i) and lands neither assumption; the follow-on work is T-P6-52 (realm.7), T-P6-53 (§4a Date setters on a local), T-P6-54 (parametric Zone, realm.8), T-P6-55 (§21.4.1.32 parse), T-P6-56 (`x?: T | null`), T-P6-57 (`string | Date`), T-P6-58 (`Math[method]`), T-P6-59 (realm-reliance census column), T-P6-60 (clock reads per H-18, which supersedes this task's `Date.now()` refusal for follow-on work).
- §9.2 acceptance, re-run in the worktree:
  - `node scripts/gen-lean-grids.mjs --check` → exit 0 (GridDate 1788 guards up to date); `node scripts/gen-lean-grids.mjs date` re-run → byte-identical (git status clean).
  - `~/.elan/bin/lake build TsLean` → success (24 jobs); `lake build TsLean.Tests` → success (44 jobs).
  - `npx vitest run packages/translate/test/date-intl-model.test.ts packages/front/test/date-intl-model.test.ts packages/tsir/test/mutation-catalogue.test.ts tests/vitest-projects.test.ts packages/translate/test/constant-calls-function.test.ts` → 5 files, 94 passed.
  - `node scripts/check-lean-axioms.mjs TsLean` → exit 0 (clean).
  - tempo core: `pnpm ts-lean extract --json --project fixtures/generality/tempo@e80e7f2/tsconfig.ts-lean.json` → monthDays E123, yearDays E123, sameDay E230, addDay E123, diffDays E230, dayOfYear E123, date E123, monthEnd E123, diffRound E213, fromISO E305, iso8601 E305: matches the implementer's list.
  - `node scripts/tsl-census.mjs --corpus generality` → exit 0, byte-identical; `--check` → exit 0.
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (5 registries, 261 links, 307 CCRs).
- §9.3 reviewer mutations (independent; Lean ones by `lake build TsLean.Tests.GridDate`, file restored after each):
  - Lean, all killed by GridDate `#guard`s: makeDay leap test on `y` instead of `ym` → 88 failing guards; `Int.fmod m 12` → `Int.tmod` → 102; dayInRange year upper 10^6 → 999999 → 2; month upper 10^7 → 9999999 → 2; dayFromYear `y - 1601` → `y - 1600` → 102; yearOfDay `mp < 10` → `mp < 11` → 53; non-finite argument → `unsupported` instead of NaN → 13; TimeClip upper `<` → `≤` → 5; hourFromTime `fdiv` → `tdiv` → 9; monthStart August 212 → 213 → 2.
  - TS, all killed: refusal owner `"Date"` → `"DateConstructor"` → front `date-intl-model` (`Date.now()`/`Date.parse` test); form `accepts` `every` → `some` → front form-judgement + `utcMaybe` tests; FACADE `monadic: true` → `false` → translate `date-intl-model` (2 tests); FACADE ignores the call's arguments → translate (2); FACADE month default 0 → 1 → translate (2); catalogue row `forms: []` → front + translate (4).
  - Survivors: none.
- Throwaway probes (front, `ts-lean extract`): `globalThis.Date.now()`, `Date.now?.()`, `Date.now() - Date.now()` → TSL-E214; `(Date.now)()`, `Date["UTC"](y)`, `const {now} = Date`, `[1,2].map(Date.now)`, `Reflect.apply(Date.now, …)`, `const f = Date.UTC; f(y)`, returning `Date.now` → TSL-E213; `Date.now.call`/`Date.UTC.call`/`.apply` → TSL-E313; `Date.UTC(...xs)` → TSL-E214 (spread). Module constant `Date.UTC(2020, 1, 1)` → extracted, then translator TSL-E502 (no reference-run row; conservative, as the handoff says).
- §9.4 cheap gates (rebased tree): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 719 tasks valid (2 stale-tracker warnings, by design on a branch); `node scripts/check-builtin-ids.mjs` → ok.
- §9.5: rebased onto main `f92f7eed4` (11 plan-only commits: `.plan/**`, `.tasks/decisions/**`, trackers, `.plan/mutation-jobs.json`; clean). R4: the only listed regenerated artifact is the generality census: re-run → byte-identical. Full gate `pnpm check` once (detached, load 11-17): all 97 steps ok except vitest: 16651 tests, the 3 known `evaluate-decision.differential` failures plus 1: `tests/mutation-runner.test.ts > … > jobProblem and parseJobs` (asserts the committed spool `.plan/mutation-jobs.json` is empty; main's holds 9 jobs). Re-run alone (load 12.34 14.79 15.01) → still fails; the spool is byte-identical to main's and this diff touches neither it nor the test: a main-state failure (the same one T-P6-13 recorded), not this task's. baseline-only: no (that one main-state failure, explained, outside this diff).
- Notes (non-blocking): in `packages/tsir/src/builtins/forms.ts` the `Date.UTC` entry sits between the `Error.new` comment and the `Error.new` entry, so the `Error.new` comment now reads as the head of `Date.UTC`'s; worth moving in a later touch of the file. `performance.now()` (DOM lib) is still an opaque external, the same clock defect as `Date.now()` and `Math.random()`: for T-P6-60 / a follow-up filing.
