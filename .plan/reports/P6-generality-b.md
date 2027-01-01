# P6 generality library B: @formkit/tempo, proven properties (T-P6-03b)

> **Task:** [T-P6-03b](../phases/P6-generality/tasks/T-P6-03b-generality-proofs-b.md) · **Library:** @formkit/tempo, `formkit/tempo@e80e7f2` (D-13, H-14; vendored at `fixtures/generality/tempo@e80e7f2`) · **Date:** 2026-12-24 · **Proofs:** [`TempoProofs.lean`](../../proof/TsLeanProofs/Generality/B/TempoProofs.lean), [`TempoProofs/Calendar.lean`](../../proof/TsLeanProofs/Generality/B/TempoProofs/Calendar.lean)

All four properties D-13 §6 registered for the library are proven, for every time zone. Property 2 is false in five local years, one of them because of a defect of the library (below), so its theorem excludes them.

## Command

```sh
pnpm -s ts-lean verify --project fixtures/generality/tempo@e80e7f2/tsconfig.ts-lean.json \
  --proofs TempoProofs --proof-dir proof/TsLeanProofs/Generality/B \
  --report .tmp/tempo/report.json --gate
```

Exit 0, verdict `pass`: `build: pass`, `audit: pass — check-lean-axioms TsLeanProject TempoProofs: clean`, `theorems: pass — 82 theorems in TempoProofs, 82 PROVEN (83 and 83 since T-P6-852), 0 UNPROVEN; kernel replay of 1011 declarations ok`. Most of the 82 are lemmas; the properties are the theorems of the table below. Two runs give the same `report.json` byte for byte. The report is not committed; check-step 89 re-runs the command (row `B`).

## Extraction of the D-13 §6 core

Measured before any proof, with the same command without `--proofs` (exit 0; 220 of 285 declarations extracted, TSL-C3 69/148 = 46.62 %):

| Declaration | Extraction | Translation | Lean build |
| --- | --- | --- | --- |
| `date`, `monthDays`, `yearDays`, `sameDay`, `addDay`, `diffDays`, `dayOfYear` | extracted | translated | built |
| `monthEnd`, `diffRound` (called by them) | extracted | translated | built |

None is refused. The fixture is unchanged and no facade was added.

## Proven properties

`d`, `e` are `Date` objects, `z` any lawful `Zone`, and every clock is allowed. Axioms: `propext`, `Quot.sound`, `Classical.choice`.

| D-13 §6, upstream test | Theorem (`TempoProofs.`) | Statement | Premises about instants |
| --- | --- | --- | --- |
| 1. `monthDays.spec.ts`, "gets the correct number of Feb days on leap years" / "on non leap years" | `monthDays_february` | `monthDays(d)` is 29 in February of a leap year, 28 in February of any other | the three wall-clock times `monthEnd` sets are not in a gap |
| 1. same file, December and April rows | `monthDays_eq` | `monthDays(d)` is the length of `d`'s local month, for every month | the same |
| 2. `yearDays.spec.ts`, "can find the number of days in a year", "returns whole days in zones with DST changes at midnight or skipped days" | `yearDays_eq`, `yearDays_leap_iff` | `yearDays(d)` is 366 if `d`'s local year is a leap year (and only then), else 365 | the local year is not -271821, -1, 0, 99 or 275760 |
| 3. `sameDay.spec.ts`, "can determine two dates are the exact same" | `sameDay_refl` | `sameDay(d, d)` is true | `d` is not an invalid date |
| 3. "evaluates false for two adjacent days" | `sameDay_addDay` | `sameDay(d, addDay(d, n))` is false for every whole `n ≠ 0` (`n = 1` is the registered one) | the wall-clock time `addDay` asks for is not in a gap |
| 4. `diffDays.spec.ts`, "difference is 3 days", "counts whole days across a DST change", -28 days | `diffDays_addDay` | `diffDays(addDay(d, n), d) = n` for whole `n`, \|n\| ≤ 10^8 | the same; `addDay(d, n)` is a valid date; the two offsets have the same part below a minute |

Also proven: `sameDay_eq` (`sameDay` is equality of local calendar days), `sameDay_invalid`, `addDay_wallClock` (`addDay.spec.ts`: the result shows the same time of day `n` calendar days later), `addDay_returns` (it returns a date: no throw, no model stop), `yearDays_defects` and `diffDays_addDay_outcome`.

## Why each premise is there

No premise restricts the zone. Each is about the dates of the call.

- **Not in a gap** (`WallClock`, `DaysLater`: some instant shows that wall-clock time). This is D-13's "away from a DST change", as D-17 formalises it. The upstream inputs are midnights and daytime hours in `America/New_York`, whose gaps are at 02:00. A date just before or after a DST change, or one with the change between the two dates, satisfies it.
  - Property 4 needs it: with Pacific/Apia's skipped 30 December 2011, the emitted code gives `diffDays(addDay(d, 1), d) = 2` at noon on the 29th.
  - **Property 1 needs more than D-17 item 7 says.** D-17 names only the last wall-clock time of `monthEnd`. `monthEnd` calls three setters, and a gap at an earlier one moves the date before the next setter reads it. Evaluated in lawful zones (offsets +23 h, then -22 h for a day, then 0): with only the first of the next month in a gap, a February has 31 days; with only the first of the month in a gap, a March has 28. These zones are artificial. For February, the premise on the first of the month was not shown to be needed.
- **Valid date** (property 3): `NaN === NaN` is false, so `sameDay(d, d)` is false for an invalid `d` (`sameDay_invalid`).
- **\|n\| ≤ 10^8** (property 4): 10^8 days is the distance from the epoch to the last `Date`. Beyond it the difference in milliseconds can pass 2^53, where the model stops.
- **The same part below a minute in the two offsets** (property 4): `getTimezoneOffset` cuts an offset with seconds (local mean time, such as Amsterdam before 1937) to whole minutes, in Node and, since T-P6-852, in the model. What is cut is the same at two dates with the same offset, so property 4 holds there too. Where it differs, the difference is not a whole number of days, and the model stops at the fraction. `diffDays_addDay_outcome` states the result with no such premise: that stop, or `n`. The dates of `diffDays.spec.ts` and `addDay.spec.ts` are from 2021 on, with whole-minute offsets.
- **Five local years** (property 2): `yearDays_defects` proves the answer in each, in every zone.

| Local year | `yearDays` | Cause |
| --- | --- | --- |
| -1 | 694326 | `Date.UTC` reads the years 0 to 99 as 1900 to 1999 |
| 0 (a leap year) | 365 | the same |
| 99 | -693595 | the same |
| -271821, 275760 | NaN | one of the two year boundaries is outside the range of `Date` |

Node gives the same five answers. The first three are a defect of the library (`Date.UTC(d.getFullYear(), 0, 0)` for a year below 100). `dayOfYear` calls `Date.UTC` the same way; no property about it is claimed.

## Assumptions

Every theorem rests on `a:realm.1` to `a:realm.8`: `a:realm.7` (a value typed `Date` is a `Date` object) and `a:realm.8` (one host zone during the run). It also rests on the located entries of the functions it is about, which the report lists per theorem:

| Theorem | Located `a:realm.7.*` | Located `a:realm.8.*` | Other |
| --- | --- | --- | --- |
| `monthDays_february`, `monthDays_eq` | `monthDays.1`, `monthEnd.1` to `.4` | `monthDays.1`, `monthEnd.1` to `.4` | |
| `yearDays_eq`, `yearDays_leap_iff` | `yearDays.1`, `.2` | `yearDays.1`, `.2` | |
| `sameDay_refl` | `sameDay.1` to `.6` | `sameDay.1` to `.6` | |
| `sameDay_addDay` | `sameDay.1` to `.6`, `addDay.1`, `.2` | `sameDay.1` to `.6`, `addDay.1`, `.2` | |
| `diffDays_addDay` | `diffDays.1` to `.4`, `addDay.1`, `.2` | `diffDays.1`, `.2`, `addDay.1`, `.2` | `a:trust-7`, `a:cast.1@src/diffRound.ts` |
| all, through `date()` | `date.1`, `fromISO.1`, `.2` | `fromISO.1` | `a:nonNull.1`, `a:nonNull.2@src/date.ts` |

The entries of `fromISO` come from the branch of `date()` for strings. The inputs here are `Date` objects, which never take it (`date_object`), and they read no clock.

## Evidence besides the proofs

- **DRT (`TESTED`): not applicable today.** `ts-lean drt` runs the repository corpus only, and seven of the eight core functions have an input or result with no `tsl-value/0` encoding (a `Date`, or an option whose `none` is `null`; EL-COMP-009 §1). Only `diffRound` has one. No claim here is `TESTED`.
- **SMT (`BOUNDED`): none.** `ts-lean analyze --project` on the library: 57 functions, 57 `unknown`, 0 `BOUNDED`, 0 `REFUTED`.
- **A direct comparison with Node** (a scratch program, not a gate and not a claim level): the emitted `monthDays`, `yearDays`, `sameDay`, `addDay`, `diffDays` and `diffDays(addDay(d, n), d)`, compiled, against the TypeScript of the fixture on seeded `Date` inputs in the nine zones of the DRT matrix (Node v26.13.0). 108,000 cases: 98,044 agree, 9,956 stop in the model, 0 differ. Every stop is in `diffDays`: 5,610 for two dates that are not a whole number of days apart (a fraction rounded by `Math.trunc`), which no theorem here covers, and 4,346 for a date whose offset has seconds, the stop `diffDays_addDay_outcome` states.
- **Sensitivity.** Eleven mutants of the source (`monthEnd`, `yearDays`, `sameDay`, `addDay`, `diffDays`, `diffRound`) each fail the build of the proofs; an unmutated copy passes. Seven changes to the statements (a premise dropped, a result changed) each fail at the changed theorem. The list is in the task's handoff.

## Not covered

- String inputs, and the calls with no argument that read the clock.
- `diffDays` of dates that are not a whole number of days apart, and the other rounding methods.
- `dayOfYear`: in the core, but D-13 §6 registers no property for it.
