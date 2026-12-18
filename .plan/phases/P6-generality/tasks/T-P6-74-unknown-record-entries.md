---
id: T-P6-74
title: "`unknown`-valued records through the T-P6-46 forms and array callbacks: `Object.entries`/`Object.fromEntries` of a `Record<string, unknown>`, `map`/`filter` over `[string, unknown]` pairs, a tuple literal storing an `unknown` value, and `Object.fromEntries([])` in an `unknown` slot (TSL-E101, TSL-E116)"
phase: P6
lane: front
status: done
owner: wf114-impl-T-P6-74
claimed_at: 2026-12-18T14:15:35Z
size: M
priority: normal
depends_on: [T-P0-46, T-P6-45, T-P6-46]
human_gate: null
touches:
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/unknown-match.ts"
  - "lean/TsLean/Value.lean"
  - "packages/front/test/unknown-record-entries.test.ts"
  - "packages/front/test/fixtures/unknown-record-entries/**"
  - "packages/translate/test/unknown-record-entries.test.ts"
  - "packages/translate/test/fixtures/unknown-record-entries/**"
  - "packages/front/test/unknown-passthrough-params.test.ts"
  - "packages/front/test/unknown-holder-records.test.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "packages/tsir/test/version.test.ts"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/front/test/fixtures/unknown-passthrough-params/refused.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/census/generality/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
kpis: [TSL-C3, TSL-E3]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-344
---

# T-P6-74 — `unknown`-valued records through `Object.entries`/`fromEntries` and array callbacks

> **Found by:** T-P2-28's implementer (wf113-impl-T-P2-28, 2026-12-18), PROTOCOL §6 step 5, re-measuring
> `apps/field-path-project.ts` on `main` be31a894b after T-P0-46, T-P6-45 and T-P6-46 merged.

## Goal

`apps/field-path-project.ts#projectRec` and `#project` extract as written (no fixture rewrite). Concretely, with
`type Pair = readonly [string, unknown]`, each of these extracts and agrees with Node:

- `(v: Record<string, unknown>) => Object.entries(v)` (the `Object.entries:record` form at `V = unknown`);
- `(v: Record<string, unknown>) => Object.entries(v).map(([key, child]): Pair | undefined => …)` (`Array.map` whose
  callback takes and returns a passthrough shape);
- `(xs: ReadonlyArray<Pair | undefined>) => xs.filter((e): e is Pair => e !== undefined)` (`filter` with a type predicate
  over a passthrough shape);
- `(xs: ReadonlyArray<Pair>): Record<string, unknown> => Object.fromEntries(xs)` and
  `(): Record<string, unknown> => Object.fromEntries([])` (`Object.fromEntries:record` at `V = unknown`);
- `(k: string, c: unknown): Pair => [k, c]` and `(k: string, v: Record<string, unknown>): Pair => [k, v]` (a tuple literal
  whose declared type is a passthrough tuple stores an `unknown` value, or a record widened to the carrier);
- `(): unknown => Object.fromEntries([])` and `[key, Object.fromEntries([])]` in a `Pair` slot (the empty literal typed
  from an `unknown` context: the empty plain object, widened to `TsLean.Unknown.obj []`).

## Why

T-P2-28 (proof port of `project_empty_specs`) is blocked until `#projectRec` and `#project` extract. Measured on `main`
be31a894b (extraction of the fixture with the corpus tsconfig, `packages/front/src/extract.ts#extractTypeValid`; probes are
throwaway copies, each lifting the previous blocker):

1. `projectRec` is refused `TSL-E116` at line 106 col 109 (and, once lifted, line 118 col 53): `Object.fromEntries([])` whose
   context is the `unknown` element of `readonly [string, unknown]`. `expr.ts#fromEntriesLiteralType` (T-P6-46) types the
   empty literal only when the call's result is a plain `map` of a fixed `V`; here the call's `T` is `never` and the slot is
   `unknown`, so the literal keeps `never[]` ("`never` is unresolvable in v0").
2. `project` is refused `TSL-E101` at line 132 col 31: "an `unknown` value used as an argument of the library call
   `lib:es/ObjectConstructor#fromEntries`". T-P6-46 types the literal (`[string, unknown]` pairs), then
   `unknown-uses.ts` (T-P0-46) refuses it: `INSPECTING_FORMS` admits only the `:unknown` inspection forms, and the
   T-P6-46 `:record` forms are not passthrough positions.
3. With 1 and 2 lifted, `projectRec` is refused `TSL-E101` at the `.filter(…)` call (line 102): `lib:es/Array#prototype.filter`.
   Isolated probes of the same file shape: `Object.entries` of a `Record<string, unknown>` (E101, `ObjectConstructor#entries`),
   `Array#prototype.map` over `Object.entries(v)` with a destructuring or a `kv[0]`/`kv[1]` callback (E101),
   `ReadonlyArray#prototype.filter` with a type predicate over `Pair | undefined` (E101), `Object.fromEntries(xs: Pair[])`
   (E101), and the tuple literals `[k, c]` / `[k, v]` (E101 "an element of an array literal (a stored `unknown` value)",
   `unknown-uses.ts` line 394, which admits array-literal items only for T-P0-79 holder records).
   Already extracting (no work here): the `isPlainObject` type predicate and passing the narrowed value on, a
   `Record<string, unknown>` returned or widened to `unknown`, `Map#get` over the tails map, `groupByHead`, `grantsWhole`,
   inline `typeof … === "object" && … !== null && !Array.isArray(…)`, and `filter` with a type predicate over `number | undefined`.

Not a final refusal: T-P0-46 admits the passthrough of `Record<string, unknown>` (its handoff: "For T-P2-28, the
`Record<string, unknown>` passthrough is admitted"); spec 008 `TSL-E101` lists "an element of an array literal of bare
`unknown` values" and "an argument of a library call … that does not inspect it" as the uses not yet modelled, with no
design reason (unlike `===`, R-Identity, `TSL-E303`). The Lean side is generic: `TsLean.JsMap.ownEntries` /
`TsLean.JsMap.fromEntries` take any `α`, and `TsLean.Unknown.obj` holds an ordinary object's fields.

## Read first

- `packages/front/src/lower/unknown-uses.ts` (module doc, `INSPECTING_FORMS`, `admittedShape`, the array-literal case at
  line 394, the library-call case at line 339).
- `packages/front/src/lower/expr.ts#fromEntriesLiteralType`, `literalListContext`.
- `.plan/phases/P0-front-end/tasks/T-P0-46-unknown-passthrough-params.md` (handoff: the passthrough shapes and what stays
  refused), `.plan/phases/P6-generality/tasks/T-P6-46-object-entries-fromentries-records.md`.
- `lean/TsLean/Value.lean` (`Unknown`, the section header: `obj` fields in [[OwnPropertyKeys]] order), `lean/TsLean/Map.lean`
  (`ownEntries`, `fromEntries`).
- `fixtures/apps/field-path-project.ts` lines 92-135.

## Deliverables

- `unknown-uses.ts`: the passthrough positions of `Object.entries:record`, `Object.fromEntries:record`, `Array.map` and
  `Array.filter` (receiver, callback parameter and result, argument and result of a passthrough shape), and an array
  literal whose own type is a passthrough tuple (or list) storing an `unknown` value or a passthrough record widened to
  the carrier. Every other library call over an `unknown` value stays refused.
- `expr.ts`: `Object.fromEntries([])` whose context is `unknown` (or a passthrough slot holding it) is the empty plain
  object, converted to the carrier at the one conversion point; with no context at all it stays `TSL-E116` (T-P6-46's
  `noContext` row unchanged).
- `facade.ts` only if the widening of a plain `map` of `Unknown` to `Unknown.obj` needs a translator entry (say which in the
  handoff; drop the touch otherwise).
- New tests in task-prefixed files (front: outcomes and refusal locations; translate: Node-vs-Lean `#guard` rows over
  `Record<string, unknown>` values including array-index keys, nested objects, `null`, arrays and the empty object).
- spec 008 `TSL-E101` / 016 `UnknownKeyword` rows narrowed, CCR reserved at claim.
- Regenerated: TSIR goldens → Lean corpus → digest (R3 claims diff listed; `field-path-project#projectRec` and `#project`
  leave `refused`), qadi census, generality census.

## Instructions

1. Extend the passthrough judgement, not the inspection list: an `unknown` value moved by these forms is never inspected,
   so the forms join as passthrough positions over `admittedShape` types, keeping `INSPECTING_FORMS` for inspections.
2. The tuple literal: admit an item whose declared slot type is a passthrough shape (the literal's own TSIR type is a
   tuple or list of passthrough shapes); keep "an element of an array literal of bare `unknown` values" refused where the
   literal's type is no passthrough shape (T-P0-46's `refused.ts` rows stay refused or are re-pinned with a reason).
3. Type the `Object.fromEntries([])` literal from an `unknown` context as the empty plain object and let the existing
   map-to-carrier widening convert it; state in Lean (a `#guard` row) that it is `Unknown.obj []`.
4. Re-extract `apps/field-path-project.ts` and confirm both declarations leave `refused`; if a further blocker appears, file it
   (§6 step 5) rather than widening this task.

## Acceptance criteria

- [x] the Goal's rows extract and agree with Node — `npx vitest run packages/front/test/unknown-record-entries.test.ts packages/translate/test/unknown-record-entries.test.ts` → exit 0
- [x] T-P0-46's and T-P6-46's tests still pass — `npx vitest run packages/front/test/unknown-passthrough-params.test.ts packages/front/test/object-entries-records.test.ts packages/translate/test/unknown-passthrough-params.test.ts packages/translate/test/object-entries-records.test.ts` → exit 0
- [x] `fixtures/golden/tsir/manifest.json` no longer lists `v:apps/field-path-project.ts#projectRec` or `#project` under `refused`; generators re-run (TSIR goldens `gen-tsir-goldens.mjs`, check-step 72 → Lean corpus `gen-corpus-lean.mjs`, check-steps 74, 77 → digest `ts-lean verify --gate … --digest …`, `packages/cli/test/verify.test.ts`; qadi census check-step 71-census-freshness; generality census check-step 88), D-11 R3 claims diff listed
- [x] `lake build TsLeanCorpus` and `node scripts/check-lean-axioms.mjs TsLeanCorpus` exit 0
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- `Object.entries` of an `unknown`-valued record must keep the ECMA own-key order (T-P6-46's order lemma); a nested object
  value stays the carrier, never re-ordered.
- Do not admit `filter`/`map` over an `unknown` element that the callback inspects by identity or truthiness: those stay
  refused at the use (the callback body is judged by the same pass).
- A record widened to the carrier (`[key, projected]`) must use the same conversion as `widenToUnknown`
  (`(v: Record<string, unknown>): unknown => v`, which already extracts), not a second one.

## Out of scope

- Proofs over `project` (T-P2-28). The fixture's docstring (T-P2-28 refreshes it).
- `Object.keys`/`values` of a record (T-P6-46 follow-up), sets and library types holding `unknown` (T-P0-46's list).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-18T17:10Z · wf114-impl-T-P6-74 · claimed → in-progress → review
- Did:
  - `packages/front/src/lower/unknown-uses.ts`: `PASSTHROUGH_FORMS` (`Object.entries:record`, `Object.fromEntries:record`,
    `Array.map`, `Array.filter`) and `passthroughCall` (receiver, arguments and result passthrough shapes; the callback is
    judged by the `lambda` case); `storesInLiteral` (a tuple literal of a passthrough tuple type, or a list literal of
    passthrough tuples/records, stores its `unknown` values; a list literal of bare `unknown` stays refused; a spread item
    stays refused). `INSPECTING_FORMS` unchanged (Instructions 1).
  - `packages/front/src/lower/expr.ts` (hub, shared, local additions only): `emptyFromEntriesUnknownType` (the empty
    `Object.fromEntries([])` whose context is `unknown` and which the checker cannot type: the plain map of the carrier;
    used for the call and, through `fromEntriesLiteralType`, for its literal); `emptyFromEntriesTupleType` (a tuple literal
    holding such a call, whose checker type holds `any` under a `Pair | undefined` context, is typed by its items);
    `carrierSlots` (a tuple element the checker typed as the narrowed `object` record while the item is the carrier, in an
    `unknown` slot, is the carrier) and `carrierLifted` (the conditional's checker type follows its branch); 
    `plainObjectSlotRead` (an `unknown` local narrowed to `Record<string, unknown>` by a user predicate and read where a
    `Record<string, unknown>` slot takes it is read at the plain map).
  - `packages/translate/src/convert.ts`: `intoUnknown` `map` case (a `plain` string-keyed map widens to
    `TsLean.Unknown.obj (TsLean.JsMap.ownEntries m)`, values converted in turn; an ES `Map` has no conversion); a tuple into
    a tuple element by element, only where the differing elements land in the carrier (`widenTuple` of tuples.test stays
    refused). `facade.ts` needed no row (dropped from touches): the `:record` forms already emit `JsMap.ownEntries` /
    `fromEntries` at `V = Unknown`.
  - `packages/translate/src/unknown-match.ts`: `unknownExtractor` maps a read at the plain map of the carrier to
    `TsLean.Unknown.asObj`. `lean/TsLean/Value.lean`: `Unknown.asObj` and `asObj_obj_ownEntries` (the round trip with the
    widening).
  - Tests: `packages/front/test/unknown-record-entries.test.ts` (+ fixtures input.ts / refused.ts: 19 extracted rows,
    9 refused rows with code, line and message), `packages/translate/test/unknown-record-entries.test.ts` (+ fixture:
    Node-vs-Lean `#guard` rows over plain objects with array-index keys, `"01"`, `__proto__`, nested objects, `null`,
    `undefined`, arrays and `{}`; `Object.fromEntries([])` at `unknown` is `TsLean.Unknown.obj []`; control rows rejected;
    `projectRec`/`project` verbatim, elaborated (not evaluated: `project` reads `groupByHead`'s ES `Map` through the opaque
    external `Map#get`); `sizeIfPlain`/`entriesIfPlain` evaluate the `asObj` read). `unknown-holder-records.test.ts`:
    `holderMapped` re-pinned extracted (Array#map over a local holder list, nullness-testing callback). `sourcemap.test.ts`
    corpus totals 191 functions / 10 front refusals. `vitest.config.ts`: `SPAWNING_TESTS` += the translate test.
  - Spec: 008 revision 1.93 (`TSL-E101` row and Change History), 016 revision 1.20 (`UnknownKeyword` row), README 1.349,
    CCR-EL-344.
  - Regenerated: TSIR goldens, Lean corpus, digest, qadi census, DRT PR pin (generality census unchanged).
- Acceptance:
  - `npx vitest run packages/front/test/unknown-record-entries.test.ts packages/translate/test/unknown-record-entries.test.ts` exit 0 (2 files, 37 tests)
  - `npx vitest run packages/front/test/unknown-passthrough-params.test.ts packages/front/test/object-entries-records.test.ts packages/translate/test/unknown-passthrough-params.test.ts packages/translate/test/object-entries-records.test.ts` exit 0 (4 files, 73 tests)
  - manifest: `grep -c 'field-path-project.ts#project' fixtures/golden/tsir/manifest.json` → 0 (both left `refused`; they also
    TRANSLATE: verify reports 399 translated, 0 refused by the translator); generators: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` → `gen-corpus-lean.mjs` → `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` (exit 0, verdict pass; report.json restored, not a touch) → `node --experimental-strip-types scripts/tsl-census.mjs` (qadi: `packages/core/src/Obligation.ts#bindingObligations` now extracts, 93 → 94) → `node --experimental-strip-types scripts/tsl-census.mjs --corpus generality` (no change); check-steps 71-census-freshness, 72-tsir-goldens, 74-corpus-lean, 77-regeneration, 88-census-generality-fresh exit 0; `packages/cli/test/verify.test.ts` in the cli suite (pass)
  - `lake build TsLean TsLeanCorpus` exit 0; `node scripts/check-lean-axioms.mjs TsLeanCorpus` clean; `node scripts/check-lean-axioms.mjs TsLean` clean
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0 (339 registered, 339 cited)
  - `pnpm check` exits 0: deferred to §9 step 5 (reviewer / merge train). §7 exceptions: the `vitest.config.ts` hunk is
    `SPAWNING_TESTS` membership only (ran `npx vitest run tests/vitest-projects.test.ts packages/translate/test/unknown-record-entries.test.ts packages/front/test/unknown-record-entries.test.ts`, exit 0); no `scripts/**`, `package.json`, lockfile, lakefile, toolchain or schema change.
  - Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` 759 tasks valid (20 warnings, none of this task); `node scripts/check-plan.mjs --touches-diff T-P6-74` 28 paths, all inside its touches on main.
  - Pre-review gate: `npx vitest run packages/front` exit 0 (181 files, 8993 tests); `npx vitest run packages/translate` 204/205 files, the one failure the sourcemap totals pin, fixed and re-run alone (`npx vitest run packages/translate/test/sourcemap.test.ts` 24/24); `npx vitest run packages/cli` exit 0 (41 files, 927 tests); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` exit 0 for each of 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 80-lake-oracle, 80-drt-pr, 88-census-generality-fresh (one module per command).
- Tree: 18612ff81ee988d014afc83f763fbfb201823c9e before this entry; base main 9d093508a.
- Baseline-only: n/a (no full run by the implementer, §7).
- Probes (implementer mutations, each applied alone, `.tmp/mut/run.py`; mutation → killing test):
  - unknown-uses: `|| passthroughCall` removed → front `entriesOf is extracted`; `Array.filter` out of the set → `present is extracted`; `Array.map` out → `projectedPairs is extracted`; `fromEntries:record` out → `fromPairs is extracted`; `entries:record` out → `entriesOf is extracted`; `Array.find` added → `firstPair is refused`; `storesInLiteral` off → `pairOf is extracted`; bare-`unknown` list admitted → `listed is refused` (both suites); spread item admitted → `copied is refused`, `holderSpread is refused`.
  - expr.ts: `emptyFromEntriesUnknownType` off → `emptyUnknown is extracted`; its `unknown`-context check dropped → `keysOfEmpty is refused TSL-E116`; its checker-typed check dropped → the `typedEmpty` keeps `map num` assertion; `emptyFromEntriesTupleType` off → `emptyInOptionalPair is extracted`; `carrierSlots` identity → `objectInPair is extracted`; its slot-is-carrier check dropped → `objectSlot is refused TSL-E305`; `carrierLifted` off → `objectInPair` + the conditional-type assertion; `plainObjectSlotRead` off → the `sizeIfPlain` read assertion; its slot equality dropped → `keysIfPlain is extracted` (and unknown-inspection `getByPathAt`); its map-type guard dropped → `objectSlot`, unknown-inspection `snBack` / `optStrBack`.
  - convert.ts: `map` case removed → translate refused-list + Lean rows; `plain` check dropped → `esMapAsUnknown` refused row; inner value conversion skipped → `numbersAsUnknown` Lean rows; `ownEntries` reversed → Lean rows; tuple case removed → refused-list + Lean rows; tuple carrier-only condition dropped → tuples.test `widenTuple` refused row; tuple elements swapped → Lean rows.
  - unknown-match.ts: `asObj` extractor removed → translate refused-list + Lean rows. Value.lean: `asObj` reversing the fields → `entriesIfPlain` Lean rows and the control row.
  - Survivors, each equivalent on every reachable input: `passthroughCall`'s result-shape, receiver and argument checks, each dropped alone (the form's result shape is a function of its argument shapes, and a callback's parameter/result shapes are its receiver's element / the result's element, so each of the three implies the others; a value of a non-passthrough shape holding `unknown` is refused where it is bound or made: parameter, local, result, callback parameter, literal field); `storesInLiteral`'s tuple `admittedShape` (an item of a non-passthrough shape holding `unknown` is refused at its own binding); the empty-literal check of `emptyFromEntriesUnknownType` (a non-empty literal: the checker types `T`, or refuses an element `TSL-E100` first, probe `mixedEntries`); `carrierSlots`'s and `carrierLifted`'s `ref` restriction (a read narrowed to a kind is read at that kind, so the only carrier item under a non-carrier checker element is the narrowed `object`/`{}` record; probes `strInPair`, `nonNullInPair`, `fnInPair` unchanged under the mutation); `unknownExtractor`'s `plain` check (the front types an `unknown` read as a map only through `plainObjectSlotRead`, which requires `plain`); `intoUnknown`'s string-key check (a number-keyed `Record` is refused `TSL-E104` at the front).
- Regenerated artifacts: changed. TSIR goldens (`apps__field-path-project.tsir.json`, `manifest.json`: two refusals and their error diagnostics removed), Lean corpus (`Apps/FieldPathProject.lean` + sourcemap + `Oracle.lean`: `project`/`projectRec` oracle entries `no oracle: unknown has no tsl-value/0 codec`; `External.lean` unchanged at the end), digest. D-11 R3 claims diff (main → branch, `jq '{verdict, steps, summary, register, theorems}'`): `summary.extracted` 397 → 399, `summary.extractionRefused` 12 → 10, `summary.translated` 397 → 399, `summary.built` 397 → 399; verdict, steps, register and theorems unchanged (937 PROVEN). Reason: `projectRec` and `project` extract, translate and build. qadi census: `bindingObligations` extracted (TSL-E101 count 45 → 44). DRT PR pin (`.reports/tsl/drt/pr.json`, D-14, touches amended): field-path-project tsirHash re-pinned; `project` not run (no codec for `unknown`), `projectRec` not exported; 0 divergences.
- Flakes: none.
- Evidence: branch `tsl/T-P6-74-unknown-record-entries`.
- Deviations:
  1. Instructions 4 ("file a further blocker rather than widening"): the further blocker (`child` narrowed to `Record<string, unknown>` by `isPlainObject` and passed to `projectRec`: translator `TSL-E512` opaque → Map) was filed as T-P6-76 (b286c994b), then folded in and T-P6-76 dropped (013d95e30): left alone it made `projectRec`/`project` the corpus's only translator refusals, which oracle.test, translation.test and sourcemap.test hold at none (five failures), and T-P2-28 needs them translated anyway. Touches amended accordingly (+convert.ts −facade.ts 4c7bb4872; +unknown-holder-records.test.ts fd978bb81; +drt/pr.json d433ef751; +unknown-match.ts +Value.lean d822130d2; +sourcemap.test.ts). Estimate miss: 3 src files and the Lean library beyond the filed list.
  2. A Lean library file changed (`lean/TsLean/Value.lean`, additive: one def and one theorem): per §9 DRT mutation sampling exceptions, the reviewer re-runs the full DRT mutation command (subject to D-21 deferral of mutation runs).
  3. `facade.ts` dropped from touches (no translator row needed); hub `packages/front/src/lower/expr.ts` held shared: `hub packages/front/src/lower/expr.ts: clean (no co-holder)`.
- Open: none filed (T-P6-76 absorbed). T-P2-28 may now be unblocked: both `projectRec` and `project` extract and translate; T-P2-28's `depends_on` names T-P6-74 only.
- Next: reviewer — the Lean `#guard` probe evaluates everything but `project`/`projectRec` (opaque `Map#get` external); `asObj` on an `other` object is a model failure by design.


### 2026-12-18T16:55Z · wf114-rev-T-P6-74 · review → in-progress (changes requested)
- Reviewed tree 1960c2935 (base main 9d093508a, no rebase needed). §9 step 1: tracker diff empty; `node scripts/check-plan.mjs --touches-diff T-P6-74` → 28 paths, all inside touches on main; hub `packages/front/src/lower/expr.ts` edits are local additions (new functions, one new call in `lowerCall`'s `??` chain, `lowerConditional`/`lowerArrayLiteral` extended), no structural edit. Deviations 1 (T-P6-76 absorbed), 3 (facade.ts dropped) and 4 accepted. Deviation 2: no acceptance command is `drt-mutation.mjs`, so the §9 DRT sampling rule (and its lean/TsLean exception) does not apply to this review.
- Acceptance re-run (§9 step 2), all as claimed:
  - `npx vitest run packages/front/test/unknown-record-entries.test.ts packages/translate/test/unknown-record-entries.test.ts` → exit 0 (2 files, 37 tests)
  - `npx vitest run packages/front/test/unknown-passthrough-params.test.ts packages/front/test/object-entries-records.test.ts packages/translate/test/unknown-passthrough-params.test.ts packages/translate/test/object-entries-records.test.ts` → exit 0 (4 files, 73 tests)
  - `grep -c 'field-path-project.ts#project' fixtures/golden/tsir/manifest.json` → 0; `gen-tsir-goldens.mjs` → `gen-corpus-lean.mjs` → `pnpm ts-lean verify --gate … --digest …` (verdict pass, 399/399/399, 937 PROVEN) → `git diff` empty (report.json restored); R3 claims diff vs main reproduced exactly (extracted 397→399, extractionRefused 12→10, translated 397→399, built 397→399)
  - `lake build TsLean TsLeanCorpus` exit 0; `check-lean-axioms.mjs TsLeanCorpus` / `TsLean` clean
  - `check-registries && check-links && check-ccr` exit 0 (339 registered, 339 cited)
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` 759 valid (20 warnings).
- Probes (§9 step 3, throwaway fixture at the public interface, extractTypeValid → translate → real Lean, removed afterwards): record widenings agree with Node (`Object.fromEntries` record with an index key at `unknown`, `Record<string, Record<string, number>>`, `Record<string, number | undefined>`, a 3-tuple `[string, Record, unknown]`; a deliberately wrong row rejected). `xs.filter(Boolean)` / `xs.map(String)` refused TSL-E213, truthiness/identity callbacks refused TSL-E101, a record built by index writes refused TSL-E214: fine.
- Reviewer mutations (independent, each alone, `vitest` over the two task suites + tuples.test + T-P0-46's two suites): convert tuple `length >= 2` → `>= 3` KILLED; `carrierSlots` slot-is-carrier check dropped KILLED (`objectSlot`); `emptyFromEntriesUnknownType` checker-typed guard dropped KILLED; map widening `ownEntries` reversed KILLED (Lean rows). Survivors: convert tuple `absent` check dropped (equivalent: an into-`unknown` plan has no absent path); `carrierLifted` `ref` restriction dropped (implementer's equivalence argument accepted); `unknownExtractor` map `isUnknownType(value)` dropped (equivalent: only `plainObjectSlotRead` types such a read); `storesInLiteral` tuple `admittedShape` → `true` and `passthroughCall` receiver/argument checks dropped (implementer's equivalence accepted); **`plainObjectSlotRead`'s parenthesis walk removed: SURVIVED** (finding 2).
- Findings (changes requested):
  - [ ] **F1 (blocking, correctness): `Array.filter` with a type-predicate callback that narrows an `unknown` position is admitted and emits ill-typed Lean.** The front extracts it, the translator reports it `emitted`, and Lean rejects it (type mismatch): the front types the call's result at the narrowed element, `TsLean.Array.filterM` returns the receiver's un-narrowed list. Reproduced (fixture `.tsconfig` as the task's):
    `(xs: unknown[]): string[] => xs.filter((x): x is string => typeof x === "string")` → `filterM_5 : List Unknown` expected `List JsString`;
    `(xs: unknown[]): object[] => xs.filter((x): x is object => typeof x === "object" && x !== null)` → expected `List Record_…`;
    `(xs: Pair[]) => xs.filter((p): p is readonly [string, string] => typeof p[1] === "string")` → `List (JsString × Unknown)` vs `List (JsString × JsString)`;
    and TS's inferred predicate with no annotation, `(v: Record<string, unknown>) => Object.entries(v).map(([, c]) => c).filter((c) => typeof c === "number")` → `List Unknown` vs `List JsNum`.
    On main each was TSL-E101 (filter was no admitted form). `PASSTHROUGH_FORMS`'s doc ("a filter callback returns a boolean … no `unknown` value is tested") and the survivor argument "the form's result shape is a function of its argument shapes" both miss that a predicate changes the element type. Fix: in `passthroughCall`, admit `Array.filter` only when its result element equals the receiver element at every carrier position (the option-stripping predicate of `present`, `Pair | undefined` → `Pair`, stays admitted), else keep TSL-E101 at the call; or model the narrowing in the translator by extraction (`asStr`/… per element, a wrong narrowing a model failure) with Node-vs-Lean rows. Either way add the four shapes as rows (refused with code/line, or `#guard`ed against Node), and a mutation showing the new guard is killed.
  - [ ] **F2 (test gap): `plainObjectSlotRead`'s `ParenthesizedExpression` walk survives its removal.** Add a row that reads the narrowed value parenthesised at the slot (e.g. `isPlainObject(c) ? sizeOf((c)) : -1`, `#guard`ed) or drop the walk.
- Not run (bounce before §9 step 5): rebase, R4, pre-merge gate. Probe sources kept outside the repo.

### 2026-12-18T16:05Z · wf114-impl-T-P6-74 · in-progress → review (review findings F1, F2)
- Did (commit dbeba8ecf):
  - [x] **F1** `packages/front/src/lower/unknown-uses.ts`: `passthroughCall` admits `Array.filter` only when `keepsElement(receiver, result)`: the result's element is the receiver's (structural `sameType`, aliases resolved at every level, nominal declarations by name), or the payload of an optional receiver element (`present`: `Pair | undefined` → `Pair`, which the translator unwraps by `predicatePayload`). Any other type predicate (explicit or checker-inferred) keeps TSL-E101 at the call, as on main. Chose the refusal over modelling the narrowing in the translator (narrower, no new Lean). `PASSTHROUGH_FORMS` doc updated.
    New refused rows (`packages/front/test/fixtures/unknown-record-entries/refused.ts`, code, line and message asserted): the reviewer's four shapes `onlyStrings` (`x is string` over `unknown[]`, l.35), `onlyObjects` (`x is object`, l.38), `stringPairs` (`p is readonly [string, string]` over `Pair[]`, l.41), `numbersOf` (inferred `typeof c === "number"` after `Object.entries(v).map(...)`, l.44); plus `taggedOnly` (a union of records holding `unknown` narrowed to one, l.49) and `emptyLists` (`unknown[]` elements narrowed to `string[]`, l.52), all TSL-E101 "an argument of the library call `lib:es/(Readonly)Array#prototype.filter`". New extracted row `withoutA` (a non-narrowing filter over pairs), `#guard`ed against Node in the translate suite (and a control row rejected).
  - [x] **F2** the `ParenthesizedExpression` walk in `expr.ts#plainObjectSlotRead` is dropped: the checker's contextual type of a parenthesised expression is its parentheses' own (TS `getContextualType` recurses through a `ParenthesizedExpression` parent), so the walk was equivalent (it survived its removal with the new row too). Row `sizeIfPlainParen` (`isPlainObject(c) ? sizeOf((c)) : -1`) added: front extracted with the read at the plain object asserted; translate `#guard`ed against Node over the same 12 values as `sizeIfPlain` (and a control row rejected).
- Mutations (each alone, `$SCRATCH/mut.py`, front suites unknown-record-entries + unknown-passthrough-params + unknown-holder-records + object-entries-records; mutation → killing test):
  - `keepsElement` guard line removed → `onlyStrings`/`onlyObjects`/`stringPairs`/`numbersOf`/`taggedOnly`/`emptyLists is refused TSL-E101`;
  - `keepsElement` always true → the same six rows;
  - option-strip branch removed → `present is extracted` (+ the forms test);
  - same-element branch removed → `withoutA is extracted` (+ the forms test);
  - `sameType` tuple case always true → `stringPairs is refused`; default (nominal/leaf) case always true → `taggedOnly is refused`; array case always true → `emptyLists is refused`.
  - Survivors: none. (The paren walk is removed, not mutated: see F2.)
- Gates:
  - `npx vitest run packages/front/test/unknown-record-entries.test.ts` → exit 0 (40 tests); `npx vitest run packages/translate/test/unknown-record-entries.test.ts` → exit 0 (5 tests, real Lean)
  - pre-review gate: `npx vitest run packages/front` → exit 0 (181 files, 9001 tests); `npx vitest run packages/translate` → exit 0 (205 files, 3319 tests); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` exit 0 for each of 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 74-corpus-lean, 88-census-generality-fresh (one per command; no regenerated artifact changed: the corpus has no narrowing filter over `unknown`)
  - cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` 759 tasks valid (20 warnings, none of this task); `node scripts/check-plan.mjs --touches-diff T-P6-74` 28 paths, all inside touches on main.
  - `pnpm check` exits 0: deferred to §9 step 5.
- Baseline-only: n/a (no full run by the implementer, §7). Flakes: none. Load 6.5-8.5 throughout.
- Tree: dbeba8ecf (base main 9d093508a).
- Open: none. Next: reviewer — finding-specific re-check of F1/F2, then §9 step 5.

### 2026-12-18T17:20Z · wf114-rev-T-P6-74 · review → in-progress (changes requested, second review)
- Reviewed tree 3233ac018 (fix dbeba8ecf; base main 9d093508a, main unmoved, no rebase needed). §9 step 1: tracker diff empty; `node scripts/check-plan.mjs --touches-diff T-P6-74` → 28 paths, all inside touches on main; the `expr.ts` hub change is local to `plainObjectSlotRead` (this task's function). F1 approach (refuse a narrowing `filter`, no translator change) accepted: the front's `keepsElement` option branch matches the translator's `predicatePayload` (TSIR-equal implies `tyOf`-equal).
- Acceptance re-run: `npx vitest run packages/front/test/unknown-record-entries.test.ts packages/translate/test/unknown-record-entries.test.ts` → exit 0 (2 files, 45 tests); `npx vitest run packages/front/test/unknown-passthrough-params.test.ts packages/front/test/object-entries-records.test.ts packages/translate/test/unknown-passthrough-params.test.ts packages/translate/test/object-entries-records.test.ts` → exit 0 (4 files, 73 tests). Generators/Lean/spec acceptance unchanged by dbeba8ecf (no source of a regenerated artifact changed; first review's runs stand).
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` 759 valid (20 warnings).
- Probes (throwaway fixture, extractTypeValid → translate → real Lean, removed): F1's four shapes refused TSL-E101; also refused: an optional-pair receiver narrowed to `[string, string]`, `unknown[]` narrowed to `{}`. Extracted, elaborated and `#guard`ed against Node: an inferred presence predicate over `(Pair | undefined)[]`, an alias-kept `p is P2`, `(readonly unknown[] | undefined)[]` and `(Rec | undefined)[]` presence filters, `x is unknown`, and F2's read with double parentheses `sizeOf(((c)))` (12 values; a control row rejected). **F2 resolved** (walk equivalent, removed; row added).
- Reviewer mutations on `keepsElement`/`sameType` (each alone; suites: front unknown-record-entries, unknown-passthrough-params, unknown-holder-records, object-entries-records; translate unknown-record-entries, unknown-passthrough-params):
  - S1 option branch's `sameType(elem.some, t.elem)` dropped (any filter over an optional element admitted) → **SURVIVED**; reachable: `(xs: ReadonlyArray<Pair | undefined>) => xs.filter((p): p is readonly [string, string] => p !== undefined && typeof p[1] === "string")` then extracts, the translator emits, Lean rejects (Type mismatch).
  - S2 `sameType` map case's value comparison dropped → **SURVIVED**; reachable: `(xs: readonly Record<string, unknown>[]): readonly Record<string, string>[] => xs.filter((r): r is Record<string, string> => r !== undefined)` extracts, Lean Type mismatch.
  - S3 `sameType` option case → `true` → **SURVIVED**; reachable: `(xs: ReadonlyArray<Pair | undefined>) => xs.filter((p): p is readonly [string, string] | undefined => p === undefined || typeof p[1] === "string")` extracts, Lean Type mismatch.
  - Equivalent survivors (accepted): S4 tuple length check dropped (a tuple predicate of another length is not assignable, an optional/rest tuple is TSL-E115 first); S5 `receiver === null` admitted (a `filter` always has a receiver); S6 map `plain` check dropped (an ES `Map` holding `unknown` is refused TSL-E101 at its own use; no predicate turns a `Map` into a `Record`).
- Findings (changes requested):
  - [x] F1 resolved (base refuses every narrowing shape probed).
  - [x] F2 resolved.
  - [ ] **F3 (test gap, soundness guard): three reachable branches of `keepsElement`/`sameType` have no killing test.** The implementer's list ("no survivors") did not mutate them. Add refused rows (code, line, message) to `packages/front/test/fixtures/unknown-record-entries/refused.ts` for the three shapes above (an optional receiver narrowed past its payload; a `Record<string, unknown>` element narrowed to `Record<string, string>`; an optional element narrowed to another optional), and record S1–S3 as killed by them.
  - [ ] Nit: the implementer's previous entry is stamped `16:05Z`, before the review it answers (`16:55Z`); stamp entries in order.
- Not run (bounce before §9 step 5): rebase, R4, pre-merge gate.

### 2026-12-18T16:25Z · wf114-impl-T-P6-74 · in-progress → review (review finding F3, nit)
- Timestamps (nit): this entry is stamped in UTC from `date -u`. The two reviewer entries above appear to be stamped in local time (+01:00) with a `Z` suffix: the review commits are 15599a9af at 16:42+01:00 (15:42Z, entry stamped `16:55Z`) and 2612d2c90 at 17:06+01:00 (16:06Z, entry stamped `17:20Z`). My `16:05Z` entry was in UTC (its commit 3233ac018 is at 17:00+01:00, 16:00Z), so it did follow the first review (15:42Z). My first entry's `17:10Z` was wrong: its commit 1960c2935 is at 15:34Z. I have not edited earlier entries. By commit time the order is impl 15:34Z, rev 15:42Z, impl 16:00Z, rev 16:06Z, this entry about 16:25Z.
- Did (commit 86fb94af1):
  - [x] **F3**: three refused rows in `packages/front/test/fixtures/unknown-record-entries/refused.ts`, each asserted with code, line and message in `packages/front/test/unknown-record-entries.test.ts` (TSL-E101, "an argument of the library call `lib:es/ReadonlyArray#prototype.filter`"):
    `presentStringPairs` (l.56, an optional pair narrowed past its payload to `readonly [string, string]`), `stringRecords` (l.60, `Record<string, unknown>` narrowed to `Record<string, string>`), `optionalStringPairs` (l.64, an optional pair narrowed to `readonly [string, string] | undefined`). No source change.
  - [x] Nit: see Timestamps above.
- Mutations (each applied alone to `packages/front/src/lower/unknown-uses.ts` with `$SCRATCH/wf114-impl-T-P6-74-fix/mut-f3.py`, then restored; suites front unknown-record-entries, unknown-passthrough-params, unknown-holder-records, object-entries-records; mutation → killing test):
  - S1 `keepsElement` option branch `sameType(elem.some, t.elem, w)` dropped → `presentStringPairs is refused TSL-E101 at line 56`, `optionalStringPairs is refused TSL-E101 at line 64`;
  - S2 `sameType` map case value comparison dropped → `stringRecords is refused TSL-E101 at line 60`;
  - S3 `sameType` option case → `true` → `optionalStringPairs is refused TSL-E101 at line 64`.
  - S4-S6: the reviewer accepted them as equivalent. No change.
- Gates:
  - `npx vitest run packages/front/test/unknown-record-entries.test.ts` → exit 0 (43 tests)
  - pre-review gate: `npx vitest run packages/front` → exit 0 (181 files, 9004 tests); `npx vitest run packages/translate` → exit 0 (205 files, 3319 tests); `npx vitest run packages/cli` → exit 0 (41 files, 927 tests). No check-step input changed: the change is a front test fixture only, and no regenerated artifact or corpus file moved.
  - cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` 759 tasks valid (20 warnings, stale tracker on the branch by design); `node scripts/check-plan.mjs --touches-diff T-P6-74` 28 paths, all inside touches on main.
  - `pnpm check` exits 0: deferred to §9 step 5.
- Baseline-only: n/a (no full run by the implementer, §7). Flakes: none. Load 7-15 throughout.
- Tree: 86fb94af1 (base main 9d093508a).
- Open: none. Next: reviewer re-checks F3 (S1-S3), then §9 step 5.

### 2026-12-18T16:46Z · wf114-rev-T-P6-74 · review (approved (train), third review)
- Timestamps: this entry is in UTC (`date -u`); the implementer's reading of my two earlier stamps (local +01:00 written with `Z`) is correct, so the earlier entries are not rewritten and the nit is closed.
- Reviewed tree 89f8a16d0 (F3 fix 86fb94af1, test-only; base main 9d093508a). §9 step 1: `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; `node scripts/check-plan.mjs --touches-diff T-P6-74` → exit 0, 28 paths, all inside touches on main. F3 rows read against the three shapes of the second review: they are exactly those shapes, asserted with code, line and message.
- Acceptance re-run (clean worktree): `npx vitest run packages/front/test/unknown-record-entries.test.ts packages/translate/test/unknown-record-entries.test.ts` → exit 0 (2 files, 48 tests); `npx vitest run packages/front/test/unknown-passthrough-params.test.ts packages/front/test/object-entries-records.test.ts packages/translate/test/unknown-passthrough-params.test.ts packages/translate/test/object-entries-records.test.ts` → exit 0 (4 files, 73 tests).
- Finding-specific mutations (reviewer's own script, each alone on `unknown-uses.ts`, `npx vitest run packages/front/test/unknown-record-entries.test.ts`, restored, `git diff` empty after):
  - S1 `keepsElement` option branch → `elem.k === "option"` (payload comparison dropped) → KILLED by `presentStringPairs` (l.56) and `optionalStringPairs` (l.64);
  - S2 `sameType` map case value comparison dropped → KILLED by `stringRecords` (l.60);
  - S3 `sameType` option case → `true` → KILLED by `optionalStringPairs` (l.64);
  - S7 (new, independent) `sameType` tuple case element comparison dropped (length kept) → KILLED by `stringPairs` (l.41), `presentStringPairs`, `optionalStringPairs`.
  - Survivors: none new (S4-S6 accepted as equivalent in the second review).
  - [x] **F3 resolved.** [x] Nit resolved.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0, 759 tasks valid (20 warnings; stale tracker on the branch by design).
- §9 step 5 (train): rebase onto main 9d093508a is a no-op (merge-base = main HEAD). Reviewer duty R4, in order: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` exit 0 → `node --experimental-strip-types scripts/gen-corpus-lean.mjs` exit 0 → `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` exit 0 (verdict pass; TSL-C3 273/335, 81.49 %); goldens, Lean corpus and digest byte-identical to the branch (no regeneration commit; claims part unchanged from the first review's R3 diff); the untracked-by-touches `.reports/tsl/verify/report.json` rewrite restored.
- Pre-merge gate (load 3-11 throughout): `npx vitest run packages/front` → exit 0 (181 files, 9004 tests); `npx vitest run packages/translate` → exit 0 (205 files, 3319 tests); `npx vitest run packages/cli` → exit 0 (41 files, 927 tests); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one command per module, each exit 0 "all steps passed": 50-lake-tslean, 51-lake-tslean-tests, 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 79-source-maps, 80-drt-pr, 88-census-generality-fresh, 89-generality-proofs, 90-report-claims.
- hub packages/front/src/lower/expr.ts: clean (shared; no other claimed/in-progress/review task lists it on main, so no co-holder branch to merge-tree against).
- Flakes: none. Full gate: not run (merge train §9.1; no solo exception: no §7 (a)/(b) path, not an exit task). `pnpm check` exits 0: left to the train.
- Verdict: approved (train)
train: ready

### 2026-12-18T17:35Z · wf114-train-1 · review → in-progress (changes requested: merge train wf114-train-1 full gate red)
- Train wf114-train-1 (§9.1) carried T-P6-74 alone at a524b48e0 (stack = fast-forward of main 9d093508a; R4 re-run on the stack top: TSIR goldens, Lean corpus and digest byte-identical, no regeneration commit). Full gate `pnpm check` on the stack top: **exit 1**, Test Files 4 failed | 589 passed, Tests 7 failed | 17465 passed (load 9-56 during the run).
  - Baseline (not this task): 3 KNOWN-FAILURE `tests/differential/evaluate-decision.differential.test.ts`.
  - **This task (deterministic):** `packages/tsir/test/version.test.ts` › "golden apps__field-path-project.tsir.json, stripped of its forms and of `hoisted`, decodes to the same value under tsir/0.2, tsir/0.1 and tsir/0 …" and `packages/tsir/test/form-migration.test.ts` › "(b) stripping every form from every golden and decoding as tsir/0.2 re-derives exactly the recorded forms" and "(b) the same over the pkg: calls …": `Error: ts-lean/tsir: libCall lib:es/ObjectConstructor#fromEntries at apps/field-path-project.ts:132: no call form accepts this call (an 'Object.fromEntries' result that is not a string-keyed plain object ('Record<string, V>')); a tsir/0.2 document read under tsir/0.3 derives each ES form with selectForm` (`validateLibCall`, packages/tsir/src/schema.ts:363). The regenerated golden's new `Object.fromEntries` call (projectRec/project) is not re-derivable by `selectForm` when its forms are stripped and read as tsir/0.2.
  - Consequent: `tests/mutation-enumerate.test.ts` › "enumerates packages/tsir/src/ids.ts with the real run's options and runs no mutant" fails because its Stryker dry run runs the tsir suite and hits the same version.test.ts case ("There were failed tests in the initial test run").
- Bisect (targeted, §9.1 step 5): `npx vitest run packages/tsir/test/version.test.ts packages/tsir/test/form-migration.test.ts` on main 9d093508a → 2 passed (200 tests); on a524b48e0 → 2 failed (3 failed | 197 passed). Reproduced; not a load flake.
- Changes requested:
  - [ ] Make the field-path-project golden pass the tsir form-migration/version re-derivation (the `Object.fromEntries` at apps/field-path-project.ts:132: either `selectForm` derives its form from the stripped document, or the tests' expectation changes with a reason). `packages/tsir/**` is outside this task's touches on main: amend touches per §6.3 first. Re-run the whole `packages/tsir` vitest suite and `tests/mutation-enumerate.test.ts` in the pre-review/pre-merge gate (the earlier pre-merge gate ran front, translate and cli only).
- Branch left at its head; not merged. Next: implementer.

### 2026-12-18T17:44Z · wf114-impl-T-P6-74 · in-progress → review
- Did (train wf114-train-1 finding): cause: the legacy legs of `packages/tsir/test/version.test.ts` and `form-migration.test.ts` (b) strip the tsir/0.14 plain marker of every `map` and decode the form-stripped golden as tsir/0.2, so `selectForm` re-derives each form over unmarked types. T-P6-46's `Object.entries:record` / `Object.fromEntries:record` accept only a `map` marked `plain`; an unmarked `map` is an ES `Map`, so no form accepts them. This task's `apps__field-path-project` golden is the first corpus golden that holds them (1 entries:record, 4 fromEntries:record). No pre-0.14 producer could write such a document, so the decoder's refusal is correct. I changed the tests' expectation and left the decoder and `selectForm` alone (`packages/tsir/src/**` untouched, so §7 (a) does not apply):
  - plan commit f0789cf93 on main: `plan(amend): T-P6-74 touches +packages/tsir/test/version.test.ts +packages/tsir/test/form-migration.test.ts` (no active task held them; check-trackers exit 0; lock released by the script's trap). Branch rebased onto f0789cf93.
  - `version.test.ts`: `PLAIN_MARKER_FORMS` plus `holdsPlainMarkerForm`. For a golden that holds one, the tsir/0.2, tsir/0.1 and tsir/0 legs now expect the refusal naming the `ObjectConstructor#entries|fromEntries` call. Every other golden still decodes to the same value. The 0.3 to 0.10 legs are unchanged and pass.
  - `form-migration.test.ts`: (b) and (b, pkg) run over `legacyNames`, the goldens without a `:record` form. The new test (b') takes each such golden (it pins field-path-project) and checks three things: its stripped tsir/0.2 reading is refused at the call; every other ES form re-derives checker-free over the unmarked types; and each `:record` call derives null over the unmarked types and derives its recorded form over the marked golden types.
  - commit 2e69c12aa.
- Mutations (backup copies restored with cp, `git status` clean after; `npx vitest run packages/tsir/test/version.test.ts packages/tsir/test/form-migration.test.ts`):
  - version.test branch → `if (false)` → KILLED by `golden apps__field-path-project.tsir.json, stripped of its forms …`;
  - form-migration `legacyNames = goldenNames` → KILLED by both (b) tests;
  - form-migration `plainMarkerNames = []` → KILLED by (b');
  - form-migration `PLAIN_MARKER_FORMS` without `Object.fromEntries:record` → KILLED by (b');
  - src probe `plainObjectOf` ignores `plain` (forms.ts, restored) → KILLED by (b') and by the field-path-project version test;
  - SURVIVOR (equivalent): version.test `PLAIN_MARKER_FORMS` without `Object.fromEntries:record`. The set only classifies whole goldens, and the one golden that holds a fromEntries:record also holds an entries:record. The per-call set is covered by (b'), which kills the same mutation.
- Gates (load 22-48; tree e33ac86d9 at 2e69c12aa, base main f0789cf93):
  - `npx vitest run packages/tsir/test/version.test.ts packages/tsir/test/form-migration.test.ts` → exit 0 (2 files, 201 tests); on the pre-fix tree it gave 3 failed | 197 passed, which reproduces the train finding.
  - pre-review gate: `npx vitest run packages/tsir` → exit 0 (34 files, 2091 tests); `npx vitest run tests/mutation-enumerate.test.ts` → exit 0 (36 tests; its Stryker dry run runs the tsir suite; load 22.28 at start, no other Stryker run on the machine).
  - packages front, translate and cli: no source change since the third review's runs of 89f8a16d0 (front 9004, translate 3319, cli 927 tests, all exit 0). The only diff since then is the two tsir test files and this task file, so I did not re-run them.
  - No check-step input changed: tests only, no regenerated artifact moved.
  - cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0 (759 tasks valid, 20 warnings, stale tracker on the branch by design); `node scripts/check-plan.mjs --touches-diff T-P6-74` exit 0 (30 paths, all inside touches on main).
  - `pnpm check` exits 0: deferred to §9 step 5 / the merge train.
- Baseline-only: n/a (no full run by the implementer, §7). Flakes: none.
- Deviations: 1. Scope widened by a §6.3 amendment into packages/tsir tests (second package beyond front/translate: logged as estimate miss). Accepted: the train finding required it.
- Open: none. Next: the reviewer or train re-runs the whole `packages/tsir` suite and `tests/mutation-enumerate.test.ts` in the pre-merge gate, then the full gate.

### 2026-12-18T18:17Z · wf114-rev-T-P6-74 · review (approved (train), fourth review: train wf114-train-1 finding)
- Reviewed tree dea090418 (fix 2e69c12aa, tests only: `packages/tsir/test/version.test.ts`, `packages/tsir/test/form-migration.test.ts`; base main f0789cf93 = merge-base, main unmoved, rebase a no-op). §9 step 1: `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; `node scripts/check-plan.mjs --touches-diff T-P6-74` → exit 0, 30 paths, all inside touches on main (the two tsir test files added by plan commit f0789cf93). `packages/tsir/src/**` untouched: no §7 (a) solo exception.
- Deviation judged: the expectation change is not a weakened gate (§11.4). A `:record` form requires the tsir/0.14 `plain` marker, which no tsir/0.2/0.1/0 document can carry, so the legacy decode's refusal is the correct reading; the carve-out is by form (`Object.entries:record`, `Object.fromEntries:record`), every other golden keeps the equality leg, the 0.3-0.10 legs still cover field-path-project, and (b') pins the refusal message plus the per-call derivation (null unmarked, recorded form marked). Accepted. Estimate miss (second package) accepted.
- Acceptance re-run: `npx vitest run packages/tsir/test/version.test.ts packages/tsir/test/form-migration.test.ts` → exit 0 (2 files, 201 tests); `npx vitest run` over the six task/T-P0-46/T-P6-46 front and translate files → exit 0 (6 files, 121 tests).
- Reviewer mutations (own script, each alone, backup restored with cp, `git status` clean after; `npx vitest run` of the two tsir files):
  - M1 version `holdsPlainMarkerForm` → always true → KILLED (every other golden's legacy leg);
  - M3 form-migration (b') null check over the marked call (`withoutPlainMarkers` dropped) → KILLED by (b');
  - M5 form-migration `legacyNames` filter inverted → KILLED by both (b) tests;
  - Survivors, equivalent: M2 version `object.k === "libCall"` dropped (only libCall nodes carry a `form` with those values); M4 (b') other forms derived over the marked resolver (non-`:record` forms do not read the marker); M6 (b') `:record` forms derived over the unmarked resolver (the call's operand/result map types are inline and carry the marker, so the resolver choice is inert on this corpus). Nit, not blocking: the (b') title's "over the marked ones" is carried by the call's inline types, not by `marked`.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0, 759 tasks valid (20 warnings; stale tracker on the branch by design).
- §9 step 5 (train): R4 in order, `gen-tsir-goldens.mjs` exit 0 → `gen-corpus-lean.mjs` exit 0 → `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` exit 0 (verdict pass); goldens, Lean corpus and digest byte-identical (no regeneration commit); `report.json` rewrite restored.
- Pre-merge gate (load 22-42): `npx vitest run packages/tsir` → exit 0 (34 files, 2091 tests); `packages/front` → exit 0 (181 files, 9004 tests); `packages/translate` → exit 0 (205 files, 3319 tests); `packages/cli` → exit 0 (41 files, 927 tests); `npx vitest run tests/vitest-projects.test.ts tests/mutation-enumerate.test.ts` → exit 0 (2 files, 43 tests; started at load 23.5, no Stryker-class process live); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one per command, each exit 0: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 79-source-maps, 80-drt-pr, 88-census-generality-fresh, 90-report-claims.
- hub packages/front/src/lower/expr.ts: clean (no co-holder on main).
- Flakes: none. Full gate: not run (merge train §9.1; no solo exception). `pnpm check` exits 0: left to the train.
- Verdict: approved (train)
train: ready

### 2026-12-18T19:19Z · wf114-train-2 · review → done
- Train wf114-train-2 (§9.1) carried T-P6-74 alone at 149f20079 (stack = fast-forward of main f0789cf93, no rebase needed; main unmoved during the gate). R4 on the stack top in order: `gen-tsir-goldens.mjs` exit 0 → `gen-corpus-lean.mjs` exit 0 → `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` exit 0 (verdict pass); goldens, Lean corpus and digest byte-identical, no regeneration commit; `report.json` rewrite restored.
- full gate: train wf114-train-2, `pnpm check` exit 0 ("run-check: all steps passed"; Test Files 1 failed | 592 passed, Tests 3 failed | 17470 passed: the 3 failures are the baseline KNOWN-FAILURE evaluate-decision.differential tests, baseline-only; load 21-41 during the run). Ticks "`pnpm check` exits 0".
- Flakes: none.
