---
id: T-P0-45
title: "Values typed `unknown` that are only inspected (typeof / Array.isArray / hasOwn / keys / values) map to a JSON-like carrier and are emitted"
phase: P0
lane: front
status: done
owner: wf47-impl-T-P0-45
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
  # §6.3 scope amendment (wf47-impl-T-P0-45, merge train wf47-train-1 finding): the new lower-panic fixture renames two budgeted tests.
  - "scripts/test-time-budgets.json"
  # §6.3 (wf47-impl-T-P0-45): check-step 83 requires every new FormId to be named in EL-COMP-014 §6.3 / EL-COMP-015.
  - "spec/components/014-jsarray-semantics.md"
  - "spec/components/015-jscollections-semantics.md"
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

- [x] every declaration listed in Goal is either extracted and built, or still refused with a registered code and a written reason — `node scripts/gen-tsir-goldens.mjs --check`, manifest diff
- [x] `lake build TsLeanCorpus` and `node scripts/check-lean-axioms.mjs TsLeanCorpus` exit 0
- [x] a negative test per new refusal (an `unknown` that is used non-inspectingly), a positive test per accepted inspection, `#guard`s against Node for the facade predicates
- [x] DRT against Node (H-14): narrowing round-trips (`typeof`, `Array.isArray`, `=== null`/`=== undefined`, `in`) over generated `TsLean.Unknown` values, and one case per `other` typeof tag (`object`, `function`, `symbol`, `bigint`) — the test file named in the handoff → exit 0
- [x] spec rows (008 diagnostics, 016 coverage) and one CCR-EL row
- [x] `pnpm check` exits 0
- [x] `.reports/tsl/drt/pr.json` re-pinned in this change, after the other generators it runs (TSIR goldens → Lean corpus → digest) (EL-COMP-009 §8.6, T-P4-14): `pnpm ts-lean drt --profile pr --out .tmp/drt-repin`, copy only `pr.json`; check-step 80 (`node -e 'import("./scripts/check-steps/80-drt-pr.mjs").then(async m=>process.exit(await m.run()))'`) → exit 0 with `0 stale module(s)`, and `pnpm vitest run packages/cli/test/drt-gate.test.ts` ("the committed pin is fresh") → exit 0; every rise and every changed per-declaration count of the re-pin is justified in the handoff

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

### 2026-12-11T20:45Z · wf46-impl-T-P0-45 · in-progress → review
- Did: Built the carrier `TsLean.Unknown` in `lean/TsLean/Value.lean`. Constructors: `null | undef | bool | num JsNum | str JsString | arr (List Unknown) | obj (List (JsString × Unknown)) | other UnknownTag`, where `other` carries its `typeof` tag (`object`/`function`/`symbol`/`bigint`). Unique keys are a predicate, `Unknown.WellFormed` (`Nodup` of the keys), not part of the type. `TslValue` is not extended (H-14). The carrier's functions:
  - facade: `typeOf` (a `JsTypeof` enum), `isArray`, `isNull`, `isUndef`, `asStr/asNum/asBool/asArr`, `ownFields`, `keys`, `values`, `hasOwn`, `getProp`, `hasProperty`, `sameValueZero`, `includes`;
  - simp lemmas, with only order-independent facts about keys: `keys_obj`, `values_obj`, `hasOwn_obj`, `keys_arr_length`, `values_arr`, `isArray_eq_true` and others;
  - arrays have own keys `"0".."n-1"`, and `hasOwn(arr, "length")` is true.
  
  TSIR: `UNKNOWN_TYPE` (an opaque type of lib origin `unknown`, so the schema does not change), plus `isUnknownType` and `mentionsUnknown`, in `packages/tsir/src/unknown.ts`. New FormIds: `Array.includes:unknown`, `Object.hasOwn:unknown`, `Object.keys:unknown`, `Object.values:unknown`; their registry rows are in `builtins/es/{array,object}.ts`, and the catalogue golden was regenerated.
  
  Front end:
  - `mapType` maps `unknown` to the carrier.
  - A record field that stores `unknown` is TSL-E101.
  - The use check (`packages/front/src/lower/unknown-uses.ts`) admits only inspections: `typeof`, `Array.isArray`, `=== null`/`=== undefined`, passing the value to an accepting function, `Object.hasOwn/keys/values`, a read at the narrowed kind, and `includes`.
  - Every other use is TSL-E101, and the message names the use (truthiness, `!`, implicit ToString, `String(…)`, unary `+`, a cast, `throw`, a constant typed `unknown`, a stored field).
  - R-Identity and R-Exact exempt the carrier.
  
  Translator:
  - a `typeTest` of the carrier becomes `TsLean.Unknown.typeOf/isArray/isNull/isUndef`;
  - `=== null`/`=== undefined` become `isNull`/`isUndef`;
  - narrowed reads become `(TsLean.Unknown.asStr|asNum|asBool|asArr x).getDM`, a model failure on a wrong narrowing;
  - `o[k]` of the carrier becomes `TsLean.Unknown.getProp`, which is monadic;
  - upcasts go through `intoUnknown`;
  - the four facade rows are added;
  - the DRT oracle refuses positions typed `unknown` (`UNKNOWN_NO_CODEC`: the tsl-value/0 wire has no `null` and no `other`).
  
  Specs: rows in spec 008 (rev 1.71, E101) and 016 (rev 1.10, the `UnknownKeyword` row and the CallExpression row), and CCR-EL-294 in spec/README (rev 1.294). Regenerated: TSIR goldens, the Lean corpus, the qadi census, the generality census, the corpus digest, the verify report and the DRT pin.
- Design decisions:
  - (1) Carrier: `TsLean.Unknown`, as H-14 decided. TslValue is the wire view and has no `null`.
  - (2) `includes` and `===` under R-Identity: the carrier has no object identity. `sameValueZero` returns `none` (undecided) for obj/obj, arr/arr, frac/frac and two `other`s of the same tag. `includes` is `true` on any decided match, a model failure when an undecided pair remains, and `false` otherwise. So `[{}].includes({})` is never `true`, and `containsValue` is exact for primitive needles. `v === w` on two `unknown`s stays TSL-E303 (test `refused.ts#same`).
  - (3) `in` stays TSL-E201 at the front end (test `refused.ts#hasA`). `Unknown.hasProperty` models it, with the `Object.prototype` keys, and the DRT checks it against Node.
- Census (golden manifest, `main` before → after): front refusals go from 75 to 65. Of the 11 Goal declarations:
  - 10 are extracted and built: `json-predicates#isPlainObject/isObject/lengthOf/containsValue`, `json-get-by-path#isPlainObject/getByPathAt/getByPath`, `json-depth-guard#exceedsJsonDepthRec/exceedsJsonDepth` and `iterative-json-depth-guard#isPlainObject`. `field-path-project#isPlainObject` is also extracted.
  - Still refused: `iterative-json-depth-guard#exceedsJsonDepth`, TSL-E101. Reason: its explicit stack stores frames `{ value: unknown; depth: number }`, a record that stores an `unknown` value, which is a pass-through and not an inspection.
  - Other still-refused declarations with their codes:
    - `policy-relationship-signature#hasCustom`: TSL-E101 → TSL-E123, because its `{ params }` literal is typed `params?: {} | null`; its result record `CustomPolicy` is TSL-E101.
    - `schema-union-widening#literal`, `matcher-union` (`LiteralRef.value`) and `cross-module-tagged-error` (`AccessFailure.cause`): TSL-E101, a field typed `unknown`.
  - The list is in `.plan/reports/P2-corpus-frontier.md` § "Inspected `unknown` values".
  - qadi census: extracted 58 → 65, refused 673 → 666, TSL-E101 105 → 80.
  - Generality census: TSL-C3 9.73 % → 9.92 % (std-semver 19 → 20 values end to end). Corpus TSL-C3 is 64.95 %, which meets ≥ 60 %; H-15 is unchanged and was not re-baselined.
- Acceptance:
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` exit 0 (51 goldens byte-identical); the manifest diff is above.
  - `lake build TsLeanCorpus TsLeanCorpus.Oracle tsl-oracle` exit 0; `node scripts/check-lean-axioms.mjs TsLeanCorpus` exit 0 (clean); check-step 75-lake-corpus ok.
  - Negative tests: one per refusal, in `packages/front/test/unknown-inspection.test.ts` (35 tests), with fixtures `packages/front/test/fixtures/unknown-inspection/{input,refused}.ts`. Rows: `Tagged` E101, `stored` E101, `Holder` E101, `truthy`, `negated`, `same` E303, `shown`, `asString`, `wrapped`, `cast`, `caught` E101, `hasA` E201, `withParams` E123.
  - Positive tests: one per inspection, in the same file and in `packages/translate/test/unknown-inspection.test.ts`. That test imports the fixture in Node and checks every row against the emitted Lean by `#guard` in the real compiler.
  - `#guard`s against Node for the facade: `lean/TsLean/Tests/Unknown.lean` (`lake build TsLean.Tests` exit 0; check-step 51 ok).
  - DRT against Node (H-14): **`packages/drt/test/unknown-carrier.test.ts`** exit 0 (3 tests; seed 20261211; 60 generated trees). It covers `typeof`, `Array.isArray`, `=== null`/`=== undefined`, `in` (`hasProperty`), each `other` tag (`object`, including a `Date` and a class instance, plus `function`, `symbol` and `bigint`), `asStr/asNum/asBool/asArr` round-trips, `keys`/`values`/`hasOwn`/`getProp` of records and arrays, `includes`, and a control test.
  - Spec checks: `node spec/scripts/check-registries.mjs` exit 0 (5 registries OK), `check-links.mjs` exit 0 (261 links), `check-ccr.mjs` exit 0 (290 registered/cited).
  - DRT re-pin:
    - `pnpm ts-lean drt --profile pr --out .tmp/drt-repin` PASS (20803 cases); only `pr.json` was copied.
    - Check-step 80-drt-pr ok: "107 declaration(s) held to their pinned outside counts, 0 rise(s), 0 stale module(s), 0 unpinned".
    - `npx vitest run packages/cli/test/drt-gate.test.ts` exit 0 (43 passed).
    - Totals are byte-identical (107 functions, 20803 cases, outside 1572 nonIntegral and 623 unsafeNumber); there are 0 rises and no changed per-declaration count.
    - What changed: 14 module TSIR hashes (the modules whose TSIR moved), and 11 new `notRun` rows. 6 rows say "not exported", for helpers reached through exported functions. 5 rows say "no oracle: … `unknown` has no tsl-value/0 codec", for the exported Goal functions.
  - `pnpm check` exits 0: deferred to §9 step 5.
- Cheap gates:
  - `pnpm typecheck:packages` exit 0;
  - `node scripts/check-front-hygiene.mjs` "front hygiene: ok";
  - `node scripts/check-plan.mjs` exit 0 (647 tasks valid; the only warnings are the stale trackers, which are expected on a branch);
  - `gen-corpus-lean.mjs --check` exit 0 (142 files byte-identical);
  - `npx vitest run tests/vitest-projects.test.ts packages/drt/test/unknown-carrier.test.ts packages/translate/test/unknown-inspection.test.ts` exit 0 (13 passed). This is the membership-only change to `SPAWNING_TESTS`, so the §7 (b) path applies and no full check is run.
- Pre-review gate:
  - `npx vitest run packages/front`: 127 files, 7867 passed.
  - `npx vitest run packages/translate`: 166 files, 3139 passed. This run was after the last translator change.
  - `npx vitest run packages/tsir packages/drt`: 45 files, 2333 passed. The first run had 1 failure, `arbitrary.test.ts` "every correlated sample … well-typed": the new `unknown` parameters are raw positions with no generator. I fixed it by accepting the `no generator for a raw position` refusal, and the rerun passed.
  - `npx vitest run packages/cli`: 31 files, 878 passed.
  - Check-steps, run one at a time with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>`, all ok: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 51-lake-tslean-tests, 77-regeneration, 79-source-maps, 80-lake-oracle, 80-drt-pr, 88-census-generality-fresh.
- Tree: `1adfb5e5ce93b897e7bfc484979bbe58a6908d49` (before this entry). Base: `main` `c147c561`.
- Baseline-only: not applicable (I did not run a full check; the reviewer's run decides).
- Probes (implementer mutations → killing test):
  - (1) drop `"__proto__"` from `objectPrototypeKeys` → `unknown-carrier.test.ts` and the `Tests/Unknown.lean` guards;
  - (2) `sameValueZero` NaN/NaN → `some false` → `Tests/Unknown.lean` `[NaN].includes(NaN)` guard;
  - (3) `hasOwn` without the array `length` key → `unknown-carrier.test.ts` and the guards;
  - (4) `sameValueZero` of two `other`s of the same tag → `some true` → the `Tests/Unknown.lean` guard `sameValueZero (.other .object) (.other .object) == none`, added for this mutation;
  - (5) a field typed `unknown` not refused → front `unknown-inspection` "input.ts#Tagged is refused TSL-E101";
  - (6) the declaration use check removed → front `refused.ts#truthy/negated/wrapped`;
  - (7) unary `+` of `unknown` not refused → `unary-plus.test.ts`;
  - (8) implicit ToString not refused → front `refused.ts#shown`;
  - (9) `=== null` emitted as `isUndef` → translate `unknown-inspection` "every row agrees with Node";
  - (10) a carrier `isNull` typeTest not emitted as its predicate → `expr.test.ts` "a test of an `unknown` value is the carrier's own predicate". That test was added; the old code also mapped `tagEq` to `isUndef`, and now `tagEq` falls through.
  - (11) the oracle codec refusal removed → `oracle.test.ts` "agrees with Node on every exported corpus function";
  - (12) the R-Identity carrier exemption removed → front `unknown-inspection` "containsValue is extracted".
  
  Survivor, equivalent: swapping the order of `includes`' two checks (undecided before a decided match). A needle that has a decided `some true` against some element is a primitive the carrier decides: null, undefined, a boolean, an integer, NaN, an infinity or a string. Against such a needle, `sameValueZero` is never `none`. So no reachable input has both a decided match and an undecided pair.
- Regenerated artifacts: changed.
  - `fixtures/golden/tsir/**` and `lean/TsLeanCorpus/**`.
  - `packages/cli/test/golden/corpus.report.digest.json`, claims part: declarations 353 → 363, extracted/translated/built 278 → 298, extractionRefused 75 → 65, and 3 new `a:trust-*` numberInput assumptions. The report bytes and hash changed.
  - `.reports/tsl/verify/report.json`, `.reports/tsl/census/qadi.json`, `.reports/tsl/census/generality/**`, `.reports/tsl/drt/pr.json`, and `packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json` (the four new form rows).
- Scope amendment (§6.3): these paths were added to `touches`, and the reasons are written in the front matter:
  - `packages/front/src/lower/unknown-uses.ts` (the new use check);
  - `packages/front/src/ownership/{identity,exact}.ts` (carrier exemptions, without which R-Identity/R-Exact refuse every inspection);
  - the catalogue golden;
  - `vitest.config.ts` (membership only);
  - `lean/TsLean/Tests.lean` (append only, imports `TsLean.Tests.Unknown`);
  - the two censuses, the digest and the verify report (they move with the front end).
  
  The added catalogue golden overlaps T-BLT-EXIT's `packages/tsir/test/fixtures/mutation-catalogue/**`. I added that edge in plan commit `1da043c6` on `main`, under the lock (D-01 V10).
  
  Also touched outside the original list: `packages/drt/test/arbitrary.test.ts` (under `packages/drt/test/**`) and `packages/front/test/fixtures/stmt/input.ts` (`message` is now inspected through `typeof`).
- Flakes: none.
- Evidence: `.reports/tsl/drt/pr.json`, `.reports/tsl/census/qadi.json`, `.reports/tsl/census/generality/report.md`, `.reports/tsl/verify/report.json`; branch `tsl/T-P0-45-inspected-unknown`.
- Deviations:
  - (1) Narrowed reads use `asX x |>.getDM failModel`, a sound model failure, instead of a `match` on the constructor. The `typeTest` itself is the carrier's predicate. A match needs the guard's control flow to be threaded into the emitted term; I propose it as a follow-up and did not file it.
  - (2) `in` stays TSL-E201 at the front end. Only the model (`Unknown.hasProperty`) exists, and it is DRT-checked.
  - (3) The DRT oracle refuses positions typed `unknown` because the wire format has no `null`/`other`. The carrier is checked against Node by the two dedicated tests instead of the corpus DRT.
  - (4) `Error`-shaped records whose `cause?: unknown` is stored are now TSL-E101 (`cast-option-unwrap` test), where before they had another refusal path.
  - (5) `hasCustom` moved from TSL-E101 to TSL-E123 and is still refused.
  - (6) The proof stubs `proof/TsLeanProofs/Json*.lean` still describe these modules as refused. `proof/` is outside touches; T-P2-23 owns the proofs.
- Open: the follow-ups in deviations (1) and (2); `containsValue`'s string branch still calls the opaque `String.prototype.includes` external (no `String.includes` facade row).
- Next: the reviewer runs the full `pnpm check` (§9 step 5). If `main` moves before the merge, regenerate the goldens, the corpus, the censuses, the digest and the DRT pin on the rebased tree; never merge them by hand.

### 2026-12-11T20:57Z · wf46-rev-T-P0-45 · review → in-progress (changes requested)
- Reviewed: branch `tsl/T-P0-45-inspected-unknown` at `1f6d16fb` on `main` `c147c561` (no rebase needed). Merge train named in the prompt; not a solo exception (`vitest.config.ts` change is `SPAWNING_TESTS` membership only).
- §9.1 diff: `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. All 85 changed files are inside `touches` (amended list). Plan commit `1da043c6` (T-BLT-EXIT edge) is on `main`.
- Acceptance commands, re-run:
  - `gen-tsir-goldens.mjs --check` → exit 0, 51 byte-identical. `gen-corpus-lean.mjs --check` → exit 0, 142 byte-identical. Manifest diff: 11 declarations leave `refused`. `t:policy-relationship-signature#CustomPolicy` joins it (TSL-E101). Before, its `params?: unknown` mapped to the empty record `{}`, which dropped the value, so the new refusal is the correct one. No other extracted declaration regressed.
  - `lake build TsLeanCorpus TsLeanCorpus.Oracle tsl-oracle TsLean.Tests` → exit 0. `check-lean-axioms.mjs TsLeanCorpus` → clean. `check-lean-axioms.mjs TsLean` → clean.
  - `npx vitest run packages/front/test/unknown-inspection.test.ts packages/translate/test/unknown-inspection.test.ts packages/drt/test/unknown-carrier.test.ts tests/vitest-projects.test.ts` → exit 0, 48 passed.
  - Spec checks: `check-registries`, `check-links` and `check-ccr` → exit 0.
  - Check-step 80-drt-pr → ok: 107 held, 0 rises, 0 stale, 0 unpinned. `npx vitest run packages/cli/test/drt-gate.test.ts tests/vitest-projects.test.ts` → exit 0, 50 passed.
  - Digest claims part (`main` against the branch): `verdict` is `pass` on both. Counts move: declarations 353→363, extracted/translated/built 278→298, extractionRefused 75→65. The register gains `a:trust-39/40/41` (`numberInput`). No theorem leaves PROVEN, and no register id is removed.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `check-front-hygiene` → ok; `check-plan.mjs` → exit 0; check-steps 71-census-freshness and 88-census-generality-fresh → ok.
- Independent probes (adversarial inputs at `.tmp/rev/probe*`, extracted → translated → elaborated by Lean, guards against Node):
  - 128 `#guard`s on Node's answers all hold, for `shortCircuit`, `reassigned`, `switchTypeof`, `nonNullNarrow`, `objectNarrowKeys`, `valuesLen`, `elemCb` and `viaGeneric` over 16 values.
  - A lying user predicate (`w is string` that always returns true) gives a model failure, never a wrong value.
  - `v == null` → E200; `instanceof` → E213; `v === w` and `some(c => c === w)` → E303.
- Reviewer mutations (independent of the implementer's list):
  - Killed:
    - R3: a cast admitted → `refused.ts#cast`.
    - R5: the R-Exact exemption removed → 12 front tests.
    - R6: `intoUnknown` maps `undefined` to `null` → translate "every row agrees with Node".
    - R10: the catch binding not tracked → `refused.ts#caught`.
    - L2: `length` owned by every object → `Value.lean` lemma, DRT test and translate test.
    - L3: array index keys counted from 1 → the same three.
  - Equivalent:
    - R1: `eq` treated as a nil test always. R-Identity refuses first (E303).
    - R9: a string-concatenation operand admitted. `refuseImplicitToString` refuses first.
  - Survivors, findings below: R2, R4b, R7, R8, L1, L4.
- baseline-only: n/a (no full gate: the outcome is not approve).
- Findings (checklist):
  - [ ] **F1 (ill-typed emission of a front-accepted declaration).** `unknownReadType` (`packages/front/src/lower/expr.ts`, the `plainArray` branch) lowers ANY plain-array narrowing of an `unknown` local as `List Unknown`. That includes a user predicate `v is number[]`, while element reads keep the checker's type `number`.
    - Repro: `const isNums = (v: unknown): v is number[] => Array.isArray(v) && v.every((x) => typeof x === "number"); export const firstPlus = (v: unknown): number => { if (isNums(v)) { const x = v[0]; return x === undefined ? 0 : x + 1 } return 0 }`.
    - Result: the front end reports it extracted, and Lean rejects it: `Application type mismatch: x_some_9 has type Unknown but is expected to have type JsNum` in `JsNum.add`. One such declaration breaks its module's whole Lean build.
    - Fix: take `List Unknown` only when the checker's element type is `any` (the `Array.isArray` narrowing). Refuse any other typed-array narrowing TSL-E101, naming the use, or extract it soundly. Add a negative test.
  - [ ] **F2 (soundness-bearing branch not pinned by any test).** The `Value.lean` `sameValueZero` arm `| .num .frac, .num .frac => none` keeps `includes` sound, and no test fails when it is mutated.
    - Mutant L1 (`=> some true`) survives `lake build TsLean.Tests`, `unknown-carrier.test.ts` and `translate/unknown-inspection.test.ts`. Under it, `[0.5].includes(0.25)` would be `true`, where Node answers `false`.
    - Cause: the only fraction any test uses is 0.5, compared with itself.
    - Fix: add `#guard Unknown.sameValueZero (.num .frac) (.num .frac) == none` and a model-failure guard for `[0.5].includes(0.25)`. Put two distinct fractions among the DRT needles and leaves, for example 0.25.
    - Also L4 (an integer against a fraction made undecided) survives: no test has `[0.5].includes(1)`. That is completeness only, but add the row (Node: `false`).
  - [ ] **F3 (refusal branches of the use check without a negative test).** Add one `refused.ts` row each:
    - R2: drop the string-key condition of the `index` case. `isRec(v) ? v[0] : undefined` is then extracted and ill-typed in Lean.
    - R8: `throw` admitted. `(v: unknown): number => { throw v }` is then extracted and ill-typed in Lean.
    - R4b: `&&`/`||`/`??` operands admitted. `(v, w) => v || w` is then front-extracted and only caught by a translator TSL-E500.
  - [ ] **F4 (front/translator disagreement).** `unknownReadType` returns `null`/`undef`/`lit` for a read narrowed to them, which the translator's `unknownExtractor` does not handle.
    - Repro: `export const nullBack = (v: unknown): null | number => { if (v === null) return v; return 0 }` is front-extracted, then the translator refuses it with TSL-E500 ("an `unknown` value read at `null` has no narrowing of the carrier").
    - R7 (the front end returns the carrier for these reads) survives every test.
    - Fix: emit these reads (a null read is the constant once `isNull` has held), or refuse at the front end with the registered code. Add a test either way.
  - [ ] **F5 (process, §6 step 5).** Deviations (1) (narrowed reads by `getDM` rather than a match on the constructor) and (2) (`in` refused TSL-E201) both fall short of a Deliverable and of the binding H-14 plan amendment (2026-12-01).
    - I accept the deviations themselves for this task: `getDM` is sound, and the lying-predicate probe shows a model failure, never a wrong value.
    - But the follow-ups are only "proposed, not filed". File them as tasks under the lock: the constructor-match narrowing, `in` over the carrier, and the `String.includes` facade row named in Open. Record their ids here.
    - For T-P2-23, which must discharge the `getDM` branches, add `asNum_isSome` and `asBool_isSome` next to `asArr_isSome`/`asStr_isSome`.
- Next: fix F1–F4 with tests. Then the next review repeats steps 1–4 for the new diff, the finding-specific mutations (R2, R4b, R7, R8, L1, L4), and the pre-merge gate.

### 2026-12-11T21:45Z · wf46-impl-T-P0-45 · in-progress → review
- Did: fixed F1–F5 of wf46-rev-T-P0-45, inside `touches` (no scope amendment). Base: `main` `c147c561`, as before. `main` has since moved by plan commits only: `d7ee9426` (this task's filing) and the T-P2-101 merge.
  - **F1:** `unknownReadType` (`packages/front/src/lower/expr.ts`) now takes `List Unknown` only when the checker's element type is `any` or `unknown`. For `any`, the element type is read through `typeArguments` and `typeFacts`, each inside its own `certain`. A narrowing to any other typed array is refused TSL-E101 at the read, with the message "…a type predicate narrowed it to an array of typed elements (`v is number[]`)…". This applies both when the type mapper shaped it (`number[]`) and when it did not (`(string | null | undefined)[]`, `Date[]`).
  - **F2:** added `#guard`s to `lean/TsLean/Tests/Unknown.lean`:
    - `sameValueZero (.num .frac) (.num .frac) == none`;
    - `[0.5].includes(0.5|0.25)`, which is a model failure;
    - `sameValueZero (int 1) frac == some false`;
    - `[0.5].includes(1)` and `[1].includes(0.5)`, both `false`.
    - In `packages/drt/test/unknown-carrier.test.ts`: 0.25 is added to NEEDLES and to the leaf generator, and `0.25, [0.5], [0.25, 1], [1]` to LISTED.
    - In `packages/translate/test/unknown-inspection.test.ts`: rows `containsValue([0.5], 0.5|0.25)` (model failure allowed) and `[0.5]∋1`, `[1]∋0.25`, `[0.25,1]∋1` (exact).
  - **F3:** new `refused.ts` rows, each TSL-E101 and naming its use:
    - `numKey` (`isRec(v) ? v[0] : undefined`);
    - `thrown` (`throw v`);
    - `either` (`v || w`);
    - `orOne` (`v ?? 1`).
  - **F4:** the translator now emits these reads instead of refusing them TSL-E500:
    - reads narrowed to `null` become `(TsLean.Unknown.asNull v).getDM`, and reads narrowed to `undefined` become `(TsLean.Unknown.asUndef v).getDM`. Both are new facade functions in `Value.lean`, `Option Unit`, and a wrong narrowing is a model failure;
    - a read narrowed to a literal kind becomes the extractor of its base kind (`asStr`/`asNum`/`asBool`): the value the program holds, never the literal substituted for it.
    - New positive rows `input.ts#nullBack/undefBack/litBack` (`litBack` uses a user predicate `v is "a"`) are extracted, typed at `null`/`undef`/`lit` (front test), emitted, and agree with Node in Lean for every VALUE plus `"a"` and `"b"` (translate test).
  - **F5:**
    - Filed under the lock as plan commit `d7ee9426` on `main` (`check-plan: 650 tasks valid`, `--check-trackers` exit 0, lock released by trap): **T-P0-76** (constructor-match narrowing of the carrier, deviation 1), **T-P0-77** (`in` over the carrier, deviation 2) and **T-P0-78** (the `String.prototype.includes` facade row, "Open"). Each is `depends_on: [T-P0-45]`.
    - Added the lemmas `asNum_isSome`, `asBool_isSome`, `asNull_isSome` and `asUndef_isSome` next to `asArr_isSome` and `asStr_isSome`.
  - Spec 008 (rev 1.71, CCR-EL-294; same unmerged entry): the E101 row and its Change History name the typed-array refusal, the thrown value, the non-string key, and the `null`/`undefined`/literal reads.
- Acceptance (re-run for this diff):
  - `npx vitest run packages/front/test/unknown-inspection.test.ts` → exit 0, 47 passed.
  - `npx vitest run packages/translate/test/unknown-inspection.test.ts packages/drt/test/unknown-carrier.test.ts` → exit 0, 6 passed.
  - `lake build TsLean.Tests` → exit 0.
  - `node scripts/check-lean-axioms.mjs TsLean` → clean.
  - `gen-tsir-goldens.mjs --check` → 51 byte-identical. `gen-corpus-lean.mjs --check` → 142 byte-identical. The corpus does not move, so the censuses, the digest, the verify report and the DRT pin are unchanged.
  - Spec checks: `check-registries` (5 OK), `check-links` (261) and `check-ccr` (290/290) → exit 0.
  - `pnpm check` exits 0: deferred to §9 step 5.
- Cheap gates:
  - `pnpm typecheck:packages` exit 0;
  - `node scripts/check-front-hygiene.mjs` ok;
  - `node scripts/check-plan.mjs` exit 0 (647 valid; the only warnings are the stale trackers expected on a branch).
- Pre-review gate:
  - `npx vitest run packages/front`: 127 files, 7880 passed.
    - The first run had 2 failures in `lower-panic.test.ts` (T-CHK-04 source scan). One adapter read sat inside a multi-line `certain`, and the `typeFacts` of the element was not reached by the sweep fixtures.
    - Fixed by giving each read its own one-line `certain` and by adding `refused.ts#datesLength` (`v is Date[]`), whose object element makes the read a real contained read.
    - Re-run: `lower-panic.test.ts` passed (299 tests), then the whole suite passed.
  - `npx vitest run packages/translate`: 166 files, 3139 passed.
  - `npx vitest run packages/drt`: 14 files, 381 passed.
  - Check-steps, one at a time with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>`, all ok: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 51-lake-tslean-tests, 80-lake-oracle.
  - `npx vitest run tests/spec-gate.test.ts tests/vitest-projects.test.ts` → 10 passed.
- Implementer mutations → killing test:
  - Reviewer's survivors:
    - R2 (the string-key condition of `index` dropped) → `refused.ts#numKey`.
    - R8 (`throw` admitted) → `refused.ts#thrown`.
    - R4b (`logic` operands admitted) → `refused.ts#either` and `#orOne`.
    - R7 (the front end drops the `null`/`undef`/`lit` read types) → front "a read narrowed to `null`, `undefined` or a literal kind is typed at that kind".
    - L1 (frac/frac → `some true`) → the `Tests/Unknown.lean` guards (lines 56–57), translate "every row agrees with Node" and DRT "every inspection…".
    - L4 (int against frac → `none`) → `Tests/Unknown.lean` (lines 59–61), translate and DRT.
  - New code:
    - F1a (`anyElements` forced true) → `refused.ts#mixedLength` and `#datesLength`.
    - F1c (the element-kind condition dropped) → the same two.
    - F1d (`any` dropped from the admitted elements) → 8 front tests (`lengthOf`/`containsValue`/`exceedsJsonDepth*` extracted, and others).
    - Translator `null` / `undef` cases removed → translate "every row's function is extracted…" and "every row agrees with Node".
    - Translator `lit` case removed → translate "every row agrees with Node".
    - `lit` string mapped to `asNum` → translate "every row agrees with Node".
    - `asNull` / `asUndef` returning `some ()` on every constructor → the `asNull_isSome` / `asUndef_isSome` lemmas fail to elaborate, and the translate and DRT tests fail.
  - Equivalent:
    - F1b, the refusal in the mapped-`array` branch dropped. The read falls through to the checker branch, which refuses the same read (a mapped element type is never `any`). It differs only when the checker's `typeAt` query is lost, and then the read is the carrier, whose element and property reads the use check refuses.
    - `!includes("error")` and the `unknown` element alternative. The program is type-valid, and `unknown[]` is always mapped, so it returns in the first branch.
- Baseline-only: not applicable (no full check; §7).
- Flakes: none. Load stayed between 5 and 14 throughout.
- Deviations: (1) to (6) of the previous entry stand. The follow-ups of (1) and (2), and the `String.includes` row, are now filed as T-P0-76/77/78.
- Next: the reviewer repeats steps 1–4 for this diff, the finding-specific mutations, and the pre-merge gate. Nothing regenerated moved, so R4 has nothing new on a rebase unless `main` changes an input.

### 2026-12-11T23:10Z · wf46-rev-T-P0-45 · review → in-progress (changes requested, round 2)
- Reviewed: branch `tsl/T-P0-45-inspected-unknown` at `fa759fca` (base `c147c561`; `main` is at `3018c08e`, which moved only by plan commits and the T-P2-101 merge, which does not touch these packages). Merge train named in the prompt; not a solo exception. Not rebased, because the outcome is not approve.
- §9 step 1: `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. 85 changed files, all inside `touches`. The F5 filings are on `main` (`d7ee9426`): T-P0-76, T-P0-77 and T-P0-78 are each `status: todo` with `depends_on: [T-P0-45]`.
- F1–F5 of round 1 are verified fixed:
  - F1: `firstPlus`, `mixedLength` and `datesLength` are refused TSL-E101.
  - F2: the frac guards are in `Tests/Unknown.lean`, and 0.25 is among the DRT needles and leaves.
  - F3: the rows `numKey`, `thrown`, `either` and `orOne` exist.
  - F4: `nullBack`, `undefBack` and `litBack` are emitted and agree with Node.
  - F5: the follow-ups are filed and the lemmas are added.
- Acceptance re-run:
  - `npx vitest run packages/front/test/unknown-inspection.test.ts packages/translate/test/unknown-inspection.test.ts packages/drt/test/unknown-carrier.test.ts tests/vitest-projects.test.ts` → exit 0, 60 passed.
  - `lake build TsLean.Tests TsLeanCorpus` → exit 0.
  - `check-lean-axioms.mjs TsLean` → clean; `check-lean-axioms.mjs TsLeanCorpus` → clean.
  - `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-corpus-lean.mjs --check` → 142 byte-identical.
  - Spec checks (`check-registries`, `check-links`, `check-ccr`) → exit 0.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `check-front-hygiene` → ok; `check-plan.mjs` → exit 0.
- Independent probes. Throwaway fixtures under `.tmp/rev/probe3..5` were extracted, translated and elaborated by the real Lean compiler through a temporary, untracked test, which has been deleted:
  - These predicate narrowings are refused TSL-E101 at the use: `v is Record<string, number>` then `v["a"] + 1`, `v is { a: number }` then `v.a`, `v is [number]` then `v[0]` and `.length`, `interface NumList extends Array<number>`, and `readonly [number, number]`.
  - `v is unknown[]` and `v is readonly unknown[]` are extracted, and the Lean elaborates. `uaFirst` of `[]` is a model failure, where Node gives `undefined`; that is sound.
  - `v is 1` (`oneBack`) and `v is true` (`tBack`) are extracted and emitted with `asNum`/`asBool`; the Lean elaborates.
  - `v is string | number` (`snBack`) and `v is "a" | "b"` (`abBack`, with `typeof` first) are front-extracted, then the translator refuses them **TSL-E512** (`an opaque type → StringOrNumber has no conversion`). See F7.
- Reviewer mutations:
  - Killed: MC, a mapped typed array accepted in `unknownReadType` (`if (t.k === "array") return t`) → front "a predicate's typed array is not" and `refused.ts#firstPlus`.
  - Equivalent: MD, a type-argument or element-fact answer that is missing taken as `any[]` (`elementFacts === undefined || …`).
    - `certain` throws on a contained panic (TSL-E241), so `undefined` comes only from a real answer of other than one argument.
    - Every non-reference array subtype I could write (an interface extending `Array<number>`, a readonly tuple) has no plain `array` fact, so it takes the carrier path and is refused by the use check.
    - The exhaustive lower-panic site runs (`PANIC_SITE=src/lower/expr.ts:287` and `:289`, `PANIC_SITE_ALL=1 PANIC_SAMPLES=100000 PANIC_STATIC=0 PANIC_FIXTURES=unknown-inspection`) pass with and without MD, 5 passed each.
  - **Survivors:**
    - **MA:** the `lit` case of `unknownExtractor` (`packages/translate/src/expr.ts:263`) maps a number literal to `TsLean.Unknown.asBool`. Every one of the 166 files and 3139 tests of `npx vitest run packages/translate` passes. The probe `oneBack` then fails in Lean: `Application type mismatch` / `Type mismatch`, status 1.
    - **MB:** a boolean literal mapped to `asNum`. It survives `translate/test/unknown-inspection.test.ts` and `expr.test.ts`.
- baseline-only: n/a (no full gate: the outcome is not approve).
- Findings (checklist):
  - [ ] **F6 (new translator branches without a test).** The number-literal and boolean-literal arms of the `lit` case in `unknownExtractor` are reachable. Examples: `const isOne = (v: unknown): v is 1 => typeof v === "number" && v === 1; export const oneBack = (v: unknown): number => (isOne(v) ? v : 0)`, and the same with `v is true`.
    - No test pins them: MA and MB survive, and MA yields ill-typed Lean. That is the F1 class, where one declaration breaks its module's build.
    - Fix:
      - Add `oneBack` (`v is 1`) and `tBack` (`v is true`) to `packages/front/test/fixtures/unknown-inspection/input.ts`.
      - Add them to the front positive list and to the front "typed at that kind" test, as `{ k: "lit", value: 1 }` and `{ k: "lit", value: true }`.
      - Add them to the translate `RESULTS` (`num`, `bool`) and `ROWS`, over `VALUES` plus `1` and `true`, so MA and MB are killed by "every row agrees with Node".
  - [ ] **F7 (front/translator disagreement, the F4 class).** A read narrowed by a user predicate to a union of primitives or literals is front-extracted, then refused by the translator. Examples: `const isSN = (v: unknown): v is string | number => typeof v === "string" || typeof v === "number"; export const snBack = (v: unknown): string | number => (isSN(v) ? v : 0)`, and `v is "a" | "b"`. Both are refused TSL-E512 (`opaque type → StringOrNumber has no conversion`).
    - This is sound, and E512 is a registered code. But the front end reports the declaration as extracted, and spec 008's E101 row says such a read is admitted "at the narrowed kind".
    - Fix, either way:
      - (a) refuse it at the front end with TSL-E101, naming the use: a read narrowed to a union the carrier does not extract by one constructor;
      - (b) or keep the translator refusal, add a negative row that pins the TSL-E512 outcome, and list it as a deviation.
    - (a) is preferred, because it keeps the refusal at the use, like F1.
- Next: fix F6 and F7 with tests. The next review repeats steps 1–4 for the new diff, MA, MB and an F7 mutation, then the pre-merge gate (merge train).

### 2026-12-11T22:40Z · wf46-impl-T-P0-45 · in-progress → review
- Did: fixed F6 and F7 of wf46-rev-T-P0-45 round 2, inside `touches` (no scope amendment). Base unchanged: `c147c561`; `main` is at `3018c08e` (plan commits and the T-P2-101 merge only).
  - **F6:** new positive rows in `packages/front/test/fixtures/unknown-inspection/input.ts`:
    - `oneBack`, which reads `v is 1` through `isOne` (`typeof v === "number" && v === 1`);
    - `tBack`, which reads `v is true` through `isTrue`. The predicate is `typeof v === "boolean" && v === true`, because a bare `v === true` on the carrier is R-Identity TSL-E303.
    - Both are in the front positive list. The front "typed at that kind" test pins `{k:"lit",value:1}` and `{k:"lit",value:true}`.
    - In the translate test, `RESULTS` has `oneBack: "num"` and `tBack: "bool"`. `ROWS` runs both over `VALUES` plus `1` and `true`, so "every row agrees with Node" elaborates and checks them in the real Lean compiler.
  - **F7, option (a), the preferred one:**
    - What changed: `unknownReadType` (`packages/front/src/lower/expr.ts`) now refuses with TSL-E101, at the read, a read of an `unknown` local that the checker narrowed to a union whose every member is of a primitive kind. This goes through the new `primitiveUnion` and `refuseUnionNarrowing`. The message: "…a type predicate narrowed it to a union of kinds (`v is string | number`, `v is "a" | "b"`): the carrier extracts one kind at a time…".
    - What still keeps the carrier: a union with an object member (`object | null`, `{} | null`), which is inspected again.
    - Why the flag facts are read without `certain`: `typeFacts(...).has("union")` and the member facts are decoded eagerly (only `tuple`/`array` are lazy, `tsapi.ts` `FactSet`), so they make no contained read.
      - A first version wrapped them in `certain`. `lower-panic.test.ts` then failed "every contained read and certain wrap … is reached": two wraps with no contained read were never reached.
      - `unionParts` stays in `certain`, and the `unknown-inspection` sweep reaches it.
    - New negative rows in `refused.ts`, each TSL-E101 "narrowed it to a union of kinds": `snBack` (`v is string | number`, line 77), `abBack` (`typeof` then `v is "a" | "b"`, line 81) and `optStrBack` (`v is string | undefined`, line 85).
    - Spec 008 (rev 1.71, CCR-EL-294; same unmerged entry): the E101 row and its Change History name the union-of-kinds read.
- Acceptance (re-run for this diff):
  - `npx vitest run packages/front/test/unknown-inspection.test.ts` → exit 0, 52 passed.
  - `npx vitest run packages/translate/test/unknown-inspection.test.ts` → exit 0, 3 passed (Lean elaborates the `oneBack`/`tBack` guards).
  - Spec checks: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0.
  - `gen-tsir-goldens --check` (`72-tsir-goldens`) and `gen-corpus-lean --check` (`74-corpus-lean`) → ok. The corpus does not move, so the digest, the verify report and the DRT pin are unchanged.
  - `pnpm check` exits 0: deferred to §9 step 5.
- Census delta: `71-census-freshness` first failed on `.reports/tsl/census/qadi.json` (65/986 extracted, unchanged).
  - The only change is qadi `JsonHazard.ts#rebuildJson`. It was refused before and is still refused, but now with TSL-E101 instead of TSL-E213: its line 167 `return value` reads `value` narrowed to `string | boolean | number`, which is now refused at the read, earlier than the TSL-E213 it reached before.
  - Code totals: E101 80 → 81, E213 69 → 68.
  - Regenerated with `node --experimental-strip-types scripts/tsl-census.mjs`; the re-run `71-census-freshness` → ok.
  - The generality censuses do not move: `tests/census-generality-fresh.test.ts`, `tests/census-generality.test.ts`, `tests/qadi-snapshot.test.ts`, `tests/spec-gate.test.ts` and `tests/vitest-projects.test.ts` → 75 passed.
- Cheap gates:
  - `pnpm typecheck:packages` → exit 0;
  - `node scripts/check-front-hygiene.mjs` → ok;
  - `node scripts/check-plan.mjs` → exit 0 (647 valid; the only warnings are the stale trackers expected on a branch).
- Pre-review gate (whole suite of every package in `git diff --name-only main...HEAD`):
  - `npx vitest run packages/front` → 127 files, 7886 passed;
  - `packages/translate` → 166 files, 3139 passed;
  - `packages/drt` → 14 files, 381 passed;
  - `packages/tsir` → 31 files, 1952 passed;
  - `packages/cli` → 31 files, 878 passed.
  - Check-steps, one at a time with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>`: 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean and 75-lake-corpus → ok. 71-census-freshness → ok after the regeneration above.
  - No Lean file changed, so 76-lake-proofs and 51-lake-tslean-tests are not affected.
- Implementer mutations → killing test:
  - MA (a number literal → `asBool`) → translate "every row agrees with Node" (`oneBack`, Lean type mismatch).
  - MB (a boolean literal → `asNum`) → the same test (`tBack`).
  - M1 (the union-of-kinds refusal removed) → front `refused.ts#snBack`, `#abBack` and `#optStrBack`.
  - M2 (the `union` fact test inverted) → the same three rows.
  - M3 (`every` member primitive → `some`) → 8+ front "is extracted" rows (`isPlainObject`, `isObject`, `getByPathAt`, …: `object | null` would be refused).
  - M4 (`undefined` dropped from the primitive facts) → `refused.ts#optStrBack`.
  - Equivalent: M5, the `parts.length === 0` guard dropped. A union has at least two members, and `unionParts` of a union never answers `[]`, so the guard is never taken.
- Baseline-only: not applicable (no full check; §7).
- Flakes: none. The load rose to about 34 (other agents) while `packages/translate` ran; that run still passed.
- Deviations: (1) to (6) of the first entry stand, and follow-ups T-P0-76/77/78 are filed.
- Next: the reviewer repeats steps 1–4 for this diff, MA, MB and an F7 mutation, then the pre-merge gate (merge train). On a rebase, R4 has `qadi.json` as its one regenerated file.

### 2026-12-11T22:40Z · wf46-rev-T-P0-45 · review → in-progress (changes requested, round 3)
- Reviewed: branch `tsl/T-P0-45-inspected-unknown` at `bdf91c53` (base `c147c561`; `main` at `3018c08e`). Merge train named in the prompt; not a solo exception. Not rebased, because the outcome is not approve. (Timestamp note: the round-2 reviewer entry's `23:10Z` was a wrong stamp; this entry uses `date -u`.)
- §9 step 1: tracker diff `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; 85 changed files, all inside `touches`.
- F6 verified fixed: `oneBack`/`tBack` rows exist. Reviewer re-ran MA (number literal → `asBool`) and MB (boolean literal → `asNum`) in `packages/translate/src/expr.ts` `unknownExtractor`: each killed by `translate/test/unknown-inspection.test.ts` "every row agrees with Node" (real Lean).
- F7 refusal: unmutated `npx vitest run packages/front/test/unknown-inspection.test.ts` → 52 passed; M1 (the `primitiveUnion` refusal disabled) → killed by `refused.ts#snBack`, `#abBack`, `#optStrBack`.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `check-front-hygiene` → ok; `check-plan.mjs` → exit 0.
- Independent probe (throwaway fixture + test under `packages/front/test`/`packages/translate/test`, deleted; worktree clean afterwards):
  ```ts
  export const strOrNumLen = (v: unknown): number => {
    if (typeof v === "string" || typeof v === "number") return typeof v === "string" ? v.length : v
    return 0
  }
  export const strOrNull = (v: unknown): number => {
    if (typeof v === "string" || v === null) return v === null ? 0 : v.length
    return 1
  }
  const isSN = (v: unknown): v is string | number => typeof v === "string" || typeof v === "number"
  export const snKind = (v: unknown): number => (isSN(v) ? (typeof v === "string" ? 1 : 2) : 0)
  ```
  - At `bdf91c53`: all three are **refused TSL-E101** "…a type predicate narrowed it to a union of kinds", at the `typeof v` (lines 3, 19) and `v === null` (line 10) operands.
  - With the F7 line disabled (the `fa759fca` behaviour): all three are extracted, translated (`def strOrNumLen … (v : TsLean.Unknown)`, `strOrNull`, `snKind`) and the emitted module elaborates in Lean (status 0).
- baseline-only: n/a (no full gate: the outcome is not approve).
- Findings (checklist):
  - [ ] **F8 (F7 fix over-refuses admitted inspections; regression).** `unknownReadType` is reached for **every** read of an `unknown` local, including the operand of an inspection. The new `primitiveUnion` check therefore refuses `typeof v`, `v === null` / `v === undefined` (and by the same path `Array.isArray(v)`, a pass to an `unknown` parameter) whenever the checker has narrowed `v` to a union of primitive kinds, e.g. after `typeof v === "string" || typeof v === "number"` with no user predicate at all. These are inspections that spec 008's E101 row lists as admitted, they extracted and elaborated before F7, and the diagnostic's text ("a type predicate narrowed it") is wrong for them.
    - Fix: refuse the union-of-kinds narrowing only where the read is used as a value at that union (a return, a binding, an argument to a non-`unknown` parameter, an operand that needs the kind); an inspection operand (`typeof`, `===`/`!==` against `null`/`undefined`/a literal, `Array.isArray`, a pass to an `unknown` parameter) of a union-narrowed read keeps the carrier (`UNKNOWN_TYPE`), as at `fa759fca`. Make the message name the narrowing without assuming a type predicate (e.g. "narrowed to a union of kinds").
    - Tests: add `strOrNumLen`, `strOrNull` and `snKind` (above) to `input.ts` as positive rows (front "is extracted"; translate `RESULTS`/`ROWS` over `VALUES` so Lean agrees with Node); keep `snBack`/`abBack`/`optStrBack` refused. Show that disabling the inspection-operand exemption is killed by the new positive rows.
    - Update the spec 008 E101 row / CCR-EL-294 Change History wording to match (refused at a value read of the union, not at an inspection).
- Next: fix F8 with tests; the next review repeats steps 1–4 for the new diff, an F8 mutation (exemption removed) and M1, then the pre-merge gate (merge train). On a rebase, R4 has `qadi.json` as its regenerated file (re-check its `JsonHazard.ts#rebuildJson` code after the fix).

### 2026-12-11T23:04Z · wf46-impl-T-P0-45 (continued by wf47-impl-T-P0-45) · in-progress → review
- Did: fixed F8 of wf46-rev-T-P0-45 round 3, inside `touches`, so no scope amendment was needed. Rebased onto `main` `1b677a36`. It applied cleanly: `main` moved only in plan commits and the T-P2-101 runner (`scripts/mutation-runner*`, `tests/mutation-runner.test.ts`, `vitest.config.ts`), none of which this task touches.
  - **F8, the principled fix:** `unknownReadType` (`packages/front/src/lower/expr.ts`) refuses a union-of-kinds narrowing, and a typed-array narrowing, only at a VALUE read. The new `inspectionOperand(ctx, node)` exempts an inspection operand, which keeps `UNKNOWN_TYPE` as it did at `fa759fca`. Parentheses are looked through. The exempt operands are:
    - the operand of `typeof`;
    - an operand of `===` / `!==` whose other operand the checker types `null` or `undefined`;
    - a value taken where the context accepts any value. That is a position of `contextualTypeIsTheRead`: a call or `new` argument, a `return`, or an arrow's expression body. The contextual type there must be `unknown` or `any`. This covers `Array.isArray(v)`, a pass to an `unknown` parameter (a user predicate), `xs.includes(v)` on a list of `unknown`, and a return from a function whose result is `unknown`.
  - Still a value read, so still refused at a union: a return at the union, a binding, an argument of a typed parameter, a conditional branch (the checker types it at the conditional's own type), `??`, a comparison with a literal, and a return with no declared result type (no contextual type).
  - Why the exemption is sound: an `any`-typed library parameter (`String(v)`) now receives the carrier and is still refused, by `unknown-uses.ts`, with its own E101 reason.
  - **Audit of every inspection form:** each has a positive row in `input.ts`:
    - `typeof`: `strOrNumLen`, `snKind`, and `numListKind` (`v is number[]`) plus `dateListKind` (`v is Date[]`), which cover both typed-array refusal paths;
    - `=== null`: `strOrNull`;
    - `=== undefined`: `snUndef`;
    - `Array.isArray`: `snIsArray`;
    - a pass to an `unknown` parameter: `snPlain`;
    - `includes`: `snFound`;
    - a return at `unknown`: `snOrNull`;
    - parentheses: `snParen`.
    - Not applicable at a union of primitive kinds: `Object.hasOwn`/`keys`/`values` (their parameter is `object` / `{}`, not `unknown`, so the read stays a value read) and `k in v` (TSL-E201).
  - **Message reworded** so it does not assume a type predicate: "an `unknown` value read as a value where it is narrowed to a union of kinds (…): … a value read (a return, a binding, a typed argument or operand) is admitted only where the value is narrowed to one kind (…); an inspection (`typeof`, `=== null` / `=== undefined`, `Array.isArray`, a pass to an `unknown` parameter) reads it at any narrowing".
  - **Tests:**
    - Front, positive rows: the 13 functions above, plus the helpers `isStrOrNum`, `isNumList` and `isDateList`, are "extracted". A new test pins the type of every read of `v`. For `strOrNumLen` the reads are `[carrier, carrier, carrier, str, num]` and for `strOrNull` `[carrier, carrier, carrier, str]`. In the other eight functions (`snKind`, `snParen`, `snUndef`, `snIsArray`, `snPlain`, `snOrNull`, `numListKind`, `dateListKind`) every read is the carrier.
    - Front, negative rows (`refused.ts`): `snBack`, `abBack` and `optStrBack` (lines 77, 81, 85) are still refused. New: `snPass` (91), `snRet` (94), `snIsA` (98), `snCond` (102), `snNullish` (104) and `snInferred` (107). Each is TSL-E101 "read as a value where it is narrowed to a union of kinds".
    - Translate (Node vs Lean): `RESULTS` and `ROWS` gain the 11 exported positive functions over `VALUES`, plus `snFound` over 4 lists × 6 needles and 3 non-arrays. Lean elaborates every guard.
    - Sanity check that the new guards are evaluated: temporarily inverting the guard of `snParen("ab")` made "every row agrees with Node" fail. Restored.
  - **Spec 008** (rev 1.71, CCR-EL-294; the same unmerged entry): the E101 row and its Change History now say a VALUE read (a return, a binding, a typed argument or operand) of a typed-array or union-of-kinds narrowing is refused, by a type predicate or by `typeof` tests, and that an inspection of such a value reads the carrier and is admitted.
  - **qadi `JsonHazard.ts#rebuildJson`, re-checked:** still TSL-E101, now under the new message. Its line-167 `return value` is a value read whose contextual type is `Schema.Json`, not `unknown`. `71-census-freshness` → ok, `qadi.json` fresh (65/986 extracted, qadi `a3ac039a`), no regeneration needed.
- Acceptance (re-run for this diff):
  - `npx vitest run packages/front/test/unknown-inspection.test.ts` → exit 0, 73 passed.
  - `npx vitest run packages/translate/test/unknown-inspection.test.ts` → exit 0, 3 passed (real Lean).
  - Spec checks: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0.
  - `pnpm check` exits 0: deferred to §9 step 5.
- Cheap gates:
  - `pnpm typecheck:packages` → exit 0;
  - `node scripts/check-front-hygiene.mjs` → ok;
  - `node scripts/check-plan.mjs` → exit 0 (650 valid; the only warnings are the two stale trackers expected on a branch);
  - `npx vitest run tests/check-fixture-types.test.ts tests/vitest-projects.test.ts tests/qadi-snapshot.test.ts tests/spec-gate.test.ts` → 31 passed.
- Pre-review gate (whole suite of every package in `git diff --name-only main...HEAD`):
  - `npx vitest run packages/front` → 127 files, 7909 passed;
  - `packages/translate` → 166 files, 3139 passed;
  - `packages/drt` → 14 files, 381 passed;
  - `packages/tsir` → 31 files, 1952 passed;
  - `packages/cli` → 31 files, 878 passed.
  - Check-steps, one at a time with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>`, all ok: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 80-drt-pr and 88-census-generality-fresh.
  - The goldens, the Lean corpus, the digest, the verify report, the DRT pin and both censuses do not move. No Lean file changed.
- Implementer mutations → killing test (front `unknown-inspection.test.ts` unless named):
  - F8-M0, the exemption removed (`inspectionOperand` → `false`): killed by 9 front "is extracted" rows and the read-type test, and in translate by "every row's function is extracted" and "every row agrees with Node" (the Lean probe fails).
  - The exemption removed at the union only: killed by the same 10 front tests.
  - `typeof` → `false`: `strOrNumLen`, `snKind`, `numListKind`, read-type test.
  - The nil test → `false`: `strOrNull`, `snUndef`. `null` only: `snUndef`. `undefined` only: `strOrNull`.
  - The nil test → `true` (any other operand): `refused.ts#snIsA`.
  - The `===`/`!==` operator check dropped: `refused.ts#snNullish`.
  - The contextual test → `true`: `refused.ts#snPass`, `#snRet`. → `false`: `snIsArray`, `snPlain`, `snFound`, `snOrNull`. `any` dropped: `snIsArray`, `snFound`. `unknown` dropped: `snPlain`, `snOrNull`.
  - `contextualTypeIsTheRead` dropped: `refused.ts#snCond`.
  - No contextual type → `true`: `refused.ts#snInferred`.
  - The parenthesis walk dropped: `snParen`.
  - The typed-array exemption removed: on the mapped-type path by `numListKind`; on the checker path by `dateListKind`.
  - The round-3 M1 (union refusal removed) is still killed by `snBack`, `abBack`, `optStrBack` and the six new negative rows.
  - **Equivalent:** the `otherType === undefined` guard flipped to `true`. It is taken only when the checker's read of the other operand of `===` is lost (`certain`), which no well-typed program reaches: a `null` keyword or `undefined` identifier always has a type.
  - **Simplified:** the `!facts.has("union")` guard on the nil operand was dropped. Facts are flag-based (`tsapi.ts`), so a union never carries the `null`/`undefined` flag and the guard could never fire.
- Baseline-only: not applicable (no full check; §7).
- Flakes: none. Load stayed between 3 and 10 throughout.
- Deviations: none new. (1) to (6) of the first entry stand, and follow-ups T-P0-76/77/78 are filed.
- Next: the reviewer repeats steps 1–4 for this diff, the F8 mutation (exemption removed) and M1, then the pre-merge gate (merge train). On a rebase, R4 regenerates `qadi.json` (fresh at `1b677a36`).

### 2026-12-11T23:09Z · wf47-rev-T-P0-45 · review → in-progress (changes requested, round 4)
- Reviewed: branch `tsl/T-P0-45-inspected-unknown` at `13ed8a07` (already on `main` `1b677a36`). The merge train is named in the prompt. This is not a solo exception: the `vitest.config.ts` hunk only adds `SPAWNING_TESTS` entries, and the priority is `normal`. No rebase and no pre-merge gate, because the outcome is not approve.
- §9 step 1: `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. All 85 changed files are inside `touches`. The F8 diff matches round 3's fix request: an inspection operand keeps the carrier, a value read at a union of kinds or at a typed array is refused, the message is reworded, and the spec 008 row and its Change History are updated.
- Acceptance re-run:
  - `npx vitest run packages/front/test/unknown-inspection.test.ts packages/translate/test/unknown-inspection.test.ts packages/drt/test/unknown-carrier.test.ts tests/vitest-projects.test.ts` → exit 0, 86 passed.
  - `lake build TsLean.Tests TsLeanCorpus` → exit 0.
  - `check-lean-axioms.mjs TsLeanCorpus` and `check-lean-axioms.mjs TsLean` → both clean.
  - `gen-tsir-goldens.mjs --check` → 51 byte-identical.
  - `gen-corpus-lean.mjs --check` → 142 byte-identical.
  - Spec checks (`check-registries`, `check-links`, `check-ccr`) → exit 0.
- Cheap gates:
  - `pnpm typecheck:packages` → exit 0.
  - `check-front-hygiene` → ok.
  - `check-plan.mjs` → exit 0: 650 valid, and the only warnings are the 2 trackers that are stale on a branch.
- Reviewer mutations of `inspectionOperand` and `unknownReadType` (front `unknown-inspection.test.ts`):
  - Killed:
    - R1, the exemption returns `false`: 12 tests.
    - R2, the `typeof` arm → `false`: `strOrNumLen`, `snKind`, `snParen`, `numListKind`, `dateListKind`, and the read-type test.
    - R3, any contextual type is exempt: `refused.ts#snPass`, `#snRet`.
    - R4, the parenthesis walk is disabled: `snParen`.
    - R5, the mapped typed-array exemption is removed: `numListKind`.
    - R6, the checker typed-array exemption is removed: `dateListKind`.
    - R7, the nil test is `null` only: `snUndef`.
    - R9 (= M1), the union refusal is off: the 9 `refused.ts` union rows.
  - Translator check: `isNull`/`isUndef` swapped at `translate/src/expr.ts:547` → killed by translate "every row agrees with Node". The `strOrNull` and `snUndef` guards fail in Lean, so the new rows run.
  - **Survivor R8:** `!==` dropped from the operator test (`if (operator !== EqualsEqualsEqualsToken) return false`). All 73 front tests pass, and no fixture row has `!==` on a union-narrowed or typed-array-narrowed read. The implementer's "`===`/`!==` operator check dropped → `snNullish`" removes the whole test, which is a different mutation.
- Independent probe: an untracked fixture and test under `packages/front/test/fixtures/zz-rev-f8` and `packages/translate/test/zz-rev-f8.test.ts`, extracted, translated and elaborated by the real Lean compiler, then deleted. The worktree is clean.
  - Sound:
    - `JSON.stringify(v)` → E101.
    - `id(v)` at an inferred `T` → E101.
    - `id<unknown>(v)` → extracted, elaborates.
    - `Object.is(v, null)` → E207.
    - `xs.push(v)` → E313.
    - `s.has(v)` on `Set<unknown>` → E101.
    - `typeof (b ? v : 1)` → E101.
    - A return of a `v is number[]` read at `unknown`, and a pass of it to an `unknown` parameter → extracted, elaborates.
    - `v !== undefined` at a union narrowing → extracted, elaborates.
  - **Ill-typed Lean:** see F9.
- baseline-only: n/a (no full gate, because the outcome is not approve).
- Findings (checklist):
  - [ ] **F9 (front/translator disagreement, F1/F4 class: an extracted declaration whose Lean does not elaborate).** The front end admits `v === x` / `v !== x` of the carrier whenever `x`'s TYPE is `null` or `undefined`:
    - `unknown-uses.ts` `isNil` (line 142) tests `e.type.k`, though its doc says "a nil constant".
    - F8's `inspectionOperand` uses the same type test (`facts.has("null") || facts.has("undefined")`).
    - The translator's `eq` case decides by a CONSTANT (`nilConstKind`, `translate/src/expr.ts:1774`: the `null` literal or the `undefined` libConst). A non-constant nil operand therefore falls through, and the emission compares `TsLean.Unknown` with `Unit`: Lean `Type mismatch … has type Unit but is expected to have type Unknown`.
    - Reproduced (each extracted, each fails `lean` with status 1):
      ```ts
      export const nullVarPlain = (v: unknown, w: unknown): boolean => (w === null ? v === w : false)
      export const nullParam = (v: unknown, n: null): boolean => v === n
      export const undefParam = (v: unknown, u: undefined): boolean => v !== u
      const NIL = null
      export const nullConst = (v: unknown): boolean => v === NIL
      export const optCmp = (v: unknown, o: string | undefined): boolean => (o === undefined ? v === o : false)
      // F8 extends it to a union-narrowed read:
      const isSN = (v: unknown): v is string | number => typeof v === "string" || typeof v === "number"
      export const nullVar = (v: unknown, w: unknown): boolean => (isSN(v) && w === null ? v === w : false)
      ```
    - The flaw predates F8 (round 1), but it is this task's: `main` refuses every `unknown`. One such declaration breaks its module's `lake build TsLeanCorpus`, which is the F1 class.
    - Fix, either way:
      - (a) make the front end's nil test syntactic, in both `isNil` and `inspectionOperand`: the `null` keyword, the `undefined` identifier (the forms `nilConstKind` accepts), and parentheses. Every other `===` of the carrier stays refused, as identity (E303) or E101.
      - (b) or teach the translator's `eq` case that an operand whose type is `null`/`undefined`/`void` is a nil, emitting `isNull`/`isUndef` of the carrier after the other side's bindings.
    - Either way, add these shapes as rows: negative rows for (a); Node-vs-Lean rows over `VALUES` for (b).
  - [ ] **F10 (untested branch of the F8 exemption).** Survivor R8 above: the `!==` arm of `inspectionOperand`'s operator test is reached by no test.
    - Fix: add a positive row with `v !== null` and a positive row with `v !== undefined` on a union-narrowed read. For example: `export const snNotNull = (v: unknown): boolean => (isStrOrNum(v) ? v !== null : false)`.
    - Put the rows in `input.ts`, the front positive list, the read-type test, and the translate `RESULTS`/`ROWS`, so R8 is killed in front and checked against Node in Lean.
- Next: fix F9 and F10 with tests. The next review repeats steps 1–4 for the new diff, R8, an F9 mutation and the F8 mutations R1–R7, then the pre-merge gate (merge train). On a rebase, R4 has `qadi.json` as its regenerated file; re-check `JsonHazard.ts#rebuildJson` if the nil test changes.

### 2026-12-11T23:34Z · wf47-impl-T-P0-45 · in-progress → review
- Did: fixed F9 and F10 of wf47-rev-T-P0-45 round 4. Every edit is inside `touches`, so no scope amendment was needed. The branch is still on `main` `1b677a36`, so no rebase was needed.
  - **F9, fix (b), generalised.** In the translator's `eq` case (`packages/translate/src/expr.ts`), the new `nilOperandKind` replaces `nilConstKind` as the nil test of an operand. An operand is a nil when it is a nil constant, as before, or when its TSIR type is `null` or `undefined`, whatever its form. That covers a parameter typed `null`, `const NIL = null`, and a read narrowed to a nil. The existing nil machinery then applies unchanged:
    - against the carrier: `TsLean.Unknown.isNull` / `isUndef`;
    - against an option: `.isNone`, or statically false when the option's absent value is the other nil;
    - two nils: statically `null === undefined`.
    Both operands' bindings are kept in source order; only the nil side's `Unit` term is dropped.
    - `void` is deliberately not a nil: a `() => void` slot may hold a function that returns a value.
    - Why (b) and not (a): the front end's type-based test is right, because a value of type `null` can only be `null`. Only the translator was narrower.
    - The generalisation also fixes a bug that predates this task and is the same F9 class: `(o: string | undefined, u: undefined) => o === u` extracted on `main` and emitted `o == u` (Option against Unit, ill-typed). `(n: null, u: undefined) => n === u` would have compared `() == ()`, which is true where JavaScript says false. Both are now rows. It is a deviation in scope only, inside `packages/translate/src/**`.
    - The `isNil` doc in `unknown-uses.ts` now says what it tests: a nil-typed operand, constant or not. Its code is unchanged.
  - **F10:** new positive rows `snNotNull` (`v !== null`) and `snNotUndef` (`v !== undefined`) on a `string | number`-narrowed read.
  - **Rows added:**
    - `input.ts`, F9: `nullParam`, `nullParamFirst` (the nil on the left), `undefParam` (`!==`), `nullConst`, `nullVarPlain`, `optCmp`, `nullVar` (F8 union-narrowed), `optUndefParam`, `optUndefParamFirst` and `nilPair`.
    - Front: all 12 rows are in the "is extracted" list. `snNotNull`, `snNotUndef` and `nullVar` are in the read-type test, where every read of `v` is the carrier.
    - Translate: all are in `RESULTS`/`ROWS` and checked against Node in real Lean. The F9 rows run over all of `VALUES`, with `w ∈ {null, undefined, "a", 1}` and `o ∈ {undefined, "a"}`. `optUndefParam*` runs over `o ∈ {undefined, "a", ""}`.
    - The emission test pins `nullParam` → `return (TsLean.Unknown.isNull v)`, `undefParam` → `return (!(TsLean.Unknown.isUndef v))` and `optUndefParam` → `return (o).isNone`.
- Acceptance (re-run for this diff):
  - `npx vitest run packages/front/test/unknown-inspection.test.ts packages/translate/test/unknown-inspection.test.ts` → exit 0: 88 passed (front 85, translate 3, with real Lean).
  - `npx vitest run tests/check-fixture-types.test.ts tests/vitest-projects.test.ts` → 13 passed.
  - Spec checks (`check-registries && check-links && check-ccr`) → exit 0. No spec file changed.
  - `pnpm check` exits 0: deferred to §9 step 5.
- Cheap gates:
  - `pnpm typecheck:packages` → exit 0.
  - `node scripts/check-front-hygiene.mjs` → ok.
  - `node scripts/check-plan.mjs` → exit 0: 650 valid, and the only warnings are the 2 trackers that are stale on a branch.
- Pre-review gate:
  - Whole suites:
    - `npx vitest run packages/front` → 127 files, 7921 passed.
    - `packages/translate` → 166 files, 3139 passed.
    - `packages/drt` → 14 files, 381 passed.
    - `packages/tsir` → 31 files, 1952 passed.
    - `packages/cli` → 31 files, 878 passed.
  - Check-steps, one at a time with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>`, all ok: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus and 88-census-generality-fresh.
  - Nothing generated moves: goldens, Lean corpus, digest and both censuses are unchanged. No corpus declaration compares with a non-constant nil. qadi `JsonHazard.ts#rebuildJson` is unaffected, because the front end did not change.
- Implementer mutations → killing test (translate `unknown-inspection.test.ts` unless named):
  - MA, the typed-nil arm off (`nilOperandKind` = `nilConstKind`, which is `main`'s behaviour) → "emitted on the carrier" and "every row agrees with Node" (Lean fails to elaborate).
  - MB, a `null`-typed operand read as `undefined` → both tests.
  - MC, the `undefined` arm dropped → both tests.
  - MD, the `null` arm dropped → both tests.
  - ME, an `undefined`-typed operand read as `null` → both tests.
  - Reviewer R8 (front `inspectionOperand`: `!==` dropped from the operator test) → now killed by front `snNotNull is extracted`, `snNotUndef is extracted` and the read-type test.
  - Superseded: an earlier draft added a separate unknown-only branch. Its l-side `isUnknownType` guard survived, and the `o === u` probe showed that the existing translator was ill-typed there too. That led to the generalisation above, which has no unknown-specific guard left to mutate.
- Baseline-only: not applicable (no full check; §7).
- Flakes: none. Load was between 3 and 12.
- Deviations: the F9 fix also covers non-`unknown` comparisons with a nil-typed operand (an option against `undefined`, `null` against `undefined`), which were ill-typed or wrong on `main`. That is the same `eq` code path. (1) to (6) of the first entry still stand.
- Next: the reviewer repeats steps 1–4 for this diff, MA, R8 and the F8 mutations R1–R7, then the pre-merge gate (merge train).

### 2026-12-11T23:56Z · wf47-rev-T-P0-45 · review (approved (train), round 5)
- Reviewed: branch `tsl/T-P0-45-inspected-unknown`, the F9/F10 fix `59fd3aea`, rebased onto `main` `b40824d7` (head after rebase `77569ddf`; `main` moved only by the plan commit filing T-P4-16, which touches no input of this task). The merge train is named in the prompt; not a solo exception (the `vitest.config.ts` hunk only adds `SPAWNING_TESTS` entries, priority `normal`). Train applies: no full gate, no merge.
- §9 step 1: `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; 85 changed files, all inside `touches`. The F9 fix (b) is in `packages/translate/src/expr.ts` (`nilOperandKind`), the front `isNil` code is unchanged (doc only), and F10's rows are present.
- Deviation judged: the F9 generalisation also changes non-`unknown` comparisons with a nil-typed operand. Accepted: reproduced below that those shapes were reachable (extracted) and are now emitted correctly against Node; same `eq` code path, inside `packages/translate/src/**`.
- Acceptance re-run:
  - `npx vitest run packages/front/test/unknown-inspection.test.ts packages/translate/test/unknown-inspection.test.ts packages/drt/test/unknown-carrier.test.ts tests/vitest-projects.test.ts` → exit 0, 98 passed.
  - `lake build TsLean.Tests TsLeanCorpus` → exit 0; `check-lean-axioms.mjs TsLeanCorpus` and `TsLean` → clean.
  - `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-corpus-lean.mjs --check` → 142 byte-identical (before and after the rebase).
  - Spec checks (`check-registries && check-links && check-ccr`) → exit 0.
  - `pnpm check` exits 0: left to the merge train (§9.1), not ticked here.
- Independent probe (throwaway fixture `packages/front/test/fixtures/zz-rev-f9` + `packages/translate/test/zz-rev-f9.test.ts`, deleted; worktree clean): 13 declarations extracted, translated and checked by 89 `#guard`s against Node in real Lean → status 0. Shapes: a nil-typed CALL operand on either side (`v === mkNull()`, `mkNull() !== v`: the call's binding is kept, result `isNull`), `u === v` with `u: undefined` on the left, a statement-level `if (v === n)`, `w === undefined ? w === v : true`, non-`unknown` sides (`number === undefined`, `string|null === undefined`, `string|null !== null`, `null === boolean`, `string|undefined === null`), `n === null` with `n: null`. `v === x` with `x: void` → refused TSL-E303 (front and translator agree that `void` is not a nil).
- Reviewer mutations (independent):
  - RM1 the `null`-type arm of `nilOperandKind` off → killed by translate "emitted on the carrier" and "every row agrees with Node".
  - RM2 the `undefined`-type arm off → killed by the same two tests.
  - R8 (round 4 survivor, `!==` dropped from `inspectionOperand`'s operator test) → now killed: front `snNotNull`, `snNotUndef` "is extracted" and the read-type test.
  - R1 the F8 exemption returns `false` → 15 front tests fail.
  - R10 the nil facts test `null` only → killed by `snUndef`, `snNotUndef`, read-type test.
  - R11 front `isNil` made syntactic (literal/libConst only) → killed by 7 F9 "is extracted" rows and the read-type test.
  - RM4 the type arm preferred over the constant → survives; equivalent (a nil constant's TSIR type is its own nil).
  - RM3 the type arm restricted to a `var` operand → survives: every F9 fixture row's nil side is a variable read. Not a removed or inverted guard (the implementation has no form-dependent branch); the non-variable form is covered by the probe above (`mkNull()` rows). Recorded as a non-blocking note; a regression test for a call-form nil operand would be a cheap follow-up.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `check-front-hygiene` → ok; `check-plan.mjs` → exit 0 (651 valid; 2 warnings, the trackers stale on a branch); `npx vitest run tests/check-fixture-types.test.ts tests/vitest-projects.test.ts tests/qadi-snapshot.test.ts tests/spec-gate.test.ts` → 31 passed.
- Pre-merge gate (on `1b677a36`, then rebased onto the plan-only `b40824d7`; `check-plan`, goldens and corpus `--check` re-run after the rebase):
  - `npx vitest run packages/front` → 127 files, 7921 passed; `packages/translate` → 166, 3139; `packages/drt` → 14, 381; `packages/tsir` → 31, 1952; `packages/cli` → 31, 878 (includes the digest freshness test `verify.test.ts`).
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>`, one at a time: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 80-drt-pr, 88-census-generality-fresh → all passed.
  - R4: goldens, Lean corpus, digest and both censuses are fresh on the rebased tree; nothing to regenerate (no commit).
- baseline-only: n/a here (the full gate is the train's). Flakes: none; load 3–10.
- Verdict: approved (train). Findings F9 and F10 closed.
train: ready

### 2026-12-12T00:05Z · wf47-train-1 · review → in-progress (changes requested: merge train wf47-train-1)
- Train wf47-train-1 (PROTOCOL §9.1) stacked T-P4-08 (fa7483d3) then this branch (c742f275, cherry-picked cleanly; stack top a0bf8c9e) on `main` b40824d7. R4 on the top: `gen-tsir-goldens.mjs` and `gen-corpus-lean.mjs` → no change.
- Full gate on the stack top: `pnpm check` → exit 1, one failed step: `68-test-time-budget` (`test-time-budget: 12611 tests judged, 0 over budget: FAILED`). Every other step ok. Load 1.4 to 4 during the run.
- The failure: `budget for a test that did not run`, twice:
  - `packages/front/test/lower-panic.test.ts > a contained checker panic never accepts what the lowering refuses (T-CHK-04) > panic: symbolAt (49 panic positions)`
  - `... > panic: typeOfSymbol (21 panic positions)`
  This branch adds the `unknown-inspection` fixture to `lower-panic.test.ts`'s `FIXTURES`, so those two test names become `symbolAt (51 panic positions)` and `typeOfSymbol (23 panic positions)`; `scripts/test-time-budgets.json` (lines 76 and 175) still keys the old names, so check-step 68 fails.
- Bisect (targeted, `npx vitest run packages/front/test/lower-panic.test.ts -t 'panic: (symbolAt|typeOfSymbol) \('`): on the T-P4-08 prefix fa7483d3 the names are `(49 …)`/`(21 …)` (match the budgets: green); on the stack top a0bf8c9e they are `(51 …)`/`(23 …)` (red). Not reproducible on `main` alone. Culprit: this task.
- Also seen in the same step (not a failure on its own): `symbolAt (51 panic positions)` took 23192 ms in the suite against an allowed 20020 ms (default 10010 ms × margin 2, load1 3.77); alone 16252 ms (and 16239 ms in the bisect run), within budget, so the excess was load (§11.10). It is the tightest test of the three suites (2.32 of budget): consider whether the renamed entry needs an explicit budget.
- [ ] Update `scripts/test-time-budgets.json` for the two renamed tests (rename the ids to the new panic counts; regenerate by the T-P2-104 tool if it has one, rather than by hand), adding the file to `touches` by §6.3 if it is not there, and re-run check-step 68 (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 68-test-time-budget`) → ok.
- Then back to review; the reviewer re-runs steps 1-4 for the new diff and the pre-merge gate, and the branch re-boards a train.

### 2026-12-12T01:55Z · wf47-impl-T-P0-45 · in-progress → review (merge-train fix, wf47-train-1)
- Did:
  - [x] Train finding (check-step 68): renamed the two stale budget ids in `scripts/test-time-budgets.json` to the current titles, `panic: symbolAt (51 panic positions)` and `panic: typeOfSymbol (23 panic positions)` (commit c73ff066). No regeneration tool exists for the file (T-P2-104 re-derives each `ms` from the figures and only judges); the `derivation.heaviestTest` keys stay the profiled `(49 …)`/`(21 …)` figures ids, so `ms` re-derives unchanged (20261, 10010). A `$comment` line records the rename. No explicit budget raised (the step forbids it; the tightest of the two ran at 1.15 of budget, well inside the margin 2).
  - [x] Found by my full run (not in the train's report): check-step 83 `builtin-ids` failed, 4 findings: the four new `FormId`s `Array.includes:unknown`, `Object.hasOwn:unknown`, `Object.keys:unknown`, `Object.values:unknown` were named in none of EL-COMP-014 §6.3 / 015 / 012 §6 / 006 §4. Fixed (commit 6590bf4a): a `FormId` row for `Array.includes:unknown` in EL-COMP-014 §6.3 (revision 1.12) and a `Form` table of the three `Object.*:unknown` forms in EL-COMP-015 §5 (revision 1.5), each with a Change History entry citing CCR-EL-294; the CCR-EL-294 entry in `spec/README.md` names the two new revisions.
  - §6.3 touches amendment: `scripts/test-time-budgets.json`, `spec/components/014-jsarray-semantics.md`, `spec/components/015-jscollections-semantics.md` (no active `claimed`/`in-progress`/`review` task lists them or a covering glob; checked in the primary checkout).
- §7 exception (a) applies (the diff now touches `scripts/**`): the implementer full run.
  - Run 1 (on c73ff066): `pnpm check` → exit 1, one failed step `83-builtin-ids` (above); `68-test-time-budget` ok (12611 judged, 0 over budget). The vitest phase did not run (the gate stops before it).
  - Run 2 (on 6590bf4a, confirming the fix of run 1's failure): `pnpm check` → exit 0, `run-check: all steps passed`; `83-builtin-ids` ok; `68-test-time-budget: 12611 tests judged, 0 over budget: OK`; vitest ratchet: 15586 tests, 0 unexpected failures, 3 known failures (the `evaluate-decision.differential` baseline). baseline-only: yes. Load 1.7 to 4.
- Gates:
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 68-test-time-budget` → exit 0 (front 7652 tests, translate 3012; tightest `symbolAt (51 …)` 1.15, `typeOfSymbol (23 …)` 1.08 of budget; load1 3–4).
  - `node scripts/check-builtin-ids.mjs` → ok; `npx vitest run tests/spec-gate.test.ts tests/check-builtin-ids.test.ts` → 35 passed; `npx vitest run tests/test-time-budget.test.ts` → 20 passed.
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (290 registered, 290 cited).
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 651 valid (2 warnings: trackers stale on a branch, by design).
- Mutations (the fixes are data, not guards): the old budget ids → step 68 fails `budget for a test that did not run` (the train's red run, reproduced by its bisect); without the spec rows → step 83 fails with the 4 findings (my run 1). Both killed.
- Acceptance "`pnpm check` exits 0": my run 2 is exit 0 (exception (a)); the reviewer's §9 step 5 / the train's gate still ticks it.
- Process note for the orchestrator: the train's entry reports only step 68 red; step 83 was red on this branch too (the four `FormId`s were introduced in c1236dc9). Either the train's summary missed it or the gate stopped earlier; worth a look at how the train reads the step summary.
- Open: none. Reviewer: steps 1–4 on the new diff (c73ff066, 6590bf4a) and the pre-merge gate; then re-board a train.

### 2026-12-12T02:40Z · wf47-rev-T-P0-45 · review → done (approved, solo, round 6)
- Reviewed: the merge-train fix commits `c73ff066` (budget ids) and `6590bf4a` (step-83 spec rows), plus the handoff `cf969520`, on top of the round-5 approved diff. The branch is based on `main` `b40824d7` (no rebase needed). Solo exception: the diff now touches `scripts/**` (§7 exception (a)), so §9 step 5 runs the full gate once here and merges (train: solo).
- §9 step 1: `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; the three new paths are in the §6.3 touches amendment. `scripts/test-time-budgets.json` has no generator (only check-step 68 and `tests/test-time-budget.test.ts` read it), so the hand rename of the two ids is the right fix; `ms` and `derivation` are unchanged and re-derive (step 68 ok). The spec text in 014 §6.3 and 015 §5 agrees with `lean/TsLean/Value.lean` (`ownFields`, `keys`, `values`, `hasOwn` including an array's `length`, model failure off an object or array).
- Deviations judged: (1) implementer full runs under §7 exception (a): allowed. (2) Fixing step 83, which the train's entry did not report: reproduced independently, below; accepted (the earlier round-5 pre-merge gate did not include step 83 either).
- Reviewer mutations (independent):
  - 014 §6.3 reverted to `c742f275` → `node scripts/check-builtin-ids.mjs`: 1 finding (`Array.includes:unknown` named in no spec) → killed.
  - 015 §5 reverted to `c742f275` → 3 findings (`Object.hasOwn/keys/values:unknown`) → killed.
  - Budget ids: the old `(49)`/`(21)` ids are the train's red step 68 (its bisect); with the new ids step 68 is ok in my full run (12611 judged, 0 over budget).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `check-front-hygiene` → ok; `check-plan.mjs` → 651 valid (2 warnings, trackers stale on a branch); `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-corpus-lean.mjs --check` → 142 byte-identical; spec checks (`check-registries && check-links && check-ccr`) → exit 0 (290/290); `npx vitest run tests/spec-gate.test.ts tests/check-builtin-ids.test.ts tests/test-time-budget.test.ts tests/vitest-projects.test.ts` → 62 passed.
- R4: goldens and Lean corpus fresh (above); digest and censuses checked by the full gate (steps 71, 88, cli `verify.test.ts`); nothing to regenerate.
- Full gate (§9 step 5, once, on `cf969520` = `main` `b40824d7` + branch): `pnpm check` → exit 0, `run-check: all steps passed`; `68-test-time-budget` ok; `83-builtin-ids` ok; vitest ratchet 15586 tests, 0 unexpected, 3 known failures (`evaluate-decision.differential`). baseline-only: yes. Load 1 to 5.5.
- Verdict: approved; acceptance "`pnpm check` exits 0" ticked from this run. Status done.
train: solo
