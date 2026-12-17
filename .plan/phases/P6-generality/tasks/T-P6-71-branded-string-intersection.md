---
id: T-P6-71
title: "Admit a nominal brand on a string (`string & Brand.Brand<T>`, `Schema.brand`) as its base string, and port the four blocked SchemaAliasWidening/SchemaStructWidening facts"
phase: P6
lane: front
status: done
owner: wf104-impl-T-P6-71
claimed_at: 2026-12-17T12:36:27Z
size: M
priority: normal
depends_on: [T-P5-04d]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/brand.ts"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "packages/front/test/branded-string-intersection*.test.ts"
  - "packages/front/test/fixtures/branded-string-intersection*/**"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/drt/pr.json"
  - "proof/TsLeanProofs/SchemaAliasWidening.lean"
  - "proof/TsLeanProofs/SchemaStructWidening.lean"
kpis: [TSL-C3, TSL-E3]
adrs: [ADR-EL-016]
evidence: []
ccr: null
---

# T-P6-71 — Admit a nominal brand on a string as its base string; port the four blocked schema-widening facts

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P5-04d](../../P5-adapters/tasks/T-P5-04d-effect-proof-port-d.md)
> **Filed by:** T-P5-04d (wf102-impl-T-P5-04d), PROTOCOL §6 step 5: four legacy facts are BLOCKED on a refusal no task owned.

## Goal

`t:apps/schema-alias-widening.ts#RoleName`, `#SubjectId`, `v:…#describeRole`, `t:apps/schema-struct-widening.ts#Signature` and `v:…#describeSignature` extract (today TSL-E108, "intersection with a non-object member", `packages/front/src/types.ts`), with a branded string mapped to its base `str`, and the four legacy facts T-P5-04d recorded as BLOCKED (`describeRole_format`, `RoleName = String`, `SubjectId = String`, `describeSignature_format`) are stated and proved over the emitted definitions, or each is recorded obsolete with a concrete reason.

## Why

T-P5-04d (`.plan/reports/P5-proof-port/T-P5-04d.md`) restated 12 of the 14 legacy schema-widening theorems and recorded one legacy `example` obsolete; two theorems and two `example`s sit on declarations the front end refuses TSL-E108. A brand (`string & Brand.Brand<"Tag">`, or the type `Schema.brand` gives) is TypeScript-only nominal typing: `Brand.nominal` does no runtime check, and the value at run time is the string itself. T-P5-12's *Out of scope* names "branded refinements" as type-mapper work; no task owned it.

## Read first

- `packages/front/src/types.ts` (the TSL-E108 site, `typeDiagnostic(ctx, "TSL-E108", …, "intersection with a non-object member")`)
- `fixtures/apps/schema-alias-widening.ts`, `fixtures/apps/schema-struct-widening.ts`; `fixtures/golden/tsir/manifest.json` `refused`
- `.plan/reports/P5-proof-port/T-P5-04d.md`; the legacy `proof/Proof/SchemaAliasWidening.lean`, `proof/Proof/SchemaStructWidening.lean`
- `.plan/reports/P2-proof-port/T-P0-29-frontier.md` (rows for these declarations)

## Deliverables

- the type-mapper change and its tests (`packages/front/test/branded-string-intersection*.test.ts`)
- regenerated TSIR goldens, Lean corpus and verify digest (R1–R3)
- the four facts in `proof/TsLeanProofs/SchemaAliasWidening.lean` / `SchemaStructWidening.lean`, and a handoff table mapping each to its new theorem

## Instructions

1. Recognise only the brand shape: an intersection of exactly one primitive `string` member with object members whose every property is keyed by a `unique symbol` brand key (Effect `Brand.Brand<K>`, the `Schema.brand` output). Map it to `{k:"str"}`. Any other intersection with a non-object member keeps TSL-E108.
2. `describeSignature` also renders `${s.signedAt}` (a `number` in a template literal); if that is refused once the brand is admitted, record the code and stop at that frontier (file, do not widen scope).
3. Regenerate in order: TSIR goldens → Lean corpus → digest; compare the digest's claims part against `main` (R3).
4. State the four facts over the emitted definitions (`JsResult ε`, `JsString`), the way T-P5-04d states the others.

## Acceptance criteria

- [x] the five declarations above leave `refused` in `fixtures/golden/tsir/manifest.json`, or each remaining refusal is a different, recorded code — `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0 (check-step 72)
- [x] a non-brand `string & { x: number }` intersection still refuses TSL-E108 (test)
- [x] `lake build TsLeanProofs` exits 0 and `node scripts/check-lean-axioms.mjs TsLeanProofs` is clean
- [x] every one of the four facts appears in the handoff with its new theorem or an obsolete reason
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A brand must not become a distinct Lean type: equality and string operations must stay those of `JsString`.
- Do not admit a refinement's runtime check (`Schema.isPattern`) as a fact about the value: it is a decode-boundary constraint (T-P5-07 owns schema domains).

## Out of scope

- Number-to-string formatting semantics beyond recording a refusal (step 2).
- Schema decode domains (T-P5-07, T-P5-12).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-17T14:40Z · wf104-impl-T-P6-71 · in-progress → review
- Did: claimed (6bfffb0b5, touches narrowed: `packages/front/src/types.ts` → `types/map-type.ts` + new `types/brand.ts`, after the T-P0-80 split; `types.ts` itself not edited). `mapIntersection` (`types/map-type.ts`) asks `brandedStringBase` (`types/brand.ts`) before its "non-object member" TSL-E108: an intersection of exactly one primitive `string` member with brand members maps to `{k:"str"}`. A brand member is (a) Effect's `Brand` interface by declaration origin (`node_modules/effect/dist/Brand.d.ts`, name `Brand`; covers `Brand.Brand<K>` and the `Schema.brand` output), or (b) an object type with >= 1 property, every one keyed by a `unique symbol` computed name, and no call, construct or index signature. Everything else keeps TSL-E108. New test `packages/front/test/branded-string-intersection.test.ts` + fixture `packages/front/test/fixtures/branded-string-intersection/` (4 tests: brands at parameter and record-field positions are `str`, `===` stays boolean over `str`; 13 refused shapes stay TSL-E108).
- Deviation (plan vs reality, recorded per §10, no architecture change): Instruction 1 says the Effect brand key is a `unique symbol`. In effect 4.0.0-rc.117 it is not: `Brand<K>` is keyed by `declare const TypeId = "~effect/Brand"`, a string literal. So an Effect brand is recognised by declaration origin, not by its key. The `unique symbol` key rule applies only to the plain TypeScript brand idiom. A local interface named and spelled like Effect's (`refused.ts#localBrand`) and another declaration of the Brand module (`Brand.Constructor`, `#brandConstructor`) stay TSL-E108.
- Touches amendments (§6.3, each a §5-locked plan commit on main before the edit; no active holder): +`packages/front/test/fixtures/branded-string-intersection*/**` (736dfedaa); +`.reports/tsl/census/qadi.json` (2e712f457, check-step 71-census-freshness); +`packages/front/test/adapter-effect.test.ts`, +`packages/front/test/lower-panic.test.ts` (4fc456da0); +`.reports/tsl/drt/pr.json` (dc10fb135, drt-gate pin). estimate miss: 4 amendments outside src (1 new src file).
- Facts (acceptance 4):

  | legacy fact | new statement |
  |---|---|
  | `describeRole_format` | `TsLeanProofs.SchemaAliasWidening.describeRole_format` (PROVEN, `rfl`; D1 `pure`, D2 `JsString.append`/`ofUtf16`) |
  | `example : RoleName = String` | restated (D3): `example : (@describeRole ε : JsString → JsString → JsResult ε JsString) = describeRole`. The `RoleName`-typed parameter is `JsString`. The type-only alias has no Lean declaration (erased to `str`), so the legacy `RoleName = String` cannot be stated by name |
  | `example : SubjectId = String` | same `example` (second parameter, typed `SubjectId`), D3 |
  | `describeSignature_format` | `TsLeanProofs.SchemaStructWidening.describeSignature_format` for a safe-integer `signedAt := .int i` (rendered `toString i`), plus `describeSignature_eq` (every `signedAt` that renders) and `describeSignature_frac_faults` (D4: the legacy `Nat` field is now `JsNum`; `frac` fails `nonIntegral`) |

  Instruction 2: `${s.signedAt}` is NOT refused once the brand is admitted. It lowers to `JsNum.toJsString` (no frontier to file).
- Acceptance:
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0. In `fixtures/golden/tsir/manifest.json`, `t:…schema-alias-widening.ts#RoleName`, `#SubjectId` and `t:…schema-struct-widening.ts#Signature` moved from `refused` to typeOnly, and `v:…#describeRole` and `v:…#describeSignature` are extracted (functions in the goldens). The remaining refusals of those files are the unchanged `segmentBrand` TSL-E401 and `v:RoleName` TSL-E107.
  - non-brand `string & { x: number }` → TSL-E108: `branded-string-intersection.test.ts` "a non-brand intersection … stays TSL-E108" (`refused.ts#withField` and 12 more) → pass
  - `lake build TsLeanProofs` → exit 0 (118 jobs); `node scripts/check-lean-axioms.mjs TsLeanProofs` → clean
  - four facts → table above
  - `pnpm check` exits 0 → deferred to §9 step 5 (not run by the implementer; no §7 exception (a)/(b) applies: no scripts/**, package.json, lockfile, lakefile, schema.ts or vitest.config change)
- Regenerated (R1-R3, in order TSIR → Lean → digest, rerun after the rebase onto 470e6ff15): `lean/TsLeanCorpus/Apps/SchemaAliasWidening{.lean,/Oracle.lean}`, `SchemaStructWidening{.lean,/Oracle.lean}`, `Shapes.lean` (+`Shape_meaning_signedAt_signerId_signerRole_7ef31e17`), `Oracle.lean`. Digest claims part vs main (`jq '{verdict, steps, summary, register, theorems}'`): verdict, steps and register unchanged. summary: extracted/translated/built 392→395 (describeRole, describeSignature, Signature); extractionRefused 19→14 (the five); declarations 411→409 (the two type-only brand aliases RoleName/SubjectId leave the refused count and, being erased to `str`, are no declaration); proven/theorems 931→935; declarationsWithProvenTheorems 248→251. theorems +4 PROVEN (`describeRole_format`, `describeSignature_eq`, `describeSignature_format`, `describeSignature_frac_faults`); none left PROVEN. TSL-C3 (verify log): 269/335 = 80.30 %.
  - qadi census (`node --experimental-strip-types scripts/tsl-census.mjs`, pinned e0365e0d): extracted 91→92, typeOnly 330→350, refused 565→544. Codes: TSL-E108 137→9, TSL-E118 30→106, TSL-E101 26→45, TSL-E401 109→111, TSL-E402 17→19, TSL-E217 15→17, TSL-E230 7→10, TSL-E305 10→11, TSL-E214 19→18. Declarations that a brand held at TSL-E108 now meet their next refusal, mostly the mapper depth bound TSL-E118. Open, for the orchestrator to file if wanted: the TSL-E118 cluster (+76) is now the largest qadi type frontier behind brands.
  - DRT pin (`pnpm ts-lean drt --profile pr`) → PASS, 0 divergences, 23604 cases. +describeRole 200/200 ok; +describeSignature 124 ok, 76 out of model (39 nonIntegral, 37 unsafeNumber `signedAt`). The `.reports/tsl/drt/divergences.json` profile-field byproduct was restored, not committed.
- Pre-review gate:
  - `npx vitest run packages/front` → exit 0, 169 files, 8855 tests passed
  - `npx vitest run packages/cli` → exit 0, 37 files, 892 tests passed. The first run failed only `drt-gate.test.ts` "the committed pin is fresh", fixed by the re-pin; `drt-gate.test.ts` alone → 44/44.
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 78-lean-determinism, 79-source-maps, 80-drt-pr, 80-lake-oracle, 88-census-generality-fresh, 89-generality-proofs → each exit 0 (load 9.8 to 13.9)
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0; `node scripts/check-plan.mjs --touches-diff T-P6-71` → 25 paths, all inside touches on main; no tracker in `git diff main...HEAD`.
- Implementer mutations (hand-applied to `types/brand.ts`/`types/map-type.ts`, each reverted; killing test in `branded-string-intersection.test.ts` unless named):
  - M1 drop the `brandedStringBase` call in `mapIntersection` → "every brand alias … extracts" (+2 more)
  - M2 Effect origin check → `return true` → "non-brand … stays TSL-E108" (`localBrand`)
  - M3 drop the `Brand` name check → same test (`brandConstructor`)
  - M4 drop the Effect-brand branch → "an Effect `Brand.Brand` … are each `str`" (+2)
  - M5 drop the call-signature guard → TSL-E108 test (`callableBrand`)
  - M6 drop the construct-signature guard → TSL-E108 test (`constructibleBrand`)
  - M7 drop the index-signature guard → TSL-E108 test (`indexedBrand`)
  - M8 drop `properties.length > 0` → TSL-E108 test (`emptyObject`)
  - M9 `every` → `some` over the properties → TSL-E108 test (`symbolAndField`)
  - M10 drop `esSymbolLike` (key may be any non-`symbol`) → TSL-E108 test (`withComputedStringKey`)
  - M12 drop the empty-declarations guard → TSL-E108 test (`mappedField`)
  - M14 result `str` → `num` → "… are each `str`" (+1)
  - M17 unwrap `certain` around the key `typeAt` → `lower-panic.test.ts` "every contained read of the swept files is certain"
  - Survivors, each equivalent on every reachable input:
    - M11 (drop the `object` fact check of a brand member): `mapIntersection` calls `brandedStringBase` only when some member is not an object. With one `string` member, any other non-object member reduces the intersection to `never` (`string & number`, `string & undefined`), so it never reaches here. A non-object non-string member then has no call/construct/index signature and no unique-symbol-keyed property, and fails the remaining checks.
    - M13 (drop `strings.length !== 1`): with no string member, the non-object member is among the brand candidates and fails `isBrandMember`. Two `string` members are merged by the checker.
    - M15 (drop the `ComputedPropertyName` kind check): only a computed property name carries `expression`, and the next guard returns false without it.
    - M16 (drop `keyType === undefined`): `typeAt` of an expression of a type-valid program answers; a panic throws in `certain` (swept by `lower-panic` "branded-string-intersection: typeAt") instead of returning `undefined`.
  - `lower-panic.test.ts`: `SWEEP.types` += typeSymbol, callSignatures, constructSignatures, indexInfos, properties, resolveAll (the brand reads of the `types` fixture's E108 intersections). New target `branded-string-intersection` sweeps `typeAt` → its sweep test passes.
- Hubs: none held (`packages/front/src/types.ts` is not edited).
- Open: TSL-E118 qadi cluster (above). Train: the regenerated artifacts (goldens, corpus, digest, census, DRT pin) need R4 after rebase.

### 2026-12-17T15:35Z · wf104-rev-T-P6-71 · review → review (approved (train))
- Diff vs Deliverables/Out of scope/Pitfalls: type-mapper change confined to `types/brand.ts` (new) + a 3-line call in `types/map-type.ts` `mapIntersection` before the TSL-E108 refusal; tests, fixtures, goldens, corpus, digest, census, DRT pin and the two proof modules. A brand is no distinct Lean type (TSIR `str`, Lean `JsString`); no `Schema.isPattern` fact is stated. No hub held (`types.ts` untouched). Tracker diff vs main: empty. `node scripts/check-plan.mjs --touches-diff T-P6-71` → 25 paths, all inside touches on main (the four §6.3 amendments 736dfedaa, 2e712f457, 4fc456da0, dc10fb135 are on main before the edits).
- Deviations judged: (1) Effect brand by declaration origin, not unique-symbol key: reproduced; `Brand<K>` in effect's `dist/Brand.d.ts` is keyed by the string-literal `TypeId`, so the plan's premise is wrong for the installed version; origin recognition is the narrower correct rule, pinned by `localBrand` and `brandConstructor` (refused). Accepted. (2) touches amendments: each a prior plan commit, accepted (estimate miss logged). (3) restored `divergences.json`/`verify/report.json` byproducts: correct (not in touches). (4) TSL-E118 qadi frontier: open, not filed by the implementer; left to the orchestrator. (5) fresh claim: accepted.
- Acceptance re-run (clean checkout of the branch):
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 53 byte-identical; manifest `refused` for the two files is only `segmentBrand` TSL-E401 ×2 and `v:RoleName` TSL-E107 (the five E108 entries gone)
  - `npx vitest run packages/front/test/branded-string-intersection.test.ts` → 4/4 (non-brand `string & { x: number }` stays TSL-E108)
  - `lake build TsLeanProofs` → exit 0 (118 jobs); `node scripts/check-lean-axioms.mjs TsLeanProofs` → clean
  - four facts: table above checked against the proof modules (`describeRole_format`, D3 `example` over `describeRole`'s `JsString` parameters, `describeSignature_format`/`_eq`/`_frac_faults`)
  - `pnpm check` exits 0 → the merge train (§9.1)
- Interface probes (throwaway fixture, removed): on `string & Brand.Brand<"Id">` and a unique-symbol brand, `toUpperCase` lowers to `x:es/String#prototype.toUpperCase` on `str`, `+` (with str and with num) to `strConcat`, `<` to `rel lt` over `str`, `s[0]` to `index` on `str`, `.length` to field `length: num`, template to `strConcat`, `typeof` to a typeTest on `str`, `s as Id` to `assumeCast` str→str, `Id & Own` → `str`. `Id | undefined` refuses TSL-E103 and a generic `T & Brand` TSL-E122 (conservative, not this task's scope).
- Reviewer mutations (independent; `branded-string-intersection.test.ts`): R1 `brands.every`→`some` killed; R2 origin regex loosened to any `Brand.d.ts`/local file killed; R4 base = any non-object member killed; R5 key check → `true` killed; R8 result `str`→`unknown` killed; R9 name check admits `Constructor` killed. Survivors: R3 `paths.every`→`some` (differs only for a user module augmentation of `effect/Brand`; the shipped `every` is the conservative side; nit, no test), R6 `declarations.every`→`some` (equivalent: a merged property keeps one key kind), R7 Effect-origin check before the `object` fact (equivalent: `Brand` is an interface, always `object`), T1 test mutation dropping the E108 message-count assert (redundant with the per-name code asserts).
- Rebased onto main 185397f74 (T-P6-70's front change plus plan-only commits). R4: `gen-tsir-goldens.mjs` → `gen-corpus-lean.mjs` → `pnpm ts-lean verify --gate … --digest …` → no change (no regeneration commit). Digest claims part vs main: verdict, steps, register identical; summary extracted/translated/built 392→395, extractionRefused 19→14, declarations 411→409, proven/theorems 931→935, declarationsWithProvenTheorems 248→251; theorems +4 PROVEN (`describeRole_format`, `describeSignature_eq`, `describeSignature_format`, `describeSignature_frac_faults`), none removed; all explained by the implementer's handoff. TSL-C3 269/335 = 80.30 %. `.reports/tsl/verify/report.json` byproduct restored.
- Pre-merge gate on the rebased tree (load 7.4-11): `npx vitest run packages/front` → 169 files, 8859 passed; `npx vitest run packages/cli` → 37 files, 892 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time, each exit 0: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 78-lean-determinism, 79-source-maps, 80-drt-pr, 80-lake-oracle, 88-census-generality-fresh, 89-generality-proofs. Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0 (stale-tracker warning only, by design on a branch).
- baseline-only: n/a (no full gate run by the reviewer; the train runs it)
- Verdict: approved (train)
train: ready

### 2026-12-17T14:10Z · wf104-train-1 · review → in-progress (changes requested)
- Merge train wf104-train-1 (§9.1), carrying T-P6-71 alone. Stack: the branch head 66d7912b9 on main 185397f74 (no rebase needed). R4 on the stack top (`gen-tsir-goldens.mjs` → `gen-corpus-lean.mjs` → `pnpm ts-lean verify --gate … --digest …`): no change.
- full gate: train wf104-train-1, `pnpm check` exit 1 (load 22.0 at start, 24.4 at end). Only failing step: `67-mutation-policy`:
  `mutation policy: scope: packages/front/src/types/brand.ts is in no list of .plan/mutation-scope.json: add it to front-core (a new front source file is core by default, D-16)`
  Reproduced by a targeted rerun of check-step 67 alone on the stack. Not a baseline failure: `brand.ts` does not exist on main.
- Changes requested:
  - [ ] add `packages/front/src/types/brand.ts` to `front-core` in `.plan/mutation-scope.json` (D-16). That path is outside touches: amend touches first, per §6.3.
  - [ ] run check-step 67 again (exit 0), then return to review. The next train runs the full gate again: the run above stopped at the failing step, so the later steps were not run.

### 2026-12-17T14:05Z · wf104-impl-T-P6-71 · in-progress → review
- Fix for the wf104-train-1 bounce (check-step 67, D-16 2(a): a new front src file is front-core by default; `brand.ts` is new code, not part of the T-P0-80 `types.ts` split, so the D-16 front-rest amendment does not apply).
- §6.3 amendments on main, each under the §5 lock before the edit, no active holder: 9b19b8cae `touches +.plan/mutation-scope.json`; bdacf00ac `touches +tests/mutation-scope.test.ts` (its `FRONT_CORE` pin lists the front-core members one by one, so it must name the new member). Estimate miss: 2 non-src paths after review.
- Change: `packages/front/src/types/brand.ts` inserted in sorted order in `.plan/mutation-scope.json#front-core` (after `trust.ts`) and in `FRONT_CORE` of `tests/mutation-scope.test.ts` (comment notes the D-16 2(a) default). Rebased onto main bdacf00ac (plan-only commits since 185397f74; no regenerated-artifact input changed).
- Checks (load 22-23):
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 67-mutation-policy` → ok (exit 0), before and after the rebase
  - `npx vitest run tests/mutation-scope.test.ts tests/mutation-gate.test.ts tests/mutation-ledger.test.ts tests/mutation-runner.test.ts` → 4 files, 268 passed
  - `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0; `node scripts/check-plan.mjs --touches-diff T-P6-71` → 27 paths, all inside touches on main
- Mutation: drop `types/brand.ts` from `#front-core` → `tests/mutation-scope.test.ts` "pins front-core and front-rest to exactly the D-16 members" (and 2 more) fail; check-step 67 fails with the train's message.
- `pnpm check` exits 0: deferred to §9 step 5 / the next train (the bounced run stopped at step 67, later steps not yet run on this stack).
- Changes requested: [x] brand.ts in front-core; [x] check-step 67 exit 0.

### 2026-12-17T15:40Z · wf104-rev-T-P6-71 · review → review (approved (train))
- Re-review after the wf104-train-1 bounce (§9 step 5: steps 1-4 for the new diff, finding-specific tests and mutations, pre-merge gate on the final tree).
- Diff (a940de034 + handoff): `packages/front/src/types/brand.ts` added in sorted order to `.plan/mutation-scope.json#front-core` and to the `FRONT_CORE` pin of `tests/mutation-scope.test.ts`. Classification checked against D-16 2(a) ("every new front src file, by default") and the D-16 `types.ts`-split amendment: `brand.ts` is new code (61 new lines, nothing moved out of `types.ts`/`map-type.ts`, which only gains the 3-line call), so front-core is right and front-rest would be wrong. Both paths were added to touches on main before the edit (9b19b8cae, bdacf00ac); `node scripts/check-plan.mjs --touches-diff T-P6-71` → 27 paths, all inside touches on main. Tracker diff vs main: empty. Deviation (2 touches after review, estimate miss): accepted, the test pin names each member, so the JSON edit alone fails it (reproduced, M3 below).
- Finding-specific checks: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 67-mutation-policy` → exit 0 (front-core 23, front-rest 30); `npx vitest run tests/mutation-scope.test.ts tests/mutation-gate.test.ts tests/mutation-ledger.test.ts tests/mutation-runner.test.ts` (every consumer of the scope file) → 4 files, 268 passed.
- Reviewer mutations (each reverted): M1 drop brand.ts from `#front-core` (working tree) → `mutation-scope.test.ts` 3 tests fail; same drop committed as a throwaway commit (step 67 reads the scope at HEAD via git) → step 67 fails with the train's message `packages/front/src/types/brand.ts is in no list …` (commit undone with `git reset --soft`, branch head verified); M2 move brand.ts to `#front-rest` → "pins front-core and front-rest to exactly the D-16 members" fails; M3 drop it from the `FRONT_CORE` pin only → same test fails. No survivors.
- Pre-merge gate on the tree rebased onto main bdacf00ac (load 12.8-23.1): `npx vitest run packages/front` → 170 files, 8859 passed; `npx vitest run packages/cli` → 37 files, 892 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time, each exit 0: 67-mutation-policy, 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 78-lean-determinism, 79-source-maps, 80-drt-pr, 80-lake-oracle, 88-census-generality-fresh, 89-generality-proofs. Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0.
- Main moved to 670a3117b (plan-only: files T-P5-18, edits T-P5-EXIT and `.plan/TRACKER.md`); rebased cleanly. Re-ran what it can affect: `node scripts/check-plan.mjs` → 0, `--touches-diff T-P6-71` → 27 paths inside touches, tracker diff empty, step 67 → exit 0. R4: no regenerated-artifact input changed since the previous R4 (185397f74 → 670a3117b is plan-only; steps 72, 74, 77 green on the identical non-plan tree), so no regeneration commit.
- Nit (no action): handoff timestamps are not monotonic (the train entry 14:10Z and the implementer fix entry 14:05Z follow a 15:35Z entry).
- baseline-only: n/a (no full gate run by the reviewer; the train runs it, including every step after 67 that the bounced run never reached)
- Verdict: approved (train)
train: ready

### 2026-12-17T15:10Z · wf104-train-2 · review → in-progress (changes requested)
- Merge train wf104-train-2 (§9.1), carrying T-P6-71 alone. Board: branch head 864969237 on main 670a3117b (no rebase needed). R4 on the stack top (`gen-tsir-goldens.mjs` → `gen-corpus-lean.mjs` → `pnpm ts-lean verify --gate … --digest …`): no change (the `.reports/tsl/verify/report.json` byproduct restored).
- full gate: train wf104-train-2, `pnpm check` exit 1 (load 17.6 at start, 3.0 at end). Every check-step ok (including 67 and every step after it); the only failing step is `vitest`: 4 failed | 17140 passed, of which 3 are the KNOWN-FAILURE evaluate-decision.differential baseline and 1 is unexpected:
  `packages/translate/test/sourcemap.test.ts > corpus source maps (52 modules) > totals: 185 functions … 19 front refusals …, no translator refusals`
  `expected { functions: 187, constants: 7, … } to deeply equal { functions: 185, … }`: received functions 187 (expected 185), refusedFront 14 (19), types 201 (200), typesWithSpan 201 (200); constants 7, refusedTranslator 0, typesWithoutSpan 0 unchanged.
- Bisect (targeted reruns, load 2.9): `npx vitest run packages/translate/test/sourcemap.test.ts` fails on the stack top 864969237 (1 failed | 23 passed) and passes on main 670a3117b alone (24 passed). Caused by this task: refusedFront 19 → 14 matches the digest's extractionRefused 19 → 14 (the five brand-lifted declarations). The pre-merge gate ran the front and cli vitest suites but not packages/translate, whose sourcemap totals pin the corpus.
- Changes requested:
  - [ ] update the totals pin of `packages/translate/test/sourcemap.test.ts` (the `totals:` test and its title) to the new corpus counts (functions 187, types 201, typesWithSpan 201, refusedFront 14), with the T-P6-71 reasons in the title like the earlier entries. The path is outside touches: amend touches first, per §6.3.
  - [ ] run `npx vitest run packages/translate` (whole suite: the corpus change reaches translate) and return to review; the next train runs the full gate again.

### 2026-12-17T16:25Z · wf104-impl-T-P6-71 · in-progress → review
- Fix for the wf104-train-2 bounce (`packages/translate/test/sourcemap.test.ts` corpus totals pin).
- §6.3 amendment on main under the §5 lock before the edit, no active holder (checked against every claimed/in-progress/review/blocked task file): af576438e `plan(amend): T-P6-71 touches +packages/translate/test/sourcemap.test.ts`; `node scripts/check-plan.mjs --check-trackers` → 0. Estimate miss: 1 more non-src path after review (3 in total after review).
- Rebased onto main af576438e (14df59639 T-BLT-EXIT and the amendment: plan/report-only since 670a3117b, no regenerated-artifact input changed; no R4 regeneration needed).
- Change (0cacc231b): the `totals:` test now pins `{ functions: 187, constants: 7, types: 201, typesWithSpan: 201, typesWithoutSpan: 0, refusedFront: 14, refusedTranslator: 0 }`; its title gains the T-P6-71 reasons: +2 functions `describeRole`, `describeSignature`; +1 type, the record `Signature`; front refusals 14 (19 before T-P6-71: `RoleName`, `SubjectId` type-only, `Signature`, `describeRole`, `describeSignature` extract). Matches the digest's extractionRefused 19 → 14.
- Checks (load 2.3-8.2):
  - `npx vitest run packages/translate` (whole suite) → exit 0, 194 files, 3268 passed
  - mutation: restore `refusedFront: 19` → `sourcemap.test.ts` "totals: 187 functions …" fails (1 failed | 23 passed); reverted
  - `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0; `node scripts/check-plan.mjs --touches-diff T-P6-71` → 28 paths, all inside touches on main; no tracker in `git diff main...HEAD`
- `pnpm check` exits 0: deferred to §9 step 5 / the next train (the wf104-train-2 run had every check-step ok and only this vitest failure beyond the 3 KNOWN-FAILURE baseline).
- Changes requested: [x] totals pin updated (with T-P6-71 reasons in the title); [x] `npx vitest run packages/translate` green.

### 2026-12-17T16:40Z · wf104-rev-T-P6-71 · review → review (approved (train))
- Re-review after the wf104-train-2 bounce (§9 step 5: steps 1-4 for the new diff, finding-specific tests and mutations, pre-merge gate on the final tree).
- Diff (0cacc231b + handoff): `packages/translate/test/sourcemap.test.ts` `totals:` pin → `{ functions: 187, constants: 7, types: 201, typesWithSpan: 201, typesWithoutSpan: 0, refusedFront: 14, refusedTranslator: 0 }`, title extended with the T-P6-71 reasons. Checked the reasons against the branch's `fixtures/golden/tsir/manifest.json` diff: exactly five `refused` entries leave (`t:…schema-alias-widening.ts#RoleName`, `#SubjectId`, `v:…#describeRole`, `t:…schema-struct-widening.ts#Signature`, `v:…#describeSignature`); RoleName/SubjectId now appear as type-only, so +2 functions and +1 type (Signature) is right. Check-step 79 independently prints the same totals (`187 functions + 7 constants …; 201 types (201 spanned …); 14 front-end refusals and 0 translator refusals`). Touches amendment af576438e on main precedes the edit; `node scripts/check-plan.mjs --touches-diff T-P6-71` → 28 paths, all inside touches on main. Tracker diff vs main: empty. Deviation (3rd non-src amendment after review, estimate miss): accepted; the train's full gate is the only gate that runs packages/translate for a front-only src diff, and that is where it surfaced.
- Finding-specific checks: `npx vitest run packages/translate/test/sourcemap.test.ts` → 24 passed.
- Reviewer mutations (each reverted): M1 pin `refusedFront: 15` → "totals:" fails (1 failed | 23 passed); M2 pin `functions: 186` → fails; M3 pin `types: 200, typesWithSpan: 200` → fails. Probe M4 (implementation): `if (false && branded !== undefined)` in `mapIntersection` → sourcemap.test.ts still passes, as expected (it reads the committed TSIR goldens, not the front); that mutation is killed by step 72 / the front suite, already recorded in the earlier reviews. No survivors among the test-pin mutations.
- Pre-merge gate on the tree based on main af576438e (load 6.6-13.7): `npx vitest run packages/translate` → 194 files, 3268 passed; `npx vitest run packages/front` → 170 files, 8859 passed; `npx vitest run packages/cli` → 37 files, 892 passed; `npx vitest run tests/mutation-scope.test.ts` → 4 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time, each exit 0: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 67-mutation-policy, 77-regeneration, 79-source-maps, 80-drt-pr, 88-census-generality-fresh, 89-generality-proofs. Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0.
- Main moved to 25df7dc99 (plan-only: T-P6-72 blocked on T-P6-71, its task file and `.plan/TRACKER.md`); rebased cleanly. Re-ran what it can affect: `node scripts/check-plan.mjs` → 0, `--touches-diff T-P6-71` → 28 paths inside touches, tracker diff empty. R4: no regenerated-artifact input changed (af576438e → 25df7dc99 is plan-only; steps 72, 74, 77 green on the identical non-plan tree), so no regeneration commit.
- baseline-only: n/a (no full gate run by the reviewer; the train runs it)
- Verdict: approved (train)
train: ready

### 2026-12-17T17:50Z · wf104-train-3 · review → done
- Merge train wf104-train-3 (§9.1), carrying T-P6-71 alone. Board: branch head 34aa098e4 on main 25df7dc99 (no rebase needed). R4 on the stack top (`gen-tsir-goldens.mjs` → `gen-corpus-lean.mjs` → `pnpm ts-lean verify --gate … --digest …`): no change (the `.reports/tsl/verify/report.json` byproduct restored), so no regeneration commit.
- full gate: train wf104-train-3, `pnpm check` exit 0 on stack top 34aa098e4 (load 8.82 at start): `run-check: all steps passed`; vitest 3 failed | 17141 passed (17144), the 3 being the KNOWN-FAILURE evaluate-decision.differential baseline (run-check reports vitest ok). baseline-only.
- Main moved during the gate to eb43b90f8 (plan-only: `.plan/phases/P5-adapters/tasks/T-P5-14-effect-oracle-answer.md` touches amendment, no package or regenerated-artifact input). §9 step 3 rule: rebased cleanly onto eb43b90f8 (tree identical to the gated stack apart from that task file); re-ran `node scripts/check-plan.mjs` → 0, `--touches-diff T-P6-71` → 28 paths all inside touches, tracker diff vs main empty.
- Acceptance `pnpm check` exits 0: ticked from this train's full gate.
