---
id: T-P6-32
title: "A pure `Date` (and the `Intl` members @formkit/tempo uses) library model: time-value arithmetic over a modelled time value, host-dependent reads behind explicit realm assumptions, no facade added to raise TSL-C3"
phase: P6
lane: lean
status: in-progress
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

> **Status:** `todo` · **Size:** L · **Lane:** lean (+ front catalogue, translate) · **Priority:** normal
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

- [ ] the modelled members agree with Node on a grid (UTC dates around month ends, leap years, the epoch, year 0 and negative years, NaN dates) — `pnpm vitest run <the grid test>` → exit 0, and the Lean `#guard`s build (`~/.elan/bin/lake build TsLean`)
- [ ] `node scripts/check-lean-axioms.mjs TsLean` → exit 0
- [ ] the handoff lists every tempo core function and whether it now extracts, with the remaining refusals and their codes
- [ ] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0, with a CCR reserved at claim (PROTOCOL §8)
- [ ] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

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

