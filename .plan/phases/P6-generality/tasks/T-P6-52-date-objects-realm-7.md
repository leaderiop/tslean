---
id: T-P6-52
title: "Date objects under realm.7: `new Date(t)`, `new Date(d)`, the UTC members, `setTime`, number-hint coercion and NaN time values over a modelled time-value cell, with located `a:realm.7` reliances"
phase: P6
lane: translate
status: in-progress
owner: wf109-impl-T-P6-52
claimed_at: 2026-12-18T01:45Z
size: L
priority: normal
depends_on: [T-P6-32]
human_gate: null
touches:
  - "packages/tsir/src/builtins/es/date-regexp.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/es/index.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/**"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/ownership/realm.ts"
  - "packages/front/src/extract.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/oracle.ts"
  - "lean/TsLean/Lib/Date.lean"
  - "lean/TsLean/Tests/GridDateObjects.lean"
  - "lean/TsLean/Tests.lean"
  - "packages/front/test/date-objects.test.ts"
  - "packages/front/test/fixtures/date-objects/**"
  - "packages/translate/test/date-objects.test.ts"
  - "packages/translate/test/fixtures/date-objects/**"
  - "scripts/grids/date.mjs"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/013-tsl-report.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/behaviors/004-tier1-ownership.md"
  - "spec/README.md"
  - "packages/cli/test/verify.test.ts"
  - ".reports/tsl/census/generality/**"
  - "scripts/grids/date-objects.mjs"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - "features/step-definitions/ExtractSteps.ts"
  - "features/ts_lean_extract.feature"
  - "packages/front/test/ownership-realm.test.ts"
  - "packages/front/test/mutation-ownership-params-realm.test.ts"
  - "packages/front/test/ownership-integration.test.ts"
  - "spec/components/006-jsnum-semantics.md"
  - "packages/front/test/date-intl-model.test.ts"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/test/rest-migration.test.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/fixtures/unknown-inspection/refused.ts"
hub_exclusive: []
kpis: [TSL-C3, TSL-S3]
adrs: [ADR-EL-001, ADR-EL-005, ADR-EL-008]
evidence: []
ccr: CCR-EL-312
---

# T-P6-52 — Date objects under realm.7

> **Status:** `todo` · **Size:** L · **Lane:** translate (+ front, lean) · **Priority:** normal
> **Depends on:** [T-P6-32](T-P6-32-date-intl-model.md) (the UTC time-value arithmetic, `lean/TsLean/Lib/Date.lean`, and its Node grid)
> **Filed by:** D-17 (H-17 resolved, option (a) amended, owner-delegated agent panel wf_33cfb128-c40, 2026-12-15).
> **Unblocks:** [T-P6-53](T-P6-53-date-setters-on-a-local-receiver.md), [T-P6-54](T-P6-54-local-time-parametric-zone-realm-8.md), [T-P6-57](T-P6-57-string-or-date-instanceof-union.md), [T-P6-60](T-P6-60-clock-reads-per-h18.md), [T-P6-03b](T-P6-03b-generality-proofs-b.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

A value typed `Date` (by origin, the ES-lib `Date`, ADR-EL-005) is modelled as a mutable cell holding a time value (a `JsNum`, possibly NaN), and the forms that read no host time zone translate with Node-checked grids: `new Date(t)`, `new Date(d)` (a read of `d`'s [[DateValue]] slot, ECMA-262 §21.4.2.1), `getTime`/`valueOf`/unary `+` (number hint), `getUTC*`, `setUTC*`, `setTime`. Spec 007 §10 gains the seventh realm assumption, realm.7, under CCR-EL-312.

## Why

H-17 / [D-17](../../../../.tasks/decisions/D-17-date-realm-assumptions.md): tempo's core takes and returns `Date` objects and copies them with `new Date(d)`. Without realm.7 no `Date` crosses a function boundary. B lands first, so it is realm.7 (the time zone, realm.8, is T-P6-54).

## Read first

- D-17 (the binding conditions), the H-17 row and its resolution-log row in `.plan/DECISIONS-NEEDED.md`
- spec 007 §10 (realm assumptions; realm.6 and H-12 are the precedent), §6 and T-P3-15 (non-record flows into a declared shape are refused)
- ECMA-262 §21.4.1.31 (TimeClip), §21.4.2.1 (the `Date` constructor), §21.4.4 (prototype members), §7.1.1 (ToPrimitive, hints)
- T-P6-32's handoff and `lean/TsLean/Lib/Date.lean`

## Spec text (verbatim; lands under CCR-EL-312)

Add to the verbatim block of spec 007 §10, as the seventh assumption:

> a value typed `Date` is an object with a [[DateValue]] internal slot whose prototype chain includes this realm's %Date.prototype% (`instanceof Date` holds)

Method identity comes from realm.1 ("builtins unmodified") and is not repeated. In the same CCR: "six" becomes "seven" and `a:realm.1`…`a:realm.6` becomes `a:realm.1`…`a:realm.7` (T-P6-54 then makes them "eight" and `a:realm.8`). Add a realm.6-style paragraph that states:

- coverage by origin only: the assumption covers types that resolve to the ES-lib `Date` (ADR-EL-005);
- inside verified code a flow into `Date` from a non-Date source (object literal, user class) is refused, as in T-P3-15;
- a method call on a `Date`-typed receiver that is not a fresh intrinsic Date in verified code (`new Date(...)`, which reads the slot directly per §21.4.2.1 and never calls overridden members) carries a located `a:realm.7.<name>.<n>`, the same way realm.6 does, so reports show where the full "members are intrinsic" reading is relied on;
- coercion: Date's `valueOf` / `[Symbol.toPrimitive]` are ES-lib declarations, so TSL-E310's user-type rule already skips them (spec 007 1.8). Only number-hint coercion is modelled (unary `+`/`-`, relational, arithmetic other than binary `+`), mapped to the time value. Default- and string-hint uses stay refused: binary `+`, `==` with a primitive, template literals, `String(d)`, `toString`/`toLocale*` (their output carries an implementation-defined zone name and format);
- the Node inputs the assumption excludes: a subclass override reached without a copy; `Object.create(Date.prototype).getTime()` (TypeError, no slot); `vm.runInNewContext('new Date(0)') instanceof Date === false` (a cross-realm Date); a Date whose prototype was changed by `setPrototypeOf`. On each, Node throws or calls user code and the model returns a value.

Update `spec/README.md` (Change History), and run check-registries, check-links and check-ccr.

## Deliverables

- catalogue rows (`date-regexp.ts`) for the members above, and the regenerated catalogue golden (`TSL_UPDATE_CATALOGUE_GOLDEN=1 npx vitest run packages/tsir/test/mutation-catalogue.test.ts`, byte-stable)
- front: the `Date` type maps to the modelled cell by origin only; non-Date flows into `Date` refused; located `a:realm.7.<name>.<n>` on every method call on a non-fresh `Date` receiver (beside `a:realm.6.<name>.<n>` in `extract.ts`/`ownership/realm.ts`); the module-wide `a:realm.7`
- Lean: the Date cell over `Date.lean`'s time value; get* on NaN gives NaN, set* on NaN keeps NaN, TimeClip after every set and every constructor; `checked` overflow fails and is never assumed valid; no axioms
- the Node grid (`scripts/grids/date.mjs`): NaN time values, TimeClip edges (±8.64e15 and one past), the epoch, negative times, and the alias test `const a = d; a.setTime(5); d.getTime()` (refused or modelled as an alias, never as a copy)
- spec 007 §10 text above (CCR-EL-312), and the matching rows of spec 004, `invariants.md` and spec 013 (realm count), and spec 008/016 where a code or coverage row changes

## Acceptance criteria

- [ ] the grid agrees with Node, including NaN, TimeClip edges and the alias row — `pnpm vitest run packages/translate/test/date-objects.test.ts` → exit 0; `~/.elan/bin/lake build TsLean` → exit 0
- [ ] `node scripts/check-lean-axioms.mjs TsLean` → exit 0
- [ ] every module carries `a:realm.1`…`a:realm.7`, and a method call on a non-fresh `Date` names a located `a:realm.7.<name>.<n>` in `report.json` — `packages/front/test/date-objects.test.ts`, `packages/cli/test/verify.test.ts`
- [ ] an object literal or user-class value flowing into `Date` is refused; `d + 1`, `` `${d}` ``, `String(d)`, `d == 0`, `d.toString()` stay refused — front tests
- [ ] the catalogue golden is regenerated and byte-stable
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [ ] the generality census is regenerated: `node scripts/tsl-census.mjs --corpus generality --check` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A `Date` is a mutable cell: aliasing must use the §2-§4 machinery, never value-copy semantics (D-17 soundness risk "Aliasing").
- realm.7 is not falsifiable by DRT (generators only produce real Dates): keep the located reliances exact, they are the trusted surface.
- Local-time members (`getDate`, `getMonth`, `getFullYear`, `setDate`, `getTimezoneOffset`, …) stay refused here: they need realm.8 (T-P6-54). `new Date()`/`Date.now()` stay `TSL-E214` here (T-P6-60, H-18). `new Date(str)` and `Date.parse` stay `TSL-E214` (T-P6-55).
- `Date` setters on a local receiver are still `TSL-E313` under §4a until T-P6-53: test setters on fresh receivers only.
- No facade to raise TSL-C3 (H-15).

## Out of scope

- Local time and the Zone (T-P6-54); the §4a setter change (T-P6-53); string parsing (T-P6-55); clock reads (T-P6-60); `Intl` (stays refused, no assumption).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-15T21:48Z · orchestrator (plan editor, D-19) · todo → todo (re-filed, D-19)
- Re-filed by [D-19](../../../../.tasks/decisions/D-19-touch-granularity-and-hubs.md) (owner-delegated panel, 2026-12-15: file-granular touches and shared hubs): `touches` set to the file-granular list of PROTOCOL §5.1. Reason (judge): Follows T-P6-32's precedent: `date-regexp.ts`, `forms.ts` (missing from today's list), `front/lower/expr.ts`, `facade.ts`, `Lib/Date.lean` and a grid test. Adds the Date cell type (`translate/types.ts`, `front/types.ts`), number-hint operators (`translate/expr.ts`) and DRT encoding (`codec.ts`, `oracle.ts`). The globs `translate/src/**`, `lean/TsLean/Lib/**` and `Tests/**` become these files plus the append-only `Tests.lean`. It holds 5 hubs, so it is scheduled when they have free slots.
