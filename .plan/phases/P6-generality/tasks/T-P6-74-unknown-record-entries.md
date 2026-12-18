---
id: T-P6-74
title: "`unknown`-valued records through the T-P6-46 forms and array callbacks: `Object.entries`/`Object.fromEntries` of a `Record<string, unknown>`, `map`/`filter` over `[string, unknown]` pairs, a tuple literal storing an `unknown` value, and `Object.fromEntries([])` in an `unknown` slot (TSL-E101, TSL-E116)"
phase: P6
lane: front
status: in-progress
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

- [ ] the Goal's rows extract and agree with Node — `npx vitest run packages/front/test/unknown-record-entries.test.ts packages/translate/test/unknown-record-entries.test.ts` → exit 0
- [ ] T-P0-46's and T-P6-46's tests still pass — `npx vitest run packages/front/test/unknown-passthrough-params.test.ts packages/front/test/object-entries-records.test.ts packages/translate/test/unknown-passthrough-params.test.ts packages/translate/test/object-entries-records.test.ts` → exit 0
- [ ] `fixtures/golden/tsir/manifest.json` no longer lists `v:apps/field-path-project.ts#projectRec` or `#project` under `refused`; generators re-run (TSIR goldens `gen-tsir-goldens.mjs`, check-step 72 → Lean corpus `gen-corpus-lean.mjs`, check-steps 74, 77 → digest `ts-lean verify --gate … --digest …`, `packages/cli/test/verify.test.ts`; qadi census check-step 71-census-freshness; generality census check-step 88), D-11 R3 claims diff listed
- [ ] `lake build TsLeanCorpus` and `node scripts/check-lean-axioms.mjs TsLeanCorpus` exit 0
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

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
