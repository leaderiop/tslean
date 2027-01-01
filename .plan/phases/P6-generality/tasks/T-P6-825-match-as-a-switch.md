---
id: T-P6-825
title: "`Match` of effect over a tag or over literals is refused, though it is a switch: 15 declarations of qadi's core and 2 behind them"
phase: P6
lane: front
status: review
owner: obj-O7
claimed_at: 2027-01-01T11:43Z
size: L
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/src/adapters/effect-match.ts"
  - "packages/front/test/effect-match.test.ts"
  - "packages/front/test/fixtures/effect-match/**"
  - "packages/translate/test/effect-match.test.ts"
  - "scripts/effect-releases-programs.mjs"
  - "scripts/effect-releases.mjs"
  - "tests/effect-releases.test.ts"
  - "tests/import-layers.test.ts"
  - "vitest.config.ts"
  - "docs/unsupported-features.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/changes/CCR-EL-837.md"
  - "packages/front/src/adapters/effect-match-place.ts"
  - "packages/front/src/lower/case-label.ts"
  - "packages/front/src/lower/expr/callback-place.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/diagnostics.ts"
  - "spec/components/011-effect-adapter.md"
  - "spec/components/009-discriminated-unions.md"
  - "packages/translate/test/fixtures/effect-match/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/**"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "tests/mutation-scope.test.ts"
  - ".plan/mutation-scope.json"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "packages/translate/test/recorded/89934eb763cc39027ddd30eb8c19573434609c893659ec3c414da4de9b1bf420.json.gz"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/census/qadi-e2e.json"
  - ".github/README.md"
  - ".plan/KPI-GATES.md"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/lower-panic-fixtures.test.ts"
  - "packages/front/test/fixtures/panic-match/**"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: CCR-EL-837
---

# T-P6-825 — A `Match` over a tag or literals is the switch that it says

> **Filed 2027-01-01 under PROTOCOL §16** (O5) by obj-O7, on the order of the coordinator.

## Goal
`Match.type<T>().pipe(…)` and `Match.value(x).pipe(…)` are accepted where their meaning is exactly a `switch` over a tag or over literals, in every release of effect that was compared with our rows. Every other form stays refused, with the reason.

## Trial (2027-01-01, qadi's core at the pinned commit)
Each `Match` of 14 files written as a `switch` in a copy (32 declarations; `PortDoubles.ts`, `SinkCodec.ts` and `Walk.ts` left out): 15 are checked by Lean, and 2 that use them, 115 to 132 of 995. Lean rejects none, and no new Lean is needed. The other 17: 4 call a function in a field of a record (`cases.HasRole(p)`, `TSL-E214`), 7 meet a refused type, 4 use a refused declaration (one of them a schema as a value), 1 calls the value of a call (`TSL-E213`), 1 uses `Metric`.

## Scope
- Accepted: `tagsExhaustive({…})`, `when` and `whenOr` with literals, `exhaustive`. Each arm is a function written in place, with at most one parameter.
- `whenOr(...names, f)` only where `names` is a constant whose literals are known.
- Refused, each with a message of its own: a predicate, an object or an array as a pattern, `tags`, `tag`, `orElse`, `not`, `option`, `result`, a spread, an arm that is not written in place or has more parameters, a tag twice, `__proto__` as a written key. Where the releases differ, the message names them.
- A getter as `_tag`: by the rule of T-P6-811, one row.
- Next small step, not here: `tag("A", "B", f)`, `discriminatorsExhaustive`, and `orElse` with a function in place, which are plain switches too.

## Instructions
1. EL-COMP-011 has what `Match` does, and `scripts/effect-releases-programs.mjs` the 41 programs as rows, run on 4.0.0-rc.117, 4.1.2 and 4.2.3.
2. The lowering, without new Lean. T-P6-821 and T-P6-819 change the front at the same time: build on main after both if they are near, and ask place 1 for the round.
3. After the landing, count qadi once more: 115 against the new number.

Reviewer: ab8aa09ce4c03d8c2.

## Handoff

### 2027-01-01T13:35Z · obj-O7 · claimed → review (head 45ad92492, five commits on 95f11c21e)
- **Did.** `Match.type<T>().pipe(…)` as the constant of a module and a returned `Match.value(x).pipe(…)` are the `switch` that they say: `tagsExhaustive`, and `when` and `whenOr` with literals, closed by `exhaustive`. No new Lean; the TSIR is that of the written `switch`. Every other form is refused with its reason (EL-COMP-011 §4.1, CCR-EL-837).
- **A constant with `Match.type` holds no state**, as an arrow function holds none (`module-init.ts#readsState`).
- **Releases.** 43 programs run on 4.0.0-rc.117, 4.1.2 and 4.2.3. Six differ between them; they are named in `scripts/effect-releases.mjs`, and no accepted form meets one.
- **Lists.** The two new modules of the adapter are in the closed lists of INV-EL-021, in BEH-EL-025 and in the mutation scope.
- **Recordings.** The longer hint of `TSL-E401` changed two: schema-tagged-struct here, and getter-of-a-variant in fbd3e0a62 by landing place 1.
- **Mutants by hand:** 14, all killed, 7 of them only after a new row; the control passes.
- **Run on the code of this head:** static-steps and source-readers, both test files of `Match`. Before a field was renamed and the lists were completed: corpus (161), goldens (54), 378 neighbouring front tests.
- **Number:** 132 of 995 declarations of qadi's core are extracted, 115 before, by the front end alone. Counted again after the landing.
- **Review** (ab8aa09ce4c03d8c2, yes at 45ad92492): about 30 functions in Lean against Node, equal; some 70 forms through front and translator; 15 mutants. **Open:** two guards have no row that fails without them, the type of the parameter in `matcherFunction` and the added properties in `readsState`. The rows come with T-P6-827.
- **Not run by me or the reviewer:** the whole suites, and anything on a joined tree.
- **Left out:** `tag("A", "B", f)`, `discriminatorsExhaustive` and `orElse`. The count of T-P15-03 says that qadi would gain nothing from them.

### 2027-01-01T13:55Z · obj-O7 · why the committed counts of qadi change
- **`.reports/tsl/census/qadi.json`** (each file of qadi opened as its own project): 128 of 986 declarations are extracted, 112 before. The 16 new ones are `traceShapeOf`, `claimOf`, `explanationChildrenOf`, `fieldStrategyText`, `knownCombiningText`, `CONTAINMENT_KEEP`, `describeEncodeRefusal`, `encodeRefusalAnnotations`, `encodeRefusalPath`, `matcherChildrenOf`, `refOf`, `childrenOf`, `fieldsOf`, `matcherOf`, `describeRemotePortFailure` and `mayHoldNonFinite`. Each is a `Match` of §4.1 or uses one. None is newly refused. 20 pass their `Match` and are refused for a later reason. Landing place 1 compared both files function by function and commits the new one.
- **`.reports/tsl/census/qadi-e2e.json`** (the whole core as one project) and its sentence in `.github/README.md` and `.plan/KPI-GATES.md`: 132 of 995 by the front end, 115 before. The same 16, and `refusal` of `PortWireEncode.ts`, which needs what another file declares. What Lean accepts of them comes from the run of landing place 1.

### 2027-01-01T14:22Z · obj-O7 · the new functions of qadi against Node, and a fault that the panic sweep found
- **Source:** the pinned qadi (e0365e0d), ts-lean at 90a980378, seed 0x5eed4050, 200 drawn inputs for each function, by `compareProjectWithNode` run on one function at a time. qadi needs `verbatimModuleSyntax` off for it; its sources were not changed, but for the one function named below.
- **No difference in 17 functions.** 3,405 inputs, of them 2,974 compared and equal; none threw. 431 are outside the model:

| Function | Inputs | Equal | No Lean for a library function | Number not whole or too large |
|---|---|---|---|---|
| `describeEncodeRefusal` | 200 | 61 | 112 | 27 |
| `encodeRefusalAnnotations` | 200 | 40 | 143 | 17 |
| `refusal` | 200 | 68 | 101 | 31 |
| `fieldsOf` | 205 (5 from qadi's tests) | 205 | 0 | 0 |
| `mayHoldNonFinite`, through a function of our own in a copy that applies its result | 200 | 200 | 0 | 0 |
| each of the other 12 | 200 | 200 | 0 | 0 |

- **Not compared:** the 19 calls that qadi's own tests make of `childrenOf`. With them drt runs out of 8 GB of memory (T-P6-831).
- **The fault.** `givesUndefined` read the result type of an arm outside of `certain(…)`. If the checker fails at that read, the function was accepted with a `return undefined` behind the `switch`, and must be refused. Without such a failure nothing is wrong. Found by the sweep of landing place 1's gate; the new project `panic-match` is red before the repair. The source scan of the sweep now finds the form `certain(() => … signatureShape(…)).returnType` in any file, and this was the only one.
