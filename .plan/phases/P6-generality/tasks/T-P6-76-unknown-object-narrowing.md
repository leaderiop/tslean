---
id: T-P6-76
title: "An `unknown` value narrowed to `Record<string, unknown>` (a user type predicate `isPlainObject(v)`, or `typeof v === \"object\" && v !== null && !Array.isArray(v)`) read as the plain object: the carrier's `obj` extracted to `TsLean.JsMap TsLean.Unknown` (TSL-E512)"
phase: P6
lane: translate
status: dropped
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-74]
human_gate: null
touches:
  - "lean/TsLean/Value.lean"
  - "packages/translate/src/unknown-match.ts"
  - "packages/translate/src/expr.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/unknown-object-narrowing.test.ts"
  - "packages/front/test/fixtures/unknown-object-narrowing/**"
  - "packages/translate/test/unknown-object-narrowing.test.ts"
  - "packages/translate/test/fixtures/unknown-object-narrowing/**"
  - "packages/translate/test/unknown-record-entries.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/census/generality/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
kpis: [TSL-C3, TSL-E3]
adrs: [ADR-EL-001]
evidence: []
---

# T-P6-76 — an `unknown` value narrowed to a plain object, read as `Record<string, unknown>`

> **Found by:** T-P6-74's implementer (wf114-impl-T-P6-74, 2026-12-18), PROTOCOL §6 step 5 (T-P6-74 Instructions 4:
> "if a further blocker appears, file it rather than widening this task").

## Goal

`apps/field-path-project.ts#projectRec` and `#project` TRANSLATE (T-P6-74 makes them extract): with
`const isPlainObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value)`,
`(c: unknown): number => (isPlainObject(c) ? size(c) : 0)` with `size: (v: Record<string, unknown>) => number` emits and
agrees with Node, and so does the inline guard `typeof c === "object" && c !== null && !Array.isArray(c)`.

## Why

After T-P6-74 (branch `tsl/T-P6-74-unknown-record-entries`) the front extracts `projectRec`, and the translator refuses it
`TSL-E512` at `projectRec(child, childTails)` (line 118 of the fixture): "parameter at …: an opaque type → Map<str, an
opaque type> has no conversion". The read of `child`, narrowed to `Record<string, unknown>` by `isPlainObject(child)`, is
lowered as the carrier (`TsLean.Unknown`), and the argument lands at a `Record<string, unknown>` parameter
(`TsLean.JsMap TsLean.Unknown`). The narrowing extractors of T-P0-45/T-P0-76 (`unknown-match.ts#unknownExtractor`:
`asStr`, `asNum`, `asBool`, `asArr`, `asNull`, `asUndef`) have no object case, and `lean/TsLean/Value.lean` has no
`Unknown.asObj`. `project` is refused `TSL-E507` through it. T-P2-28 (proof port of `project_empty_specs`) needs both
translated. Pinned by `packages/translate/test/unknown-record-entries.test.ts` ("the translator refuses `projectRec` only
at the argument narrowed by `isPlainObject` (T-P6-76)").

## Read first

- `packages/translate/src/unknown-match.ts` (`unknownExtractor`, the match on the carrier's constructor),
  `packages/translate/src/expr.ts#narrow`.
- `lean/TsLean/Value.lean` (`Unknown`, `asArr`; `obj` fields in [[OwnPropertyKeys]] order), `lean/TsLean/Map.lean`
  (`JsMap`, `ownEntries`).
- `packages/translate/src/convert.ts#intoUnknown` (T-P6-74's `map` case: the converse direction,
  `Unknown.obj (JsMap.ownEntries m)`).
- `packages/front/src/lower/expr.ts` (how a narrowed read of a local declared `unknown` is typed: T-P0-45).

## Deliverables

- `Value.lean`: `Unknown.asObj : Unknown → Option (JsMap Unknown)` (`.obj fs => some ⟨fs.map (fun p => (.str p.1, p.2))⟩`),
  with the lemma that `asObj (Unknown.obj (JsMap.ownEntries m)) = some m` on a string-keyed carrier (the round trip with
  T-P6-74's widening).
- Front: a read of a local declared `unknown` that the checker narrowed to `Record<string, unknown>` (a user predicate or
  the inline guard) is typed `map` of the carrier (`plain`), as `typeof v === "string"` reads are typed `str`.
- Translator: `unknownExtractor` maps that read to `TsLean.Unknown.asObj` (a wrong narrowing a model failure, as for the
  other kinds); the match form of T-P0-76 where it applies.
- Tests in task-prefixed files; flip T-P6-74's pin in `packages/translate/test/unknown-record-entries.test.ts` to
  `project` / `projectRec` `#guard` rows against Node (data with nested objects, `*`, `**`, missing paths).
- Regenerated artifacts (D-11 R3 claims diff listed): `field-path-project#projectRec` / `#project` leave the translator's
  refused list.

## Acceptance criteria

- [ ] the Goal's rows emit and agree with Node — `npx vitest run packages/front/test/unknown-object-narrowing.test.ts packages/translate/test/unknown-object-narrowing.test.ts packages/translate/test/unknown-record-entries.test.ts` → exit 0
- [ ] `lake build TsLean` and `node scripts/check-lean-axioms.mjs TsLean` exit 0
- [ ] generators re-run (TSIR goldens → Lean corpus → digest; generality census), D-11 R3 claims diff listed; `projectRec` and `project` emitted in `lean/TsLeanCorpus/`
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- An `Unknown.obj` whose field list holds a duplicate key is no carrier of a JavaScript object; `asObj` reads the codec's
  carrier as it is (T-P2-158 checks the order and uniqueness on encode).
- Do not admit a narrowing to another record type (a declared interface): only `Record<string, unknown>` (the carrier's
  own shape); a declared record's fields are not its own keys (spec 007 R-Exact).

## Out of scope

- Proofs over `project` (T-P2-28).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-18T16:40Z · wf114-impl-T-P6-74 · todo → dropped
- Did: nothing on this task. Its whole Deliverables (`TsLean.Unknown.asObj` in `lean/TsLean/Value.lean` with the round-trip
  lemma `asObj_obj_ownEntries`; the front reads an `unknown` local narrowed to `Record<string, unknown>` by a user predicate
  at the plain object where a `Record<string, unknown>` slot takes it, `expr.ts#plainObjectSlotRead`; the translator's
  `unknownExtractor` maps that read to `TsLean.Unknown.asObj`) are folded into T-P6-74 (plan(amend) commit on main adding
  `packages/translate/src/unknown-match.ts` and `lean/TsLean/Value.lean` to its touches).
- Why dropped: without it, `apps/field-path-project.ts#projectRec` and `#project` would have been the corpus's only
  translator refusals, which `packages/translate/test/oracle.test.ts`, `translation.test.ts` and `sourcemap.test.ts` hold
  at none; folding it in keeps that invariant and unblocks T-P2-28 in one merge.
- Next: nothing; T-P6-74's handoff records the tests and mutations.
