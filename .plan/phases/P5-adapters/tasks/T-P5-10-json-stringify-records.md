---
id: T-P5-10
title: "JSON.stringify of exact records: the runtime key order"
phase: P5
lane: adapters
status: review
owner: wf12-impl-T-P5-10
claimed_at: 2026-11-30T06:40:53Z
size: M
priority: normal
depends_on: [T-P5-06]
human_gate: null
touches:
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/translate/src/adapters/json.ts"
  - "packages/translate/src/facade.ts"
  - "lean/TsLean/Lib/Json.lean"
  - "packages/front/test/adapter-json.test.ts"
  - "packages/translate/test/adapter-json.test.ts"
  - "spec/components/011-effect-adapter.md"
  - "spec/README.md"
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/src/expr.ts"
  - "packages/front/test/fixtures/adapter-json/**"
  - "packages/translate/test/sourcemap.test.ts"
  - "fixtures/apps/json-keys.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/drt/pr.json"
kpis: [TSL-C1]
adrs: [ADR-EL-016]
evidence: []
ccr: CCR-EL-254
---

# T-P5-10 — JSON.stringify of exact records: the runtime key order

## Goal

`JSON.stringify(r)` of an exact record value (and of arrays, tuples and options of them, aliases and string enums followed) is modelled, with the JSON key order equal to the value's RUNTIME key order, and refused (left the opaque external) wherever that order is not known.

## Why

T-P5-06 modelled only primitives, arrays and tuples (EL-COMP-011 §12). A record's JSON text follows the object's insertion order: `const p: Point = { y: 1, x: 2 }` prints `{"y":1,"x":2}`, while the TSIR record and its Lean structure carry only the declared field order. Exactness (R-Exact) fixes the key SET, not the order. Also the facade rows receive the call's types without the declaration table, so an alias or enum argument stays opaque today.

## Read first

- `.plan/phases/P5-adapters/tasks/T-P5-06-json-adapter.md` (the handoff entry)
- `spec/components/011-effect-adapter.md` §12
- `spec/components/007-ownership-tier1.md` §6

## Deliverables

- a key-order judgement (e.g. every value of the record type is built by literals spelled in declaration order, or a canonical order proof), the record encoder per record declaration, the declaration table passed to the facade row
- tests, and corpus DRT coverage of a record whose literal order differs from its declaration order (it must stay opaque or be ordered correctly)

## Instructions

1. Pass the type resolver to `FacadeCall` (coordinate with whoever owns `packages/translate/src/expr.ts` at the time).

## Acceptance criteria

- [x] an exact record serializes as Node does on a corpus example, DRT green; a literal spelled out of declaration order is never mis-serialized
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Integer-like keys (`"1"`, `"10"`) are ordered first and numerically by `OrdinaryOwnPropertyKeys`, whatever the insertion order.
- An optional field absent at runtime is omitted, one present with `undefined` is omitted too (`SerializeJSONObject` step 8).

## Out of scope

- `JSON.parse` (T-P5-09)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T09:10Z · wf12-impl-T-P5-10 · claimed → in-progress → review
- Did: `JSON.stringify` of exact records, in the RUNTIME key order. Key-order judgement (Deliverable 1): a record is modelled only where its order is known from how the value was built: an object literal (TSIR `object`, no spread) at every nesting level where a record sits; members in spelling order, array index keys first in ascending numeric order (`OrdinaryOwnPropertyKeys`, Pitfall 1); an array of records only as an array literal whose item literals list their keys in one order; a `null`/`undefined` value of a record type and `[]` are never serialized (declaration-order encoder, recursion refused); an optional or `T | undefined` field omits its `none` (Pitfall 2: absent and present-`undefined` are both `none` in Lean and both omitted in JSON), `T | null` prints `null`; an optional `T | null` field, a key named twice, an undeclared key, a lone-surrogate key, a union, and every record read from elsewhere (parameter, local, field, call, conditional) stay the opaque external. Aliases are followed and string enums serialize as strings (Goal). Code: `packages/tsir/src/builtins/forms.ts` (`jsonStringifyShape` / `JsonShape` / `JsonWitness`; `FormCall.argExprs`, `TypeResolver.fields`, `declResolver` gains `fields`, `deriveLibCallForm` passes the expressions); `packages/front/src/lower/expr.ts` (`formCallOf` passes `argExprs`, `typeResolverOf` gains `fields`); `packages/translate/src/facade.ts` (`FacadeCall.types` / `argExprs` / `lean`, instruction 1); `packages/translate/src/expr.ts` (passes them, the binder from the name supply); `packages/translate/src/adapters/json.ts` (`encoderOf(shape, lean)`, re-derives the front's shape, refuses `TSL-E500` otherwise); `lean/TsLean/Lib/Json.lean` (`brace`, `member`, `optMember`, `object` + 4 `#guard`s against Node). Spec: EL-COMP-011 rev 1.6 §12, spec/README rev 1.253, CCR-EL-254. Corpus: `fixtures/apps/json-keys.ts` gains `pointLine`, `pointLineYFirst` (same record `RecordXY` declared x,y, literal spelled y,x: the out-of-declaration-order case), `auditEntry` (nested out-of-order record, optional `undefined` omitted, nullable, index keys `10`/`2`), `labelledScores` (array of records).
- Acceptance:
  - corpus DRT: `pnpm ts-lean drt --profile pr --only v:apps/json-keys.ts --pin .reports/tsl/drt/pr.json --out .tmp/drt-json` → exit 0, PASS: 13 functions, 2600 cases, agree 1936, outside 664 (nonIntegral 341, unsafeNumber 323), divergences 0, flaky 0, harness 0; pin 13 held, 0 rises, 0 stale
  - mis-serialization guard (mutation): encoder forced to DECLARATION order → DRT 213 divergences (FAIL); front `adapter-json.test.ts` 5 failed. Also killed: index keys not first (1 failed), `omitNone` always false (1 failed), mixed-order array literals admitted (2 failed), unknown witness admitted in declaration order (2 failed). Survivors: none found.
  - `pnpm vitest run packages/front/test/adapter-json.test.ts packages/translate/test/adapter-json.test.ts packages/translate/test/facade.test.ts packages/translate/test/name-capture.test.ts packages/translate/test/sourcemap.test.ts` → exit 0, 119 passed; `pnpm vitest run packages/tsir/test` → 26 files, 1829 passed
  - `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, 352 declarations, 277 translated, 0 refused by the translator, 586 PROVEN
  - `pnpm check` (detached, tree `aed8f825`) → exit 1, vitest only: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests + `packages/translate/test/scale-translate.test.ts` "5,000 methods of one class" (timing ratio 3.02 vs < 3, load ~35; the T-TRK-38 load flake); re-run alone `pnpm vitest run packages/translate/test/scale-translate.test.ts` → 5 passed (loadavg 20.89 before, 20.04 after). Every check step ok (89 ok, including 72, 74, 77–80 DRT pin 107 held / 0 rise / 0 stale, 83–85, 90). The previous full run (one commit earlier) found a real failure, fixed: `name-capture.test.ts` (T-P2-40) flagged the projection binder `r` as neither source nor invented; it now comes from the name supply (`FacadeLean.fresh`).
  - cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (544 tasks valid; warnings: stale trackers by design, active overlaps below); `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-corpus-lean.mjs --check` → 138 byte-identical (determinism); `node scripts/check-lean-axioms.mjs TsLean` → clean; `node scripts/check-builtin-ids.mjs` → ok; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
  - `git diff --name-only main...HEAD` → only `touches` (as amended); no tracker edits
- Tree: `aed8f825` (before this entry); base `ac7cd803` (main)
- Baseline-only: yes (3 KNOWN-FAILURE tests + 1 timing flake re-run alone)
- Regenerated artifacts: TSIR goldens (json-keys + 7 modules whose `a:trust-N` ids shift by 4), Lean corpus (JsonKeys, Oracle, Shapes: 3 new canonical shapes), digest. Digest claims part vs main: `register` + `a:trust-35..38` (numberInput, the new exports' numeric parameters; none removed), `summary` declarations 345 → 352, extracted/translated/built 270 → 277; `verdict`, `steps`, `theorems` unchanged. DRT pin `.reports/tsl/drt/pr.json` re-pinned (`pnpm ts-lean drt --profile pr`, 20803 cases, PASS): 8 module hashes, 4 new declarations, no outside count change on any existing declaration.
- Deviations:
  1. Scope amendment (§6.3): `packages/translate/src/expr.ts` (instruction 1 requires it: the only `FacadeCall` builder), `packages/front/src/lower/expr.ts` (the form is judged at lowering: without the argument expressions the front could only keep records opaque or admit them blindly), the adapter-json fixture, the corpus module and its regenerated artifacts, `sourcemap.test.ts` (corpus totals 113 → 117 functions, 151 → 154 types), `spec/README.md`, `.reports/tsl/drt/pr.json` (T-P4-14: a TSIR change re-pins). V10 for expr.ts: plan commit `ac7cd803` on main adds T-P5-10 to `depends_on` of T-OUT-23, T-VAL-08, T-FLOW-31, T-FLOW-32, T-BLT-37 (all todo).
  2. Active overlap (V9 warning, not an error): T-BLT-35 (`wf12-impl-T-BLT-35`, packages/translate/src/expr.ts) and T-CHK-45 (`wf12-impl-T-CHK-45`, packages/front/src/lower/expr.ts) were claimed seconds before this task (06:40:43/45Z vs 06:40:53Z); my edits there are small and additive (one `FacadeCall` literal in the libCall case; `formCallOf`'s two returns and `typeResolverOf`'s `fields`): whichever merges second rebases. Also overlaps T-P0-48 on regenerated goldens (exempt) and T-P2-33 on spec/README (append-only).
  3. "The record encoder per record declaration" (Deliverable 1) is per CALL SITE: the order is a property of the value, not of the type (`pointLine` and `pointLineYFirst` share one record and print different orders), so one encoder per declaration would be wrong for one of them. The encoder is inline (`TsLean.Json.object [member … | optMember …]`, projections `fun (r_n : T) => r_n.f`).
  4. `FacadeCall.types/argExprs/lean` are optional fields so the other rows and `facade.test.ts` stay unchanged; without them the JSON row admits no record. `model-run.ts` (module-constant reference run) still answers `Undecided` for a record: not in touches, and a module constant that stringifies a record keeps its emission (the reference run decides emission only).
- Open: R-Exact (EL-COMP-007 §6) refuses an enum-typed LOCAL as a record field value (`{ level: l }`, `TSL-E305`) and an enum-typed parameter as a top-level argument; that is the exactness rule's, not this form's (no task filed: unchanged behaviour). A record held in a `const` bound to a literal stays opaque (a local-definition witness would extend coverage).
- Next: reviewer rebases and re-runs the generators (TSIR goldens → Lean corpus → digest) and re-pins `pr.json` if main's TSIR moved.
