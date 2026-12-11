---
id: T-P0-45
title: "Values typed `unknown` that are only inspected (typeof / Array.isArray / hasOwn / keys / values) map to a JSON-like carrier and are emitted"
phase: P0
lane: front
status: in-progress
owner: wf46-impl-T-P0-45
claimed_at: 2026-12-11T18:57:37Z
size: L
priority: normal
depends_on: [T-P0-29]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/registry/es.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/test/**"
  - "packages/translate/src/**"
  - "packages/translate/test/**"
  - "packages/tsir/src/**"
  - "lean/TsLean/Value.lean"
  - "lean/TsLean/Object.lean"
  - "lean/TsLean/Spec.lean"
  - "lean/TsLean/Tests/**"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - ".plan/reports/P2-corpus-frontier.md"
  - ".reports/tsl/drt/pr.json"
  - "packages/drt/test/**"
  # §6.3 scope amendment (wf46-impl-T-P0-45, justified in the handoff): the R-Identity and R-Exact passes must not refuse an
  # inspection of the carrier, the use check is its own module, the catalogue golden pins the new rows, the two new
  # Lean-spawning tests are classified, the new Lean test module is imported, and the censuses/digest move with the front end.
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/front/src/ownership/identity.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
  - "vitest.config.ts"
  - "lean/TsLean/Tests.lean"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/census/generality/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
kpis: [TSL-S2]
adrs: [ADR-EL-005, ADR-EL-001]
evidence: []
ccr: CCR-EL-294
---

# T-P0-45 — Inspected `unknown` values

> **Status:** `todo` · **Size:** L · **Lane:** front (+ translate, lean facade) · **Priority:** normal
> **Depends on:** [T-P0-29](T-P0-29-recursive-named-types.md)
> **Unblocks:** [T-P2-23](../../P2-translator/tasks/T-P2-23-proof-port-gh-rerun.md)
> **CCR:** reserve the next free `CCR-EL-NNN` in the claim commit (this task changes spec/ rows).

## Goal

The 11 declarations of `json-predicates.ts` (`isPlainObject`, `isObject`, `lengthOf`, `containsValue`), `json-get-by-path.ts`
(`isPlainObject`, `getByPathAt`, `getByPath`), `json-depth-guard.ts` (`exceedsJsonDepthRec`, `exceedsJsonDepth`) and
`iterative-json-depth-guard.ts` (`isPlainObject`, `exceedsJsonDepth`) are extracted and emitted, so `lake build TsLeanCorpus` builds them and
they can be proved about. Today all 11 are `refused` with TSL-E101 in `fixtures/golden/tsir/manifest.json`.

## Why (measured 2026-09-29 by T-P2-11g on `main` `6250b57`)

- `packages/front/src/types.ts` (`mapType`): `TypeFlags.Unknown` is refused with TSL-E101 at every parameter, so no declaration that takes
  an `unknown` is translated. That is intentional for a value that is passed through opaquely ("cannot be verified in v0"), but these
  functions INSPECT the value, which is a different situation.
- Refusing the type is only the first obstacle. Probes with `extractProgram` on hand-written declarations show the rest of the
  chain is also missing: `Record<string, T>` (index signature) is TSL-E106 at any parameter, so `Object.hasOwn(o, k)`, `Object.keys(o)`,
  `Object.values(o)`, `o[k]` never get reached; `typeof v === "string"` and `Array.isArray(v)` over a plain union of primitives are TSL-E103;
  `typeTest` nodes are emitted as text naming `TsLean.Value.*` predicates that do not exist; there are no registry rows for
  `Object.hasOwn/keys/values`. (`TsLean.Object.keys/values/hasOwn/get` already exist over `JsRecord`; loops with `stack.pop()` are
  already extracted.)
- Carrier: `TsLean.TslValue` (`lean/TsLean/Value.lean`) is the DRT wire view (no `null`, records in declaration order, `variant`, `ref`
  slots), not a model of an arbitrary JS value. A model must distinguish `null` from `undefined`, keep `number` as `JsNum`, keep strings
  as `JsString` (UTF-16), and have an "other object" case (`Date`, `Map`, functions are not JSON but `unknown` admits them:
  `isPlainObject(new Date())` is `true` in the real program).

## Deliverables

- Design note in the task's handoff log (decide, with the reason): a new library type (recommended: `TsLean.Unknown`, constructors
  `null | undef | bool | num (JsNum) | str (JsString) | arr (List Unknown) | obj (List (JsString × Unknown)) | other`, with the JS invariant
  that an `obj` has unique keys stated as a predicate, not baked into the type) versus extending `TslValue` (touches the tsl-value
  spec and both decoders: a much larger blast radius; not recommended).
- front-end: `unknown` accepted at parameters/locals/returns when every use of it in the function is an inspection (`typeof`,
  `Array.isArray`, `=== null` / `=== undefined`, being passed to another accepting function, `Object.hasOwn/keys/values`, element access after
  narrowing, `.includes` on the narrowed array); any other use stays TSL-E101 with a message naming the use. `Record<string, unknown>`
  (index signature) maps to the object case of the carrier; a `value is Record<string, unknown>` predicate return maps to `Bool`.
- translator + facade: emit the `typeTest` predicates as facade functions over the carrier (`TsLean.Unknown.isObject`, `isArray`, …) with
  simp lemmas; narrowing is by a match on the constructor, not by `getDM failModel` where a match can be written. Registry rows for
  `Object.hasOwn`/`keys`/`values`, `Array.prototype.includes` (SameValueZero over the carrier).
- Decision for `includes`/`===` on the object cases under R-Identity (EL-COMP-007 §5): the carrier has no object identity, so either
  refuse (TSL-E303) with a message, or model identity by a distinguished reference field. Record the choice; the array branch of
  `containsValue` may legitimately stay refused for object needles (then that theorem is proved for primitive needles only, and the
  refusal is listed).
- regenerated goldens and corpus; the census before/after; every declaration that is still refused listed with its code.

## Acceptance criteria

- [ ] every declaration listed in Goal is either extracted and built, or still refused with a registered code and a written reason — `node scripts/gen-tsir-goldens.mjs --check`, manifest diff
- [ ] `lake build TsLeanCorpus` and `node scripts/check-lean-axioms.mjs TsLeanCorpus` exit 0
- [ ] a negative test per new refusal (an `unknown` that is used non-inspectingly), a positive test per accepted inspection, `#guard`s against Node for the facade predicates
- [ ] DRT against Node (H-14): narrowing round-trips (`typeof`, `Array.isArray`, `=== null`/`=== undefined`, `in`) over generated `TsLean.Unknown` values, and one case per `other` typeof tag (`object`, `function`, `symbol`, `bigint`) — the test file named in the handoff → exit 0
- [ ] spec rows (008 diagnostics, 016 coverage) and one CCR-EL row
- [ ] `pnpm check` exits 0
- [ ] `.reports/tsl/drt/pr.json` re-pinned in this change, after the other generators it runs (TSIR goldens → Lean corpus → digest) (EL-COMP-009 §8.6, T-P4-14): `pnpm ts-lean drt --profile pr --out .tmp/drt-repin`, copy only `pr.json`; check-step 80 (`node -e 'import("./scripts/check-steps/80-drt-pr.mjs").then(async m=>process.exit(await m.run()))'`) → exit 0 with `0 stale module(s)`, and `pnpm vitest run packages/cli/test/drt-gate.test.ts` ("the committed pin is fresh") → exit 0; every rise and every changed per-declaration count of the re-pin is justified in the handoff

## Pitfalls

- Don't map `unknown` to a bare `TslValue`/opaque type and call it done: `isPlainObject` on it must agree with JS for class instances and `null`.
- JS objects have unique keys; a Lean `List (JsString × Unknown)` does not. Facade lemmas that pick the first match are only sound with a no-duplicates premise; the proofs (T-P2-23) state it.
- `Object.keys` order is not "declaration order" for integer-like keys; the depth guards do not depend on order, so state order-independent facts only.
- `String.length` and `includes` are UTF-16 (`lengthOf("😀") = 2`); use the `JsString` facade, never Lean's `String.length`.

## Out of scope

- Proofs (T-P2-23). `unknown` in thrown values (T-P0-18/T-P0-33 own that boundary) and `Schema.Unknown` (adapters, T-P5).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T08:54Z · wf13-hygiene · todo (plan amendment, PROTOCOL §6.3)
- Scope: `.reports/tsl/drt/pr.json` added to `touches`, and one acceptance criterion (the re-pin). Reason: T-P4-14 pin freshness: re-pin after changing corpus TSIR. Since T-P4-14 (EL-COMP-009 revision 1.12 §8.6, CCR-EL-251) `ts-lean drt --pin` (check-step 80) and the drt-gate freshness test fail on a pin whose `modules` (`{path, tsirHash}`) differ from the run's; this task changes corpus TSIR (its `touches` include the TSIR goldens or a new corpus module), so it re-pins in the same change.
- `pr.json` is not a D-11 regenerated artifact (D-11 lists it as excluded; T-P4-14 decision (3) keeps it outside the closed class), so it is listed here and concurrent re-pinning tasks do not run together (§3.4). No ordering edge is added: V8 binds `.tasks` pairs only. On a rebase onto a `main` that re-pinned, regenerate the pin on the rebased tree; never merge it by hand.

### 2026-12-01T12:00Z · wf17-plan-H14 · todo (plan amendment, PROTOCOL §6.3: H-14 makes this task the owner of the one `unknown` construct)
- H-14 (owner, 2026-12-01) admits `unknown` as **one** ADR-EL-001 boundary construct carried by existing tasks, and this task owns its carrier. The design-note decision is taken: `TsLean.Unknown` = `null | undef | bool | num JsNum | str JsString | arr (List Unknown) | obj (List (JsString × Unknown)) | other (tag)`, with **one change** to the recommended design: `other` carries its `typeof` tag (`object`, `function`, `symbol`, `bigint`), so `typeof` is total over the sum. Identity, prototype and every other use of `other` stay refused. Extending `TslValue` is rejected (H-14, as this task already recommended).
- Narrowing by `typeof`, `Array.isArray`, `=== null`/`=== undefined` and `in` is lowered to a match on the constructor. Acceptance += DRT against Node on narrowing round-trips and on each `typeof` tag; `touches` += `packages/drt/test/**`; `adrs` += ADR-EL-001.
- Dependents (re-scoped in the same plan commit): T-P0-46 (passthrough on this carrier, its option (a)) and T-P5-09 (`JSON.parse` result = `TsLean.Unknown` restricted by an `isJson` predicate; no separate JSON value type). Spec 007 R6/R8 need no revision here as long as user predicates map only to `Bool` or to the carrier's own cases (`value is Record<string, unknown>`); a path that recovers a declared record from `unknown` (`x is DeclaredRecord`, a cast) stays refused here and belongs to the task that first admits it (T-P5-09).
