---
id: T-P6-52
title: "Date objects under realm.7: `new Date(t)`, `new Date(d)`, the UTC members, `setTime`, number-hint coercion and NaN time values over a modelled time-value cell, with located `a:realm.7` reliances"
phase: P6
lane: translate
status: done
owner: wf111-impl-T-P6-52
claimed_at: 2026-12-18T01:45Z
size: L
priority: normal
depends_on: [T-P6-32, T-P5-12]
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
  - ".reports/tsl/drt/pr.json"
  - "spec/invariants.md"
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

- [x] the grid agrees with Node, including NaN, TimeClip edges and the alias row — `pnpm vitest run packages/translate/test/date-objects.test.ts` → exit 0; `~/.elan/bin/lake build TsLean` → exit 0
- [x] `node scripts/check-lean-axioms.mjs TsLean` → exit 0
- [x] every module carries `a:realm.1`…`a:realm.7`, and a method call on a non-fresh `Date` names a located `a:realm.7.<name>.<n>` in `report.json` — `packages/front/test/date-objects.test.ts`, `packages/cli/test/verify.test.ts`
- [x] an object literal or user-class value flowing into `Date` is refused; `d + 1`, `` `${d}` ``, `String(d)`, `d == 0`, `d.toString()` stay refused — front tests
- [x] the catalogue golden is regenerated and byte-stable
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [x] the generality census is regenerated: `node scripts/tsl-census.mjs --corpus generality --check` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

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

### 2026-12-18T09:40Z · wf109-impl-T-P6-52 · in-progress → blocked
- Did: (branch `tsl/T-P6-52-date-objects-realm-7`, worktree `/home/yopu/Project/Perso/tsl-T-P6-52`, head 75e86ff91.) Catalogue: five new FormIds `Date.new:time`, `Date.new:copy`, `Date.timeValue`, `Date.getUTC`, `Date.setUTC` (`forms.ts`, `DATE_VALUE_TYPE` = opaque `es/Date`, `isDateValueType`) and the `Date` rows of `es/date-regexp.ts` (constructor, getTime, valueOf, the eight getUTC*, setTime and the seven setUTC*); catalogue golden regenerated. Front: `types/structural.ts` maps the ES-lib `Date` (every declaration in a lib file) to the cell; `lower/expr.ts` lowers `new Date(t)`/`new Date(d)` and the member forms, wraps a `Date` operand of unary `+`/`-`, the relational operators and arithmetic other than binary `+` in a `Date#valueOf` `Date.timeValue` call (number hint), refuses every formless `Date` call `TSL-E214` with its reason (clock, string parse, local time/realm.8, string format), refuses a cast into `Date` of a non-Date `TSL-E305`; `ownership/realm.ts` adds the seventh assumption verbatim and `dateReliances`; `extract.ts` records located `a:realm.7.<name>.<n>` (module assumptions and `realmReliances`) on every Date member call whose receiver is not a fresh `new Date(…)`. Translate: `types.ts` maps the cell to `TsLean.JsDate.Cell`; `facade.ts` emits the five forms (setter optionals as `some`/`none`); `codec.ts`/`oracle.ts` refuse a Date in a codec or an oracle position (`DATE_NO_CODEC`). Lean: `Lib/Date.lean` gains `Cell` (time value + validity proof), `ofTime`, `copy`, `timeValue`, the UTC getters and `setTime`/`setUTC*` (TimeClip after every constructor and setter, NaN kept, `setUTCFullYear` from +0, `nonIntegral`/`unsafeNumber`/`unsupported` failures), no axioms. Node grid `scripts/grids/date-objects.mjs` → `lean/TsLean/Tests/GridDateObjects.lean` (5487 guards, NaN, ±8.64e15 and one past, epoch, negatives, labelled failure rows; alias row asserted on the JS side), imported by `Tests.lean`. Tests: `packages/front/test/date-objects.test.ts` (11), `packages/translate/test/date-objects.test.ts` (5, several hundred Node-vs-Lean guards through the compiler + control), `packages/cli/test/verify.test.ts` (+1, a realm.7 reliance row); realm count six → seven in `ownership-realm`, `mutation-ownership-params-realm`, `ownership-integration`, `date-intl-model`, BDD-S56 (`ExtractSteps.ts`, `ts_lean_extract.feature`); `lower-expr.test.ts` pins `new Date(0)` as `Date.new:time`; the migration tests (`form-migration`, `rest-migration`) drop `a:realm.7` from the current goldens (the pre-bump fixtures predate it); `unknown-inspection/refused.ts` uses `WeakSet<object>[]` as the unshaped element type (Date is shaped now; lower-panic's reach test needs it). Spec (CCR-EL-312): 007 r1.28 §10 (seventh assumption verbatim, realm.7 paragraph: origin-only coverage, refused non-Date flows, located reliances, number-hint coercion only, writes under §4a, excluded Node inputs) and §13; 006 r1.6 §4 (the five FormIds); 008 r1.90 (E205 narrowed, E214 and E305 triggers, no new code); 013 r1.16; 016 r1.18; EL-BEH-004 r1.1; README r1.339. `SPAWNING_TESTS` += `packages/translate/test/date-objects.test.ts`.
- Acceptance: `npx vitest run packages/translate/test/date-objects.test.ts` exit 0 (5/5); `lake build TsLean TsLean.Tests` exit 0; `node scripts/check-lean-axioms.mjs TsLean` exit 0 (clean); `npx vitest run packages/front/test/date-objects.test.ts` exit 0 (11/11); `npx vitest run packages/cli/test/verify.test.ts -t "realm assumption 7"` exit 0; `TSL_UPDATE_CATALOGUE_GOLDEN=1 npx vitest run packages/tsir/test/mutation-catalogue.test.ts` then the plain run exit 0 (byte-stable); `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0 (329 CCRs); `node scripts/tsl-census.mjs --corpus generality --check` exit 0; whole suites: `npx vitest run packages/tsir` 2079/2079 after the migration fix (8 failures before it, all the `a:realm.7` golden delta), `packages/front` 8904/8907 then the 3 fixed (lower-expr ×2, lower-panic reach) re-run green, `packages/translate` 3300/3300 exit 0, `packages/cli` 899/900 (the one failure is drt-gate's "committed pin is fresh", see Deviations 1), BDD `features/ts_lean_extract.steps.test.ts` 11/11, `tests/vitest-projects.test.ts` 7/7; `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-builtin-ids.mjs` ok; check-steps 49, 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 75, 76, 83, 88 each `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-52` exit 0. Full `pnpm check` (§7 exception (a), `scripts/grids/date-objects.mjs`; started at load 24.95): exit 1, 86/87 steps ok, only `80-drt-pr` FAILED: 141 functions, 27404 cases, 0 divergences, 0 flaky, but every corpus module's tsirHash moved (each states `a:realm.7`), so the committed pin `.reports/tsl/drt/pr.json` is stale.
- Tree: 3240f2ff5b38098c0cf1a33bccd6f2c3c8640e9b; base main 43de18d15.
- Baseline-only: no.
- Probes: 14 hand-applied mutants, all killed: M1 number hint off (front date-objects), M2 `isFreshDate` inverted (front, reliances), M3 `isDateValueType` without origin (front judgement, Error is no Date), M4 `structural.ts` without the lib-origin check (SURVIVED first; killed after adding the augmented-global-`Date` fixture and test), M5 formless-Date E214 off (front), M6 cast refusal off (front), M7 `setUTCHours` optionals 3→2 (translate), M8 `mentionsDate` false (translate codec), M9 getter member fixed to getUTCHours (translate grid rows), M10 oracle codec refusal off (translate), L1 setter without TimeClip, L2 getUTCDay reads the date field, L3 setUTCFullYear NaN start 0→1, L4 `frac` → NaN instead of `nonIntegral` (each fails `lake build TsLean.Tests.GridDateObjects`). D-21: no Stryker run.
- Regenerated artifacts: changed. TSIR goldens (52 modules, +`a:realm.7` each, nothing else); Lean corpus unchanged; generality census (counts unchanged, 47 extracted; tempo's refusals move from `TSL-E205 new Date` and `TSL-E230 an object type with 3 call signatures` to the located `TSL-E214` reasons, one `TSL-E309` and two `TSL-E217`); qadi census unchanged; digest/report: claims part gains the register id `a:realm.7` (kind realm); the other claims deltas (`a:external.1`, summary 395→397 extracted/translated/built, 935→937 PROVEN, 14→12 refused) are main's own T-P6-72 changes the committed report had not yet absorbed (signaturesFor/signatureCount), no verdict or step status change, no theorem leaves PROVEN, no register id removed.
- Flakes: none.
- Evidence: branch commits d89349399, 0e20d16d6, 3de793706, 8d4cfb58e, 02efb0e48, 75e86ff91; `.reports/tsl/verify/report.json`, `packages/cli/test/golden/corpus.report.digest.json`, `.reports/tsl/census/generality/`.
- Deviations: (1) BLOCKED (PROTOCOL §6 step 3(c)): `.reports/tsl/drt/pr.json` must be re-pinned (`pnpm ts-lean drt --profile pr`; check-step 80 and drt-gate's fresh-pin test), but it is exclusive (D-14) and held by T-P5-12 (claimed); T-P5-12 added to `depends_on`. Unblocking condition: T-P5-12 `done`; then merge main into the branch, amend touches `+.reports/tsl/drt/pr.json`, re-pin, re-run check-step 80 and `packages/cli/test/drt-gate.test.ts`, set `review`. (2) The task was `todo` with no branch when the workflow called it a change request; claimed fresh (a052f7c88). (3) `spec/invariants.md` (INV-EL-015's realm count) is not edited: T-P5-15 holds it; README r1.339 says so; follow it after T-P5-15 merges. (4) The Node grid is a new generator `scripts/grids/date-objects.mjs` (touch-amended at claim), not an extension of T-P6-32's `date.mjs`. (5) A `Date` has no tsl-value/0 codec (DRT never generates one; realm.7 rests on the located reliances, as the task's Pitfalls expect). (6) `typeof d` of a Date extracts and the translator refuses it `TSL-E500`; a module constant `new Date(0)` gets translator `TSL-E502`. (7) Estimate miss: amendments added `spec/components/006-jsnum-semantics.md` (check-step 83), `date-intl-model.test.ts`, `form-migration.test.ts`, `rest-migration.test.ts`, `lower-expr.test.ts`, `fixtures/unknown-inspection/refused.ts`. (8) `packages/translate/src/expr.ts` (hub, shared 1/2) was not changed.
- Open: none filed.
- Next: hubs `packages/front/src/lower/expr.ts`, `packages/translate/src/expr.ts`, `packages/tsir/src/builtins/forms.ts`, `packages/translate/src/facade.ts`: clean (`git merge-tree` against main 43de18d15). After T-P5-12 merges, its TSIR/DRT changes and these must be regenerated together (TSIR goldens, digest, census, then the pin).

### 2026-12-18T10:45Z · wf111-impl-T-P6-52 · blocked → in-progress → review
- Did: unblocked per §10 (T-P5-12 done; T-P5-21 done and released `.reports/tsl/drt/pr.json`): plan commit 12da52cf6 on main (status in-progress, owner wf111-impl-T-P6-52, touches `+.reports/tsl/drt/pr.json`; no active task listed it). Merged main (38740ace7) into the branch (5e9b6179a): `translate/src/oracle.ts`, `forms.ts`, `front/lower/expr.ts`, `facade.ts`, `vitest.config.ts` auto-merged; append-only conflicts kept both entries (`spec/README.md`: T-P6-52's entry renumbered 1.339 → 1.344, revision 1.344; spec 008: entry 1.90 → 1.91, revision 1.91, the README entry cites 1.91); regenerated conflicts taken from main and regenerated: catalogue golden (`TSL_UPDATE_CATALOGUE_GOLDEN=1 npx vitest run packages/tsir/test/mutation-catalogue.test.ts`, then the plain run 13/13), verify report and digest. R4 order: `gen-tsir-goldens.mjs` (53 goldens) and `gen-corpus-lean.mjs` (158 files) byte-identical to the merge result; `lake build TsLean TsLean.Tests TsLeanCorpus` exit 0. Re-pin (3c86b2737): `pnpm ts-lean drt --profile pr --out .tmp/repin` → PASS, 27604 cases, 0 divergences; the pin diff is exactly the 52 module `tsirHash` values (`jq -S 'del(.. | .tsirHash?)'` of old and new are identical), copied to `.reports/tsl/drt/pr.json` (`divergences.json` not taken: the committed one is the nightly report, as T-P5-21). Then `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → verdict pass; the four schema input domains that read "stale" before the re-pin are fresh again. Deviation (3) of the previous entry closed: plan commit 61b5cc6ac (touches `+spec/invariants.md`; T-P5-15 done, no active holder), `spec/invariants.md` r1.19 (CCR-EL-312): INV-EL-015 states seven assumptions `a:realm.1` … `a:realm.7` (statement, enforcement text, realm-7 register rows); the README entry's deferred note replaced by the revision (1580b0810).
- Digest claims part vs main (`jq '{verdict, steps, summary, register, theorems}'`): only `register` gains `"a:realm.7": "realm"`; summary, verdict, steps and theorems identical (397 extracted/translated/built, 937/937 PROVEN). Report bytes/sha change only.
- Acceptance:
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 80-drt-pr` → exit 0 (all steps passed)
  - `npx vitest run packages/cli/test/drt-gate.test.ts` → exit 0, 44/44
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (334 registered, 334 cited)
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0
  - `node scripts/check-lean-axioms.mjs TsLean` → clean
  - `pnpm check` exits 0: deferred to §9 step 5 (or the train).
- Pre-review gate (final tree 1580b0810 + this commit, load 16-35): `npx vitest run packages/tsir` 33 files 2083/2083; `packages/translate` 202 files 3308/3308; `packages/cli` 41 files 927/927; `packages/front` 177 files 8938/8938; `features/ts_lean_extract.steps.test.ts tests/vitest-projects.test.ts` 18/18; all exit 0. Check-steps, one per command (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`): 49-lean-grids, 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 80-drt-pr, 83-builtin-ids, 88-census-generality-fresh: each exit 0.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0 (23 V11 warnings, other tasks); `node scripts/check-plan.mjs --touches-diff T-P6-52` → 101 paths, all inside its touches on main.
- Mutations (this round): the stale pin (main's pre-re-pin `pr.json` restored) → `packages/cli/test/drt-gate.test.ts` "the committed pin is fresh (T-P4-14)" fails (killed); restored. No new guard or branch in this round (merge, re-pin, spec text); the 14 earlier mutants stand.
- Hubs: hub packages/front/src/lower/expr.ts shared 1/2; hub packages/translate/src/expr.ts shared 1/2; hub packages/tsir/src/builtins/forms.ts shared 1/2; hub packages/translate/src/facade.ts shared 1/2. No other active task lists any of them; `git merge-tree --write-tree --name-only main HEAD` → clean (tree only, no conflicted path).
- Baseline-only: n/a (no full check run by the implementer, §7).
- Flakes: none.
- Open: none. Next: T-P5-17, T-P6-46, T-P6-56 wait on these files.

### 2026-12-18T12:05Z · wf111-rev-T-P6-52 (reviewer) · review → done
- Verdict: **approved**, merged **solo** (`train: solo`): the diff adds `scripts/grids/date-objects.mjs`, so §7 exception (a) applies and §9 step 5 runs the full gate once here.
- Step 1 (diff): checked against Deliverables, Out of scope, Pitfalls, D-17 and §7. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. `node scripts/check-plan.mjs --touches-diff T-P6-52` → 102 paths, all inside touches on main. Deviations were judged against reproduced evidence:
  - The two plan amendments (12da52cf6, 61b5cc6ac) are on main and justified.
  - The renumbered append-only entries pass the spec checks.
  - The pin diff is tsirHash only: `jq -S 'del(.. | .tsirHash?)'` of main and branch are identical.
  - Digest claims vs main differ only in `register` +`"a:realm.7": "realm"`. This is justified (the acceptance criterion requires the realm.7 register entry).
  - Leaving `divergences.json` unpinned is consistent with T-P5-21.
  - The `typeof d` TSL-E500 refusal and the module-constant TSL-E502 refusal are both refusals, so neither is unsound.
- Step 2 (acceptance, re-run from the branch head e2ecf562c):
  - `npx vitest run packages/translate/test/date-objects.test.ts packages/front/test/date-objects.test.ts packages/cli/test/verify.test.ts` → exit 0, 56/56.
  - `lake build TsLean TsLean.Tests` → exit 0.
  - `node scripts/check-lean-axioms.mjs TsLean` → clean.
  - `TSL_UPDATE_CATALOGUE_GOLDEN=1 npx vitest run packages/tsir/test/mutation-catalogue.test.ts`, then the plain run → 13/13, tree unchanged (byte-stable).
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (334/334).
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0.
- Step 3 (independent probes):
  - **Throwaway extract+translate probes** (removed):
    - Every setter on a local or aliased fresh Date is TSL-E313: `const d = new Date(t); d.setTime(5); d.getTime()`, the `const a = d` alias, `let`, a set after `new Date(x)` copy into a local, and a returned set Date. So the value-cell model never observes a write.
    - Identity is refused: `Set`/`includes`/`indexOf`/`lastIndexOf` E304, `!==` E303, `==` E200, `Object.is` E207, `switch` E235, `Map` key E205.
    - Casts into `Date` are refused: `o as Date`, `<Date>o` and `o as Date | undefined` / `| null` are all E305. `T extends Date` is E122. `Date & {…}` and `Readonly<Date>` are E230. `unknown`/`any` casts are E101/E100.
    - Reliances are exact: `new Date(new Date(t)).getUTCDay()` carries none. A conditional of two fresh Dates gets one (conservative).
  - **Mutants:**
    - R2 (`Date.new:copy` accepts any argument) → killed by the front date-objects tests.
    - R6 (realm.7 counter never advances) → killed by front date-objects ("located a:realm.7").
    - R10 (unary `-` without the number hint) → killed by front date-objects.
    - R5 (codec field refusal off) → killed by translate date-objects ("a record holding one is a codec comment").
    - R3 (cast guard judges the source without `optionPayload`) → **SURVIVED**.
    - R3b (cast guard judges the target without `optionPayload`) → **SURVIVED**.
  - **Survivor justification:**
    - Not soundness-bearing. R3 only refuses more programs: `(x as Date)` with `x: Date | undefined`.
    - Under R3b, `o as Date | undefined` from `object` still fails end to end. The translator refuses it with TSL-E512 (`Record → an opaque type | undefined has no conversion`; reproduced with the mutant applied).
    - Nested casts (`o as Date[]`, `a as { at: Date }`, `f as () => Date`) are also extracted by the front end and refused by the translator with TSL-E512, consistent with spec 007 §10, which names the cast `o as Date`.
    - Recorded as a follow-up test gap, not a bounce: the option arms of the TSL-E305 guard have no fixture row.
- Step 4 (cheap gates):
  - `pnpm typecheck:packages` exit 0.
  - `node scripts/check-front-hygiene.mjs` ok.
  - `node scripts/check-plan.mjs` exit 0 (24 warnings, the stale tracker by design on a branch).
  - `gen-tsir-goldens.mjs --check` → 53 byte-identical.
  - `gen-corpus-lean.mjs --check` → 158 byte-identical.
- Step 5:
  - The branch is already on main 61b5cc6ac, so there was no rebase.
  - R4: TSIR goldens and Lean corpus `--check` are byte-identical (above).
  - The digest generator `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → verdict pass, tree unchanged. Its claims part vs main is register +`a:realm.7` only.
  - The census `--check` exit 0.
  - Full gate: `pnpm check` (started at load 22.89) → exit 0, `run-check: all steps passed`, 97 step lines ok, no failing test.
- Hubs: `packages/front/src/lower/expr.ts`, `packages/translate/src/expr.ts`, `packages/tsir/src/builtins/forms.ts` and `packages/translate/src/facade.ts` are each shared 1/2. No co-holder, so they are clean. Local additions only: new functions, map rows and branches, with no renamed or re-signatured symbol.
- baseline-only: yes (no failures at all).
- Flakes: none.
