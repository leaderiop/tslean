---
id: T-P3-11
title: "Enforce R-Exact (TSL-E305) in extraction under a sixth realm assumption (H-12 option b): declared properties are own, enumerable data properties"
phase: P3
lane: front
status: done
owner: omp-own-311
claimed_at: 2026-09-30T12:00Z
size: M
priority: normal
depends_on: [T-P3-08]
human_gate: H-12
touches:
  - "packages/front/src/extract.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/ownership/realm.ts"
  - "packages/front/src/ownership/integrate.ts"
  - "packages/front/src/specs.ts"
  - "packages/front/test/ownership-integration.test.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/ownership-realm.test.ts"
  - "packages/front/test/fixtures/ownership-exact/**"
  - "packages/front/test/fixtures/ownership-integration/**"
  - "fixtures/golden/tsir/**"
  - "proof/TsLeanProofs/SimplifyPolicy.lean"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "scripts/gen-tsir-goldens.mjs"
  - "packages/front/test/spread-merge.test.ts"
  - "packages/front/test/corpus-accounting.test.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - ".plan/reports/P2-proof-port/T-P2-11f.md"
  - ".plan/phases/P2-translator/tasks/T-P2-10-cli-verify-report.md"
  - ".plan/phases/P3-ownership/tasks/T-P3-13-exact-assumption-kind.md"
  - ".plan/phases/P3-ownership/tasks/T-P3-14-widening-flow-guard.md"
  - ".plan/phases/P3-ownership/tasks/T-P3-15-non-record-structural-flow.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-162
---

# T-P3-11 — Enforce R-Exact in extraction under a sixth realm assumption

> **Status:** `todo` (H-12 resolved 2026-09-29, option **b**) · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P3-08](T-P3-08-ownership-integration.md) (the passes are wired; R-Exact is computed, not enforced)

## Goal

T-P3-08 runs the exactness analysis on every extraction and reports its findings (`ExtractResult.exactnessFindings`); the option `enforceExactness` turns them into `TSL-E305` refusals and is off by default. On `fixtures/apps` enforcement refuses exactly `simplify-policy#simplify` (the subject of 25 merged theorems in `proof/TsLeanProofs/SimplifyPolicy.lean`) and `payment-service#withStoredReceipt`: both spread a parameter-derived record (`{ ...rule, condition: … }`, `{ ...state, payments }`), and a spread copies OWN enumerable properties only (Node: `Object.create({ effect: "Deny" }, …)` loses `effect`).

The human owner resolved H-12 with **option (b)** ([DECISIONS-NEEDED](../../../DECISIONS-NEEDED.md), resolution log 2026-09-29): add a **sixth named realm assumption** to spec 007 §10, *"declared properties are own, enumerable data properties"*, under a CCR. Spreads over declared-shape values stay extracted and their theorems stay, **conditional on the stated assumption**. R-Exact is then **enforced** for everything the assumption does not cover. This task carries that decision out.

## Deliverables

1. **Spec (CCR reserved in the claim commit, PROTOCOL §8).** EL-COMP-007 §10 states SIX realm assumptions verbatim, the sixth being "declared properties are own, enumerable data properties" (the exact wording is fixed here and reused byte for byte by `realm.ts` and every report); §6 states the admitted case: a spread (object spread, and the spread sources of `spreadMerge`) whose source is a non-exact value of a declared record type is admitted under realm assumption 6 when it is in FIRST position (every later explicit field overrides it), as H-12 option (b) states it; any wider admission (a later-position spread) needs its own soundness argument written into the CCR, or stays refused. The result of such a spread is still NOT exact (its runtime key set may carry the source's excess own keys), so reflection over it (`Object.keys`/`values`/`entries`/`getOwnPropertyNames`/`getOwnPropertyDescriptors`, `Object.assign` sources, `JSON.stringify`, a further spread into a reflected value) stays refused with `TSL-E305`. §13 moves R-Exact to "enforced". EL-COMP-008: `TSL-E305` is produced (no longer only under an option). EL-COMP-005 §7 if it counts the realm assumptions. The Node counterexample (the `Object.create` witness) is recorded in §10 as what the assumption excludes.
2. **Front-end.** `realm.ts`: `REALM_ASSUMPTIONS` gains the sixth entry, `a:realm.6`; every TSIR module carries `a:realm.1`…`a:realm.6`. `exact.ts`: the first-position spread over a declared-shape non-exact value is no longer a finding; every other R-Exact finding is unchanged. `extract.ts` / `integrate.ts`: enforcement ON by default (remove `enforceExactness`, or keep it only as a test-only opt-OUT pinned like `reportOwnershipOnly` in `receiver-mutation.test.ts`, never set by production code).
3. **Explicit reliance, per declaration.** A declaration whose extraction depends on assumption 6 is NAMED in the output, not only covered by the module-wide `a:realm.6`: extraction records, for each admitted spread, a located, deterministic reliance on `a:realm.6` for its declaration (e.g. a `realm` assumption at the spread's span whose note names the rule, or an `ExtractResult` field the report consumes; pick one, specify it in the CCR, keep `tsir/0` per EL-COMP-005 §8 or bump it with the justification). On `fixtures/apps` exactly `simplify-policy#simplify` and `payment-service#withStoredReceipt` carry it. `proof/TsLeanProofs/SimplifyPolicy.lean`: the module docstring states that the 25 theorems about `simplify` (listed in the H-12 row) hold under realm assumption 6 (and the other five); theorem statements stay byte-identical, `#print axioms` unchanged. `withStoredReceipt` has no theorem; its TSIR reliance is its report entry. (When T-P2-10's `tsl-report/0` lands it lists these per-declaration reliances; note it in T-P2-10's handoff log if it is not done by then.)
4. **`//@ exact <param>`.** The annotation scanner (`exactParamNames` exists in `exact.ts`; `specs.ts` scans `//@ requires`/`ensures` only), with the ASSUMED boundary recorded as an assumption. `specs.ts` is also in T-PS-12's `touches`: claim after T-PS-12 is done (PROTOCOL §3.4), or split this deliverable into its own task if that blocks you, and log it.

## Acceptance criteria

- [x] spec 007 §10 lists six realm assumptions verbatim, §6 the admitted first-position spread and the still-refused reflection over its result; CCR row in `spec/README.md` cited in 007 (and 005/008 where changed); `check-registries`/`check-links`/`check-ccr` exit 0
- [x] every TSIR module (goldens regenerated) carries `a:realm.1`…`a:realm.6`; `ownership-integration.test.ts` / `ownership-realm.test.ts` pin the six notes verbatim against `REALM_ASSUMPTIONS`
- [x] enforcement is the default; the census (`fixtures/apps`, all outcomes vs `main`) records every changed declaration: expected none (`simplify`, `withStoredReceipt` stay extracted), and `exactnessFindings` on `fixtures/apps` is empty; any other change is listed with its reason
- [x] `simplify-policy#simplify` and `payment-service#withStoredReceipt` carry the located, per-declaration reliance on `a:realm.6`, and no other `fixtures/apps` declaration does (test)
- [x] negative tests (each fails before the change where applicable): a spread over a non-exact value followed by `Object.keys`/`JSON.stringify`/`Object.assign` of the result → `TSL-E305`; a non-first-position spread over a non-exact value → `TSL-E305` (unless the CCR admits it with its argument); a first-position spread over a parameter → extracted with the reliance; the `Object.create` witness documented as outside assumption 6 (Node shows the divergence; the test names it)
- [x] `lake build TsLeanProofs` exit 0, `SimplifyPolicy.lean` statements byte-identical (docstring change only), `check-lean-axioms TsLeanProofs` clean
- [x] `pnpm check` exits 0; generators `--check` twice byte-identical; PROTOCOL §7 satisfied

## Pitfalls

- The assumption covers how DECLARED properties are stored (own, enumerable, data), not WHICH keys exist: excess own keys from structural typing are still possible, so a spread result is never exact.
- Do not widen R-Exact's admitted set beyond the decision silently; every admitted shape is named in §6 and has a test.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29T22:50Z · omp-reviewer · needs-human → todo (H-12 resolved, option b)
- The human owner resolved H-12 with option (b) (DECISIONS-NEEDED resolution log, 2026-09-29): a sixth realm assumption "declared properties are own, enumerable data properties" in spec 007 §10 under a CCR; spreads over declared-shape values stay extracted, their theorems conditional on the stated assumption; R-Exact enforced for everything else. Task text rewritten to implement (b) (the (a)/(c) branches are gone); size S → M (spec + analysis + per-declaration reliance + goldens + proof docstring). `human_gate: H-12` kept for traceability (resolved, so it does not block eligibility). CCR not reserved yet: reserve it in the claim commit.

### 2026-09-30T15:10Z · omp-own-311 · in-progress → review
- Did: `ownership/realm.ts` six assumptions (`a:realm.6` = "declared properties are own, enumerable data properties"). `ownership/exact.ts`: a spread is admitted under assumption 6 when it is FIRST (spreadUpdate: no explicit field's source span precedes the base; spreadMerge: source 0, or first of a `when` branch that is itself first), its value's type is a declared record (through aliases), and every field of the literal's record is declared by the source or set by a later top-level property; each admission is a located `RealmReliance`, callers/value-references of a relying declaration get one `through <callee>` (fixpoint). Two holes closed in R-Exact: module constants are now checked, and a WIDENING of a non-exact value to a record naming a field the value's type lacks (the translator's `coerceValue` rebuilds it with `none`, JS reads an excess own key: `const n: Noted = r`) is refused at every flow the translator converts (let, return, lambda body/return, required object field, same-program call arg, cond arms; nested/array/option → deep exactness). `integrate.ts`/`extract.ts`: `enforceExactness` REMOVED (no opt-out; tests needing raw IR use the existing test-only `reportOwnershipOnly`); `ExtractResult.realmReliances` (`decl`, `assumption`, `id: a:realm.6.<name>.<n>`, `span`, `note`), the same as `realm` assumptions on the module after `a:realm.1..6`; `specs.ts`: `//@ exact <param>` scanned in the shared block syntax (`collectExactBoundaries`, before the ownership passes), malformed → TSL-E260, non-parameter → TSL-E262 (no new code), boundary `a:exact.<fn>.<param>` (kind `cast`, follow-up T-P3-13) on surviving functions. `scripts/gen-tsir-goldens.mjs`: manifest `realmReliances`. Spec 007 rev 1.5 (§6 admission + soundness argument + reliance + widening + exact boundary + enforcement; §10 six verbatim + Object.create witness; §13 enforced), 008 rev 1.19 (E305 row/footer, E260/E262 rows), README rev 1.163 CCR-EL-162; 005 unchanged (no key/node/kind added). `SimplifyPolicy.lean` module docstring + T-P2-11f report: 25 `simplify` theorems conditional on a6. T-P2-10 handoff note.
- Census (fixtures/apps, all 289 outcomes, branch vs main via scratch script): 0 changed; `exactnessFindings` main = [withStoredReceipt, simplify] → branch = []; reliances exactly `a:realm.6.withStoredReceipt.1` (apps/payment-service.ts:77:6) and `a:realm.6.simplify.1` (apps/simplify-policy.ts:109:12); no constant or widening finding. Front test fixtures (753 outcomes): 30 changed, all extracted → refused TSL-E305, all intended: expr `twoSpreads propBeforeSpread optMerge propsAroundSpread condSpread effectfulBefore` (non-first spread of a parameter), receiver-mutation `tempObjectAssign` (`Object.assign({y:1}, a)`, source a param), ownership-exact 23 reflective probes that T-P3-08 only reported (`keysOfExactParam` now extracts via its new `//@ exact p`).
- Goldens: every one of 47 modules gains `a:realm.6` (12 lines each), payment-service/simplify-policy gain their reliance assumption, manifest gains `realmReliances` (2 entries); 614 insertions, nothing else. `lean/` unchanged vs main (translator ignores assumptions).
- Acceptance: failing-first — the new/changed tests against the stashed old `packages/front/src` + `spec/`: 57 failed / 154 passed (5 files); after: all pass. `pnpm vitest run` ownership-exact 127, ownership-integration+realm+spread-merge+receiver-mutation+corpus-accounting 86 passed. Node witnesses (in ownership-exact.test.ts): `Object.create({effect:"Deny"},…)` rule fails the a6 predicate and `simplify(...).rules[0].effect === undefined`; plain and excess-key rules keep `effect`; `withStoredReceipt(Object.create({charges}),…).charges === undefined`, own charges kept; widening witness reads the excess `note`. Reflection probes refused TSL-E305: keys/values/getOwnPropertyNames/JSON.stringify/Object.assign source/second non-first spread of the result/uncovered field/widening; `Object.entries` refused by the lowering first (TSL-E115) and pinned E305 on synthetic TSIR; `for…in` TSL-E233, `in` TSL-E201 (lowering, earlier than R-Exact).
- Proof: `pp.all` dump (types + `collectAxioms`) of all 95 constants of `TsLeanProofs.SimplifyPolicy`, before/after: byte-identical (sha1 5e09ea2c…); everything after the module docstring byte-identical.
- Gates: `pnpm check` attempt 1 failed at front hygiene (the word `covers` in a specs.ts comment, a corpus name; reworded), attempt 2 exit 0 (3906 + 6 tests, 11m30s, load 5→147 from other processes); `pnpm tsc -p packages/tsconfig.json` 0; `gen-tsir-goldens --check` ×2 48 identical, `gen-corpus-lean --check` ×2 129 identical; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests tsl-oracle` 233 jobs ok; `check-lean-axioms` TsLean 1397 / TsLeanCorpus 2398 / TsLeanProofs 900 / TsLean.Examples 78 / TsLeanCorpus.Oracle 495 clean; per-module `lake build TsLeanCorpus.Apps.<M>` 47/47; check-registries/links/ccr/dod-table ok; check-assumptions 309, 0 undeclared; check-plan 236 valid (overlap warning with T-P0-59: goldens, spec/README.md; 005 not touched).
- Deviations: (1) widening refusal and constant checking are beyond the task text; both are R-Exact holes found while probing "spread into a non-declared shape" (the spread case is the same coercion as a plain `const n: Noted = r`), zero corpus impact. (2) `//@ exact` boundary uses kind `cast` (T-P0-59 holds packages/tsir) → T-P3-13. (3) `for…in`/`in` stay refused with their lowering codes, not E305. (4) An `//@ exact` above a function that ends up refused also yields TSL-E261 (existing block rule). (5) touches extended (listed in front matter): gen-tsir-goldens, 3 lowering tests, T-P2-11f report, T-P2-10 note, 2 follow-ups.
- Open: T-P3-13 (dedicated `exact` assumption kind, after T-P0-59), T-P3-14 (guard the widening flow list against the translator's `coerceTo` sites). Rebase: goldens will conflict with T-P0-58/T-P0-59 — regenerate, never hand-merge; spec/README.md Change History keep both entries.
- Next: reviewer re-runs the census scripts (`p311-census.mjs`, `p311-fixcensus.mjs` in the session scratchpad) or the corpus test in ownership-integration.test.ts.

### 2026-09-30T16:30Z · omp-reviewer · review → done (approved with a reviewer fix)
- Rebased onto main 05e5d3d (T-P0-59): `spec/README.md` Change History conflict kept both entries, T-P3-11's renumbered 1.164 (Revision 1.164); `ownership-realm.test.ts` auto-merged keeping `SCHEMA_VERSION`; goldens/corpus regenerated with the generators (no change beyond the branch's `a:realm.6`/reliances/manifest `realmReliances`; `lean/` identical to main). EL-COMP-007 1.5 / 008 1.19 did not collide.
- **Soundness finding (fixed by the reviewer):** realm assumption 6 is FALSE for values the Effect adapter itself models as records: an Error-derived data class (`Data.TaggedError`, `Schema.TaggedError`) holds a declared `message`/`cause` as an own NON-enumerable data property and `stack` as a non-enumerable accessor (Node, effect 4.0.0-rc.117: `{ ...new S({ a: 1, message: "m" }) }.message === undefined`). The adapter maps it to a record, which (shared canonical shape) flows into any view record declaring those names (`const v: SView = e; { ...v, a: 2 }.message`), and the branch ADMITTED that spread (`a:realm.6.d11.1`), the Lean model returning `"m"` where JavaScript returns `undefined`; spec 007 §10 claimed the adapter's data-class fields are own (they are, but not enumerable). Fix: `exact.ts` `ERROR_OWN_NON_ENUMERABLE` — §6 condition 3 refuses a spread that would copy `message`, `cause` or `stack` (unless set after it); spec 007 §6/§10 amended with the Node witness; fixture `a6ErrorView` (refused E305, fails before the fix) / `a6ErrorViewOverridden` (admitted); Node witness test over both Error-derived classes. Zero corpus impact.
- Spec 005 §8.1 (rev 1.9, CCR-EL-162): `a:realm.6` is a sixth `realm` assumption, the reliances `a:realm.6.<name>.<n>` kind `realm`, the exact boundary kind `cast` — format-neutral, spelling stays `tsir/0.1`. `cast` reuse judged NOT a silent reinterpretation: the only kind-aware consumer is `check-assumptions` (source `as` line ↔ `cast` at that line, one-directional; the boundary sits on its `//@` comment line); the translator, SMT and CLI ignore the list; semantically both are unchecked assertions about a value's runtime type. T-P3-13 stays for the dedicated kind.
- Probes (reviewer scratch `r311-probe{1..5}.log`): admitted a01 plain, a02 alias, a05 intersection, a07 `Partial`, a08 `Pick`, a09 `Omit`, a10 optional fields, a11 `Readonly`, a15 nested spread in a later value, a17 computed literal key after, a20 covered, a21 `when` first, a23 exact second spread, a24 optional override; refused a03 index signature (E104), a04 union (E305), a06 generic (E122), a12 array / a13 string (E104), a14 `Rec|undefined` (E305), a16 getter literal (E214), a18/a25/a26 not first (E305), a19 uncovered (E305), a22 two spreads (E305). Reflection over results: keys/getOwnPropertyNames/getOwnPropertyDescriptors/JSON.stringify (local, nested box, array, function return, container, re-spread)/Object.assign source/second spread → E305; values E103, entries/fromEntries E115, for-in E233, `in` E201, structuredClone E213, `===` E303. Widening: let, return, lambda expr/block, required field, call arg, cond, array, option, optional field, nested record, spread result, `??` → E305; every translator `coerceTo` site (cond arms, object required field, lambda expr body, same-module call args, let, return incl. lambda block bodies; genBlock is not emitted) is covered. Not covered but LOUD (ill-typed Lean, not silent): whole-local `assign` and `spreadMerge` props (noted on T-P3-14), and non-record values (array/string/Map/function) viewed as a record then spread (e01–e04) → follow-up **T-P3-15**.
- Census (own scripts `r311-census.mjs`, `r311-fixcensus.mjs`; main src on main vs branch src on branch): `fixtures/apps` 289 outcomes, 0 changed; findings main 2 (simplify, withStoredReceipt) → branch []; reliances exactly `a:realm.6.withStoredReceipt.1` apps/payment-service.ts:77:6 and `a:realm.6.simplify.1` apps/simplify-policy.ts:109:12. Front fixtures: 29 existing declarations extracted → E305 (6 expr non-first spreads, `tempObjectAssign`, 22 ownership-exact reflective probes), plus the new fixture declarations; all intended.
- Proof: own `pp.all` + value-hash + `collectAxioms` dump (`R311Dump.lean`) of all 95 constants of `TsLeanProofs.SimplifyPolicy`, main's file vs the branch's, byte-identical (sha1 d176d56b…); post-docstring text identical; 31 theorems = 25 listed + 6. T-P2-11f report and T-P2-10 note present.
- `enforceExactness` gone (only a test that asserts no source uses it); `reportOwnershipOnly` test-only and pinned in `receiver-mutation.test.ts`; `//@ exact` malformed E260, non-parameter E262 located, `exact`+`ensures` block tested; reliances deterministic (test).
- Gates (after the fix): `pnpm check` exit 0 (3988 + 7 tests; load 8.7→7.8); `pnpm tsc -p packages/tsconfig.json` 0; `gen-tsir-goldens --check` ×2 48 identical, `gen-corpus-lean --check` ×2 129 identical; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests tsl-oracle` 233 jobs ok; `check-lean-axioms` TsLean 1397 / TsLeanCorpus 2398 / TsLeanCorpus.Oracle 495 / TsLeanProofs 900 clean; per-module `lake build TsLeanCorpus.Apps.<M>` 47/47; check-registries/links/ccr (160)/dod-table ok; check-assumptions 309, 0 undeclared; check-plan 237 valid (overlap warnings with in-flight T-P0-52/T-P0-58 only).

