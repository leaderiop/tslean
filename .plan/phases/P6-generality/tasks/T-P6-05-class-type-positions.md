---
id: T-P6-05
title: "A class the lowering admits as a record maps to that record where its type is used (TSL-E107 refuses every non-adapter class type today)"
phase: P6
lane: front
status: done
owner: wf54-impl-T-P6-05
claimed_at: 2026-12-13T17:14:39Z
size: M
priority: normal
depends_on: [T-P6-02]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/class-type-positions.test.ts"
  - "packages/cli/test/drt-class-type-positions.test.ts"
  - "packages/front/test/fixtures/class-type-positions/**"
  - "packages/front/test/types.test.ts"
  - "packages/front/test/lower-module.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - ".reports/tsl/census/generality/**"
  - "packages/translate/test/refused-owner.test.ts"
  - "packages/front/test/fixtures/refused-owner/classes.ts"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-012]
evidence: []
ccr: null
---

# T-P6-05 — A class the lowering admits as a record maps to that record where its type is used (TSL-E107 refuses every non-adapter class type today)

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md)
> **Filed by:** T-P6-02, generality census construct gap **#3** — `TSL-E107` *class <name>*: 66 declarations in 2 libraries (luxon 25, zod 41) (`.reports/tsl/census/generality/report.md`, `census.json` `gaps[]`).

## Goal

The type mapper maps a class type to the record the class lowering produces (`lowerClass` in `packages/front/src/lower/module.ts`: readonly fields plus methods) whenever that lowering admits the class, and refuses it TSL-E107 only when the class itself is refused, with the class's own code named.

## Why

Pass 4 of the type collection (`packages/front/src/types.ts`, around `classes are outside v0 records`) refuses EVERY class that is not an Effect data or service class, before and independently of the class lowering, which admits standalone record classes. So a value of an admitted class type still cannot cross a declaration boundary, and every class appears twice in the census (TSL-E107 for the type, TSL-E121 for the shape: luxon 25 vs 24). It is the third construct gap (66 declarations).

Census rows (first example per library, `census.json` → `gaps[].examples`):

- `luxon@4262a38` `t:src/datetime.js#DateTime`: Class types are outside the verified subset: class default (classes are outside v0 records)
- `zod@ca42965` `t:src/ZodError.ts#ZodError`: Class types are outside the verified subset: class ZodError (classes are outside v0 records)

## Read first

- [the generality census report](../../../../.reports/tsl/census/generality/report.md) and `census.json` (T-P6-02), the group's rows
- `packages/front/src/types.ts` pass 4 and `packages/front/src/lower/module.ts` `lowerClass` (the record+methods shape)
- [ADR-EL-012](../../../../spec/decisions/012-tier1-ownership.md) (a class instance is a value, ownership of `this`)
- [ADR-EL-001](../../../../spec/decisions/001-grow-by-constructs-not-idioms.md): the fix is the construct, for every program; no library-shaped recognizer (the `check-front-hygiene` idiom-name ban applies)

## Deliverables

- the type mapper reads the class lowering's verdict (one predicate both use, no second shape check)
- tests: a record class used as a parameter, a field and a return type extracts; a refused class's type is refused naming the class's own code

## Instructions

1. Extract the shape predicate of `lowerClass` (no heritage, no type parameters, readonly fields without initialisers, methods with static keys) into one function both the lowering and pass 4 call.
2. In pass 4, map an admitted class to the record type the lowering emits (`t:<file>#<Class>`); refuse the rest TSL-E107 with the shape code in the message (`class X: TSL-E121 has heritage`).
3. DRT: a program that builds an instance, passes it and reads its fields agrees with Node in real Lean (`ts-lean drt` on a fixture, or the existing class fixtures extended).
4. Regenerate the TSIR goldens and the Lean corpus if a committed fixture's output changes (PROTOCOL §8 R1: add the artifact to touches and justify).

## Acceptance criteria

- [x] `pnpm vitest run packages/front/test/<the class-type test>` → exit 0, the three positions extract (`npx vitest run tests/vitest-projects.test.ts packages/front/test/class-type-positions.test.ts` → exit 0, 26 passed: `sumXY` parameter, `Segment.from/to` field, `start` return all reference `t:…/input.ts#Point`; DRT 0 divergences in real Lean)
- [x] the census's TSL-E107 group falls by at least the classes the lowering admits (measured, in the handoff): the scored corpus has 0 admitted classes (zod's 41 E107 classes are all refused by `lowerClass`: heritage 38, generic 1, member kinds 2); its class declarations stay 41, and the group's row count is 41 → 44 because 3 interfaces whose field is the refused class `ZodError` now re-refuse with the class's E107 (deviation 1)
- [x] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the group's declaration count before and after, per library, and every other group that moved
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied (full gate: train wf54-train-13)
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88): exit 0, and check-step 88 module → exit 0

## Pitfalls

- Class identity: `===` on instances is TSL-E303 and stays so; a record mapping must not make two instances equal by value where Node compares references (ADR-EL-012).
- `instanceof` on a mapped class stays refused unless its model is added here with a test.

## Out of scope

- Heritage (T-P6-06) and other member kinds (T-P6-09)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/class-type-positions.test.ts`, `packages/front/test/fixtures/class-type-positions/**`, `packages/front/test/types.test.ts`, `packages/front/test/lower-module.test.ts`

### 2026-12-14T14:20Z · wf54-impl-T-P6-05 · in-progress → review
- Did: `packages/front/src/types.ts`: `recordClassShape` (exported), the ONE shape predicate (decorator E242, heritage E121, type parameters E122, private member E121, methods with a static key, readonly fields without initialiser); pass 4 moved before the alias pass: an admitted user class is declared (pass 5) as the record of its own readonly fields under `t:<file>#<Class>` (methods are not fields), a class outside the shape is refused TSL-E107 `class X: <lowering code> <detail>` and the refusal is cached under its name so every use re-refuses with it; ambient (`declare`) and interface-merged classes keep the old declaration-level E107 alone; an alias whose target re-refuses with a cached class refusal is refused at the alias (`type X depends on the refused class C (t:…#C)`, as an alias of a refused record is); the name-keyed lookups (`mapType`, `mapAliasTargetNode`) skip an enum member symbol (zod `ZodFirstPartyTypeKind.ZodNumber` vs class `ZodNumber`). `packages/front/src/lower/module.ts`: `lowerClass` reads `recordClassShape` (E242 still before the adapter classes); `containFailure` refuses a class under its type id. Tests: `packages/front/test/class-type-positions.test.ts` (21 tests, DRT in real Lean) with fixtures `input.ts`, `enum-member.ts`, `shapes.ts`, `decorated.ts`; `lower-panic.test.ts` SWEEP lists the reached `primaryDeclaration` pair (touches amended §6.3 in commit 598695ce8, recorded in the front matter); `vitest.config.ts` gains only the `SPAWNING_TESTS` entry (§7/§8: not a touch).
- Acceptance: `npx vitest run tests/vitest-projects.test.ts packages/front/test/class-type-positions.test.ts` exit 0 (26 passed); `pnpm vitest run packages/front` exit 0 (138 files, 8270 tests); `node scripts/tsl-census.mjs --corpus generality` exit 0 then `--check` exit 0; check-step modules 88-census-generality-fresh, 72-tsir-goldens, 71-tsir-determinism (re-run on the final code), 73-assumptions, 71-census-freshness, 12-fixture-types, 14-determinism, 85-extract-callers: all exit 0; `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` 693 valid (6 warnings: stale trackers on the branch, active overlaps incl. T-P6-07 on `types.ts`/census); `pnpm check` deferred to §9 step 5.
- Census (generality, main `0c1c8221e` → branch), per library (only zod moved; std-semver, tempo unchanged; controls unchanged, luxon is project-refused TSL-E007): TSL-E107 `class <name>` zod 41 → 44 (the 41 class rows unchanged, +3 interfaces ZodInvalidUnionIssue / ZodInvalidArgumentsIssue / ZodInvalidReturnTypeIssue whose field is the refused class ZodError, formerly E103 through the structural instance type); new TSL-E107 `type <name> depends on the refused class <name>` zod 0 → 9 (ZodTypeAny, KeySchema, SomeZodObject, AnyZodObject, AnyZodTuple, ZodDiscriminatedUnionOption, ZodNonEmptyArray, ZodNullableType, ZodOptionalType); TSL-E100 `explicit any` zod 10 → 8; TSL-E100 `any reached through another declaration` zod 8 → 2 (std-semver 1 → 1); TSL-E103 `union of intersection members` zod 6 → 3; TSL-E108 `intersection has no mergeable properties` zod 2 → 1; TSL-E103 `union of primitive members` zod 1 → 0. Outcome codes: E100 42 → 37, E103 35 → 31, E107 0 → 9. Totals unchanged: extracted 40, typeOnly 49, refused 435; TSL-C3 59/524 = 11.26 % (H-15 gate not touched).
- Tree: `24951b586868b72900fdcf98b5a722087947369c` (before this entry); base `0c1c8221e`.
- Baseline-only: n/a (no full check by the implementer, §7).
- Probes (mutations; the killing test named): M11 mutable field admitted → killed (class-type-positions Counter, merged-declaration-outcome); M12 decorator admitted → killed (translate module-statements T-P2-56); M13 other member kind admitted → killed (WithGetter); M14/M15 data/service class not set aside → killed (adapter-effect); M16 `containFailure` refuses a class under its value id → killed ("a panic in the lowering of an admitted class …", `probeNativeReads` fault inside `lowerClass`); M17 E242 not refused before the adapter classes → killed ("a decorated tagged data class is refused TSL-E242 …"); M18 field type refusal dropped in `lowerClass` → killed (AnyField); M20 alias-of-refused-class derivation removed → killed (GetterAlias, HolderOfNumber; red before the fix). Survivor: M19 pass 5 own-field count check generalised from data classes to record classes (`ownFields` → `data.fields`) survives the front suite: equivalent for record classes, every own field comes from a `PropertyDeclaration` with a static key whose symbol name (`symbol.name`, unescaped) is that key, so the instance type always carries it; kept as a defensive guard (a missing field would otherwise be dropped silently).
- Regenerated artifacts: `.reports/tsl/census/generality/**` changed (above); TSIR goldens and Lean corpus unchanged (check-step 72 exit 0); digest not touched.
- Flakes: none.
- Evidence: commits on `tsl/T-P6-05-class-type-positions` up to this entry.
- Deviations: (1) acceptance 2 reads "the TSL-E107 group falls by at least the classes the lowering admits": the corpus has 0 admitted classes, the group's class rows stay 41, and the row count rises to 44 because a refused class now re-refuses at every use with its own code (the Goal), which moves 3 field-of-ZodError interfaces from E103 into the group; reviewer to accept. (2) found while measuring: an alias of a refused class (and, before this task, `type SubAlias = Sub` for a heritage class) came out `typeOnly`; fixed here with a test (in the Goal's "refused at every use"). (3) Admitted-class DRT builds instances with the DRT generator (a record value): `new` stays TSL-E205 and `Point.sum` reading `this` stays TSL-E211 (out of scope, T-P6-09).
- Open: none filed. Note for the reviewer: T-P6-07 (claimed) also touches `packages/front/src/types.ts` and the census; whichever lands second rebases and regenerates the census.
- Next: reviewer runs §9 (rebase on main, census regenerate + `--check`, single full `pnpm check`).

### 2026-12-14T14:27Z · wf54-rev-T-P6-05 · review → in-progress (changes requested)
- Reviewed: `a20b31711` (base `0c1c8221e`; main is now `f27cd7877`, no rebase done since the verdict is not approve). §9 step 1: diff inside touches (+ `SPAWNING_TESTS` entry only), tracker diff empty, no `spec/` change.
- Acceptance re-run: `npx vitest run tests/vitest-projects.test.ts packages/front/test/class-type-positions.test.ts` → exit 0, 26 passed; `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; census rows verified against `main`: E107 `class <name>` 41 → 44, new `type <name> depends on the refused class <name>` 9, TSL-C3 11.26 % unchanged.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` 693 valid (6 warnings, stale trackers on the branch).
- Reviewer mutations (types.ts; killing file): enum-member guard in `mapType` off → killed (class-type-positions); private-name check in `recordClassShape` off → killed (2 tests); non-finite-literal class refusal in pass 4 off → survives class-type-positions/types.test, killed by numeric-literal-range.test.ts; ambient/merged branch off → killed (2); alias enum-member guard in `mapAliasTargetNode` off → killed.
- Deviations: (1) accepted: no class in the scored corpus is admitted, so the bound is 0; the +3 rows are re-refusals of the refused `ZodError` class, which the Goal asks for. (2) and (3) accepted. M19 survivor accepted as equivalent (own fields come from static-key property declarations).
- Findings (each needs a test and a killing mutation):
  - [ ] **F1 (blocking; a regression from this task).** A method of an admitted record class read as a value is extracted as a `field` read of a field the record does not have, and the Lean build of the module fails. Probe `export class Tag { readonly n!: number; m(): number { return 1 } }` with `export function getRef(t: Tag): () => number { return t.m }`. Front end: `getRef` extracted, TSIR `{"k":"field","name":"m","obj":<l:t : t:p.ts#Tag>}`. Translator: `return t.m`. `buildProgramOracle` → `lake build tsl-oracle` fails: `error: …/P.lean:37:13: Invalid field 'm': The environment does not contain 'TsLeanProject.Shapes.Shape_n_60eb8162.m'`. That loses the oracle and build for every declaration of the module. The same happens for `const { m } = t; return m` (destr) and `return { f: t.m }` (inObj), both extracted. Before the task, `Tag` at the parameter was refused TSL-E107. Fix: refuse at the lowering a property read, destructuring or element read on a record-class receiver whose name is not a record field (a method), with a located code. Cover the 3 forms, and add an end-to-end check that a module holding them still builds.
  - [ ] **F2 (soundness-bearing: an R-Exact claim the record does not back).** A structural value with the class's method keys flows into the record class and stays exact. `export function build(): Tag { return { n: 3, m: () => 1 } }` lowers to a projection `{ n := x.n }`, which drops `m`. Yet `export function k2(): number { return Object.keys(build()).length }` is extracted. Node gives 2; the record has 1 key. The interface analogue with a dropped field (`buildI` returning `{ n: 3, z: 1 }` as `I`) is refused TSL-E305 ("whose runtime key set is not provably the static type"). DRT reports `k2` as outOfModel (`none:external`), so this is not yet a shown divergence, but the exactness verdict is false. Fix: a flow into a record class that drops a key of the class's TS type (its methods) is not exact, or refuse an object value for a class type that carries method properties. Test: the `k2` shape refused TSL-E305.
- Baseline-only: n/a (no full gate: changes requested).
- Next: implementer fixes F1 and F2, then status review; the next review repeats §9 steps 1–4 on the new diff and runs the pre-merge gate (train) after rebasing onto main (T-P6-07 also touches `types.ts` and the census).

### 2026-12-14T15:55Z · wf54-impl-T-P6-05 · in-progress → review (F1, F2 fixed)
- Did: F1 — `packages/front/src/types.ts`: pass 4 records each admitted record class in a journaled cache (`recordClasses`: record id → class name and the keys of its readonly fields), read through the exported `recordClassOf`; `packages/front/src/adapters/effect.ts`: `refuseDataClassMember`, the member check every class-instance read already passes through (a property access, a destructuring property and an element key; `lower/expr.ts`), also refuses a read of a member of an admitted record class that is not one of its record's fields (a method), through `?.` too, TSL-E214 located at the read: "`.m` of an instance of class Tag read as a value: the record of the class holds only its readonly fields, and a method is the function `Tag.m` over `self`, not a field" (the element form `t["m"]` was already refused TSL-E214 by `recordElementKey`, "a key the record does not declare"). F2 — `packages/front/src/ownership/exact.ts` `flowExact`, case `object`: a literal whose own record names a field the target record does not declare (`keysWithin` shallow, judged only when the target resolves to a record) is not exact there; TypeScript's excess-property check is against the class's type, which carries its methods, so a literal returned as `Tag` must carry `m`, which the record drops. `k2` and the conditional-of-literals form are refused TSL-E305; a literal of a method-free class stays exact.
- Scope amendment (§6.3): touches += `packages/front/src/adapters/effect.ts` (the one member-read refusal all three read sites call; `lower/expr.ts`, where they live, is in the touches of T-P6-07, claimed) and `packages/front/src/ownership/exact.ts` (the R-Exact judgement); no claimed/in-progress/review task lists either (checked against every active task file). Code choice: TSL-E214 (the code `recordElementKey` already gives the element form of the same read), no new code, no spec change, no CCR.
- Tests: `packages/front/test/class-type-positions.test.ts` + fixture `methods.ts` (added to the fixture tsconfig): field reads (`readN`, `readNOpt`, `destrN`) extract; `getRef` (property), `destrM` (destructuring), `inObj` (inside an object literal), `optM` (`?.`) refused TSL-E214 with the message; `elemM` refused TSL-E214; `k2`, `kChoose` refused TSL-E305, `kPlain` extracted; end-to-end: `buildProgramOracle` builds the module in real Lean and DRT runs `readN`/`readNOpt`/`destrN` with 0 divergences (red before the fix: `oracle unavailable: lake build tsl-oracle failed`).
- Commands: `npx vitest run tests/vitest-projects.test.ts packages/front/test/class-type-positions.test.ts` exit 0 (34 passed); `npx vitest run packages/front` exit 0 (138 files, 8278 tests); check-step modules one at a time (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>`): 72-tsir-goldens, 71-tsir-determinism, 73-assumptions, 71-census-freshness, 88-census-generality-fresh, 74-corpus-lean, 12-fixture-types: all exit 0 (goldens, Lean corpus and generality census unchanged by the fixes); `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` 693 valid (6 warnings: stale trackers on the branch, active overlap with T-P6-07 on `types.ts`/census); `pnpm check` deferred to §9 step 5.
- Mutations (→ killing test): M21 record-class member refusal off → killed (getRef, destrM, inObj, optM, "the module still builds in real Lean": `lake build tsl-oracle failed`); M22 no `option` unwrap of the receiver → killed (optM, module build); M23 condition inverted (refuse fields, admit methods) → killed (9 tests incl. field reads and the class-type positions); M24 the `flowExact` record-key check removed → killed ("k2, kChoose … TSL-E305"); M25 record classes not registered in pass 4 → killed (as M21); M26 the "target resolves to a record" guard removed → killed (ownership-exact.test.ts "recursion does not make a result exact by itself"). No survivor.
- Tree: fix commit `d2bd3d4c1`; base `0c1c8221e` (main now `f27cd7877`; not rebased, the reviewer rebases at §9 step 5).
- Baseline-only: n/a (no full check by the implementer, §7).
- Flakes: none.
- Findings: [x] F1 fixed (above); [x] F2 fixed (above).
- Next: reviewer repeats §9 steps 1–4 on the new diff, F1/F2 tests and mutations, then rebases onto main (T-P6-07 also touches `types.ts` and the census) and runs the pre-merge gate (train).

### 2026-12-14T17:05Z · wf54-rev-T-P6-05 · review (approved (train))
- Reviewed: `a2db8164f` (fix `d2bd3d4c1`), rebased onto main `f27cd7877` → fix `a2d8d2da8`, head `feb3a361d` (tree `4e1addb97556fc35bba3003679c071e5f609a969`, before this entry). §9 step 1: diff inside touches (the §6.3 amendment adds `adapters/effect.ts` and `ownership/exact.ts`; no claimed, in-progress or review task lists either, checked on main); `SPAWNING_TESTS` entry only in `vitest.config.ts`; tracker diff vs main empty; no `spec/` change. Deviations: the amendment is accepted (the three read sites in `lower/expr.ts`, a T-P6-07 touch, already call `refuseDataClassMember`; nothing in `lower/expr.ts` changes); TSL-E214 for F1 is accepted (the element form of the same read already gets it; no new code, no CCR).
- F1 verified: `getRef`, `destrM`, `inObj`, `optM` refused TSL-E214 with the message, `elemM` TSL-E214; `readN`, `readNOpt`, `destrN` extracted; the module builds in real Lean and DRT gives 0 divergences. Reviewer probes at the front end (throwaway fixture, not committed): `h.tag.m` nested is refused TSL-E214, `h.tag.n` is extracted; `"m" in t` TSL-E201; `t.m()` TSL-E213; `instanceof` TSL-E213; `===` TSL-E303; `Object.keys`, `{ ...t }`, `JSON.stringify` and `Object.hasOwn` on a parameter TSL-E305. Quoted (`"a-b"`), numeric (`0`) and `__x` field keys are not falsely refused: property, element and destructuring reads are extracted.
- F2 verified: `k2`, `kChoose` refused TSL-E305 and `kPlain` extracted. Reviewer probes: a literal reached through a local (`viaVar`→`kVar`), a nested record (`kHolder`), an array element (`kArr`), an option target (`bo2(): Tag | undefined`→`kBo2`), a conditional with `undefined` (`kBo`) and `??` (`kBo3`) are all refused TSL-E305.
- Acceptance re-run on the rebased tree: `npx vitest run tests/vitest-projects.test.ts packages/front/test/class-type-positions.test.ts` → exit 0, 34 passed; `node scripts/tsl-census.mjs --corpus generality` → exit 0, no diff after the rebase (R4), then `--check` → exit 0; the census rows match the handoff (E107 `class <name>` 41 → 44, `type <name> depends on the refused class <name>` 0 → 9, E100 42 → 37, E103 35 → 31; TSL-C3 unchanged).
- Reviewer mutations (independent; killing test): R1 `flowExact` `keysWithin` arguments swapped → killed (k2/kChoose; ownership-exact "every leaf of a conditional…"). R2 `keysWithin(…, false)` → `true` (deep) survives: nested values are already judged by `nestedExact` under `ctx.deep`, so a deep key check only repeats that check; accepted as near-equivalent. R4 an inserted `target?.k !== "option"` exclusion before the record-key check survives the front tests. It is an inserted condition, not the removal or inversion of a guard, and the probe `kBo2` shows the implementation refuses that case correctly through `landing`. It is recorded as a test gap that does not block approval; T-P2-152 (front mutation area, ownership-exact) can pin it. R5 the member refusal narrowed to classes with no fields (`fields.size === 0`) → killed (getRef, destrM, inObj, optM, and "the module still builds in real Lean").
- Pre-merge gate (rebased tree): `npx vitest run packages/front` → exit 0 (139 files, 8293 tests); check-step modules, one at a time with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>`: 72-tsir-goldens, 71-tsir-determinism, 73-assumptions, 71-census-freshness, 88-census-generality-fresh, 74-corpus-lean, 12-fixture-types → all exit 0.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0, 702 valid (8 warnings: stale trackers on the branch, and the active overlap with T-P6-07 on `types.ts` and the census, which is the expected one).
- Full gate: not run by the reviewer (merge train §9.1); the "`pnpm check` exits 0" line is ticked by the train. Baseline-only: n/a until the train runs. Flakes: none.
- Note for the train and T-P6-07: whichever lands second rebases `types.ts` and regenerates the generality census.
- Verdict: approved (train)
train: ready

### 2026-12-14T17:50Z · wf54-train-11 · review → in-progress (changes requested: merge train red)
- Train: wf54-train-11 (PROTOCOL §9.1), carried T-P6-05 alone at `7ad07f3e9` (already on main `f27cd7877`, no rebase needed). R4: `node scripts/tsl-census.mjs --corpus generality` → exit 0, no diff; no TSIR goldens, Lean corpus or digest listed.
- Full gate: `pnpm check` on the stack top `7ad07f3e9` → exit 1 (run-check: FAILED). Only failing step: `82-lean-seam` (all other 89 steps ok; no known-baseline failure involved).
- Failure (deterministic; the module rerun alone at `7ad07f3e9` → exit 1, at main `f27cd7877` → exit 0, "check-lean-seam: ok"):
  `check-lean-seam: packages/front/test/class-type-positions.test.ts:9: L5 imports "../../cli/src/pipeline/drt-corpus.ts"; a test outside packages/cli must not import packages/cli/src, except packages/cli/src/lean/index.ts (rule (c))`
  `check-lean-seam: packages/front/test/class-type-positions.test.ts:10: L5 imports "../../cli/src/pipeline/oracle-build.ts"; a test outside packages/cli must not import packages/cli/src, except packages/cli/src/lean/index.ts (rule (c))`
- Findings:
  - [ ] **T1 (blocking).** The F1 end-to-end test ("the module still builds in real Lean" / DRT on `readN`, `readNOpt`, `destrN`) imports `packages/cli/src/pipeline/drt-corpus.ts` and `packages/cli/src/pipeline/oracle-build.ts` from `packages/front/test`, which check-step 82 rule (c) forbids. Move that end-to-end check under `packages/cli/test/` (a touches amendment per §6.3, and its `SPAWNING_TESTS` classification), or reach Lean only through `packages/cli/src/lean/index.ts`; then re-run `82-lean-seam` with the §7 pre-review gate.
- Baseline-only: n/a (red on the task's own diff). Flakes: none. Load at the rerun: 24.55 27.26 27.11.
- Next: implementer fixes T1, status review; the reviewer re-runs §9 steps 1–4 on the new diff plus `82-lean-seam`, and hands it to a later train.

### 2026-12-14T16:45Z · wf54-impl-T-P6-05 · in-progress → review (T1 fixed)
- Did: T1 — the two end-to-end checks that build the fixture in real Lean and run DRT ("the methods module still builds in real Lean, and its field reads agree with Node", review F1; "DRT agrees with Node on class-typed values in real Lean") moved unchanged in substance from `packages/front/test/class-type-positions.test.ts` to the new `packages/cli/test/drt-class-type-positions.test.ts`, which imports `../src/lean/index.ts`, `../src/pipeline/drt-corpus.ts` and `../src/pipeline/oracle-build.ts` from inside packages/cli (as `drt-literal-tag-unions.test.ts` does). The front test no longer imports `packages/cli/src` or `packages/drt/src` (its front-end assertions, 25 tests, are unchanged; a comment points to the cli file). `vitest.config.ts` (`SPAWNING_TESTS` membership only, §8): the cli file is added; the front file is removed, since it no longer reaches a child-process API (rule (d) green without it).
- Scope amendment (§6.3): touches += `packages/cli/test/drt-class-type-positions.test.ts` (a new file; check-step 82 rule (c) puts a test reaching the CLI pipeline under packages/cli). No claimed, in-progress or review task lists `packages/cli/test` (checked on main `f27cd7877`).
- Commands: `node --input-type=module -e '…' ./scripts/check-steps/82-lean-seam.mjs` → exit 0, "check-lean-seam: ok (1876 source files; 1 frozen exemptions)" (exit 1 on the bounced head `7ad07f3e9`); `npx vitest run tests/vitest-projects.test.ts packages/front/test/class-type-positions.test.ts packages/cli/test/drt-class-type-positions.test.ts` → exit 0, 3 files, 34 passed (7 + 25 + 2); pre-review gate: `npx vitest run packages/front` → exit 0 (139 files, 8291 tests), `npx vitest run packages/cli` → exit 0 (32 files, 881 tests); cheap gates: `pnpm typecheck:packages` → exit 0, `node scripts/check-front-hygiene.mjs` → ok, `node scripts/check-plan.mjs` → exit 0, 702 valid (8 warnings: stale trackers on the branch, the expected overlap with T-P6-07 on `types.ts`/census). No source, fixture, generator input or census changed by this fix, so 71/72/73/74/88 are not re-run; `pnpm check` deferred to §9 step 5 (train).
- Mutation (the moved test still guards F1): M21 again (record-class member refusal in `refuseDataClassMember` disabled) → killed by `packages/cli/test/drt-class-type-positions.test.ts` "the methods module still builds in real Lean…" (`oracle unavailable: lake build tsl-oracle failed (exit 1)`); restored.
- Findings: [x] T1 fixed (above).
- Baseline-only: n/a (no full check by the implementer, §7). Flakes: none. Load during the runs: 26.5–27.1.
- Next: reviewer re-runs §9 steps 1–4 on the new diff plus `82-lean-seam`, then a later train.

### 2026-12-14T17:20Z · wf54-rev-T-P6-05 · review (approved (train))
- Reviewed: head `a33172006` (T1 fix; new diff vs the bounced head `7ad07f3e9`: the two real-Lean end-to-end tests moved to `packages/cli/test/drt-class-type-positions.test.ts`, the front test lost only those two tests and its cli/drt imports, `vitest.config.ts` `SPAWNING_TESTS` membership only). Base = main `f27cd7877` (main has not moved; no rebase needed). §9 step 1: diff inside touches (the §6.3 amendment adds the new cli test file; no claimed, in-progress or review task lists `packages/cli/test`); tracker diff vs main empty; no `spec/` change; source, fixtures and census identical to `7ad07f3e9`. The new file imports `../../front/src/extract.ts`, `../src/lean/index.ts` and `../src/pipeline/*` exactly as `drt-literal-tag-unions.test.ts` does. Deviation (steps 71–74/88 not re-run by the implementer) accepted: the fix changes no input of those steps; the reviewer re-ran them anyway below.
- T1 verified: `node --input-type=module -e '…' ./scripts/check-steps/82-lean-seam.mjs` → exit 0, "check-lean-seam: ok (1876 source files; 1 frozen exemptions)".
- Acceptance re-run: `npx vitest run tests/vitest-projects.test.ts packages/front/test/class-type-positions.test.ts packages/cli/test/drt-class-type-positions.test.ts` → exit 0, 3 files, 34 passed; the two cli tests ran (verbose: both ✓ under the `spawning` project, real `lake build tsl-oracle`); `node scripts/tsl-census.mjs --corpus generality --check` (check-step 88) → exit 0.
- Reviewer mutations (independent): R6 the `option` unwrap of the receiver in `refuseDataClassMember` removed (`receiver = obj.type`) → killed by the moved cli test "the methods module still builds in real Lean…" (`oracle unavailable: lake build tsl-oracle failed (exit 1)`); restored, tree clean. Earlier reviewer mutations R1, R2 (near-equivalent), R4 (test gap, non-blocking), R5 stand: the implementation is unchanged since.
- R4: no TSIR goldens, Lean corpus or digest listed; the generality census is fresh on this tree (88 exit 0), main unchanged since the train's no-diff regeneration.
- Pre-merge gate (tree `a33172006`): `npx vitest run packages/front` → exit 0 (139 files, 8291 tests); `npx vitest run packages/cli` → exit 0 (32 files, 881 tests); check-step modules, one at a time with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>`: 12-fixture-types, 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 82-lean-seam, 88-census-generality-fresh → all exit 0.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 702 valid (8 warnings: stale trackers on the branch, the expected overlap with T-P6-07 on `types.ts` and the census).
- Full gate: not run by the reviewer (merge train §9.1); the train's earlier run on `7ad07f3e9` failed only 82-lean-seam, now green. Baseline-only: n/a until the train runs. Flakes: none. Load during the runs: 18–28.
- Verdict: approved (train)
train: ready

### 2026-12-14T16:52Z · wf54-train-12 · review → in-progress (changes requested: merge train red)
- Train: wf54-train-12 (PROTOCOL §9.1), carried T-P6-05 alone at `7891950f5` (directly on main `f27cd7877`, no rebase needed). R4: `node scripts/tsl-census.mjs --corpus generality` → exit 0, no diff; no TSIR goldens, Lean corpus or digest listed.
- Full gate: `pnpm check` on the stack top `7891950f5` → exit 1 (run-check: FAILED, step `vitest`). The vitest step failed 5 tests: the 3 known `evaluate-decision.differential` failures (KNOWN-FAILURE, baseline), and 2 in `packages/translate/test/refused-owner.test.ts`. Baseline-only: **no**. (A first attempt stopped at `14-determinism` on a load flake: a `fixtures/apps/spec-claims.ts` refusal diagnostic differed once. Re-run alone it passed (load 28.27), and 12 more runs gave byte-identical stderr. That fixture is in the legacy `src/` pipeline, which this task does not touch. The gate was then re-run in full: the result above.)
- Failure (deterministic: the file re-run alone on `7891950f5` gives exit 1 with 2 failed and 2 passed; on main `f27cd7877` it gives exit 0 with 4 passed; load 18.94):
  - `refuses a method of a refused class, located at the method, and emits no \`def\` against an undeclared record`: `expected [] to deeply equal [ [ 'classes.ts', 'TSL-E107', 3, 1 ] ]` (refused-owner.test.ts:62)
  - `reads a tag-narrowed data-class value through its variant: every row agrees with Node in the real Lean compiler`: `expected [] to deeply equal [ "v:packages/front/test/fixtures/refused-owner/classes.ts#Named.m" ]` (refused-owner.test.ts:100)
- Findings:
  - [ ] **T2 (blocking).** The fixture `packages/front/test/fixtures/refused-owner/classes.ts` declares `class Named { readonly a!: number; m(): number }`. T-P2-54's test assumes that types pass 4 refuses this class TSL-E107, so no module declares `self`'s record and the translator refuses `Named.m` TSL-E507. Under T-P6-05, `Named` is an admitted record class: it is no longer refused, and `Named.m` is emitted. The test pins the old behaviour this task deliberately changes, but it is outside the touches and was not run, because the pre-review gate covered `packages/front` and `packages/cli` only, not `packages/translate`. Fix: keep T-P2-54's intent (a method of a *refused* class is refused at the method, TSL-E507, and emits no `def` against an undeclared record), for example by making the fixture class one the lowering refuses, and decide whether the admitted case needs its own assertion. This needs a §6.3 touches amendment for `packages/translate/test/refused-owner.test.ts` and/or `packages/front/test/fixtures/refused-owner/**`. Then run `npx vitest run packages/translate` as well, plus any other package suite whose tests extract class fixtures. A `rg -l 'TSL-E107' packages/*/test` sweep is advised.
- Main moved during the gate (`f27cd7877` → `688552e83`: T-P4-25/T-P4-26 on `scripts/mutation-*` and `tests/mutation-*`), which does not affect the verdict.
- Flakes: `14-determinism` once, as above (load at the full-check start 20.92, at the rerun 28.27).
- Next: the implementer fixes T2 and sets status review. The reviewer re-runs §9 steps 1–4 on the new diff plus `npx vitest run packages/translate`, then hands it to a later train.

### 2026-12-14T18:25Z · wf54-impl-T-P6-05 · in-progress → review
- Touches amended (PROTOCOL §6.3): `packages/translate/test/refused-owner.test.ts` and `packages/front/test/fixtures/refused-owner/classes.ts`. Reason: T2, T-P2-54's test pinned the pass-4 refusal of every user class that this task removes. §3 rule 4: no claimed, in-progress or review task lists either path (T-P6-07 lists other `packages/translate/test` files only).
- T2 fixed. Since T-P6-05 the type mapper and `lowerClass` read one predicate (`recordClassShape`). An ambient class is not lowered, and a merged class is declared through its interface (probed: `Record_Merged` declared, no E507). So the front end can no longer lower a method whose `self` record no module declares, and the fixture cannot be made to reproduce that case honestly. T-P2-54's intent is kept at the translator, where the guard lives:
  - Test 1 ("emits an admitted class's method over its record, and refuses, located at the method, a method whose record no module declares") asserts the T-P6-05 behaviour: `Named` and `Named.m` are extracted, no diagnostic in `classes.ts`, `abbrev Record_Named` is emitted, and `def «Named.m»` takes `self : …Record_Named`. It then removes the `t:…#Named` declaration from the module and asserts T-P2-54's guard: `Named.m` is refused TSL-E507 at 7:3 with the same detail, no `def`, and the E507 comment is emitted.
  - Test 3 (DRT, real Lean): no declaration of the two modules is refused, and no E5xx comment appears. `useNamed` now takes the record of the fields (`⟨n⟩`, no `m` function field) and agrees with Node. A new guard per value shows `Named.m` agrees with Node `new Named().m()`. The guard count is `3 * (2 * 7 + 2 * 2 + 2) + 1`.
  - The fixture's comment is updated. The class lines moved, so the method is now at 7:3.
- Sweep: `rg -l 'TSL-E107' packages/*/test` covers front (class-type-positions, lower-panic, types, callable-object-types, adapter-effect, numeric-literal-range, default-parameter-values fixture), translate (module-statements, literal-node-text, refused-owner) and the tsir fixture manifests. All suites below pass. The train failed only refused-owner.
- Implementer mutations (test-only fix, applied and restored, tree clean):
  - M1: drop the translator's undeclared-type branch (`program.ts` closeOverUses: `?? mentioned.filter(t: …)[0]` → `?? undefined`). Killed by refused-owner test 1 (`expected 'emitted' to deeply equal { code: 'TSL-E507', line: 7, … }`).
  - M2: force types pass 4 to refuse every user class (`if (true || isRecordClassRefusal(shape) …`). Killed by refused-owner tests 1 and 3 (`[["classes.ts","TSL-E107",5,1]]` vs `[]`; `classes.ts#useNamed` refused).
- Pre-review gate:
  - `npx vitest run packages/translate/test/refused-owner.test.ts --reporter=verbose` → exit 0, 4 passed. All 4 ran under `spawning`, including the real-Lean DRT.
  - `npx vitest run packages/translate` → exit 0 (177 files, 3197 tests).
  - `npx vitest run packages/front` → exit 0 (139 files, 8291 tests).
  - `npx vitest run packages/cli` → exit 0 (32 files, 881 tests).
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>`, one at a time, all exit 0: 12-fixture-types, 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 88-census-generality-fresh.
- Cheap gates: `pnpm typecheck:packages` → exit 0. `node scripts/check-front-hygiene.mjs` → ok. `node scripts/check-plan.mjs` → exit 0, 702 tasks valid. Its 8 warnings: the tracker is stale on the branch (expected), the existing T-P2-6x mutation-glob overlaps, and the known T-P6-07 overlap on `types.ts` and the census. No warning names the new touches.
- `pnpm check`: deferred to §9 step 5 (the train). The source, census and other fixtures are unchanged since `7891950f5`, and the base is still main `f27cd7877`. Main has since moved to `688552e83` (only `scripts/mutation-*`/`tests/mutation-*`).
- Flakes: none. Load during the runs: 10–34.
- Next: the reviewer re-runs §9 steps 1–4 on this diff plus `npx vitest run packages/translate`, then hands it to a later train.

### 2026-12-14T19:05Z · wf54-rev-T-P6-05 · review (approved (train))
- Reviewed: head `6114bc70a` (T2 fix; new diff vs the bounced head `7891950f5`: `packages/translate/test/refused-owner.test.ts`, the comment of `packages/front/test/fixtures/refused-owner/classes.ts`, the task file). Rebased onto main `688552e83` → head `1e7519b5e` (main moved only in `scripts/mutation-*`, `tests/mutation-*` and plan files; clean rebase). §9 step 1: diff inside touches (the §6.3 amendment adds the two refused-owner paths; no claimed, in-progress or review task on main lists either); tracker diff vs main empty; no `spec/` change; no source change since `7891950f5`.
- Deviations: the E507 guard tested on a TSIR module with the class's record declaration removed is accepted. The front end can no longer produce that state for a lowered class (one predicate `recordClassShape`; ambient classes are not lowered; merged classes are declared through the interface), and the translator guard is still exercised end to end with the same code, location and detail. The touches amendment is accepted. The load-guard breach of the implementer's check-steps is noted; they were re-run here.
- Acceptance re-run: `npx vitest run tests/vitest-projects.test.ts packages/front/test/class-type-positions.test.ts packages/cli/test/drt-class-type-positions.test.ts packages/translate/test/refused-owner.test.ts` → exit 0, 4 files, 38 passed; `node scripts/tsl-census.mjs --corpus generality` (R4, after the rebase) → exit 0, no diff; `--check` → exit 0.
- Reviewer mutations (independent; killing test): R7 translator E507 detail loses "the type " (`program.ts` closeOverUses) → killed by refused-owner test 1; R8 types pass 4 sends every user class down the ambient/merged E107 branch → killed by refused-owner tests 1 and 3; R9 (test) the new `Named.m` guard's Node value off by one → killed by test 3 in real Lean (`Probe.lean: error`), so the guard reaches the Lean compiler. All restored, tree clean. Nit (non-blocking): `Named.m` returns a constant, so that guard does not depend on `self`.
- Pre-merge gate (rebased tree): `npx vitest run packages/translate` → exit 0 (177 files, 3197 tests); `npx vitest run packages/front` → exit 0 (139 files, 8291 tests); `npx vitest run packages/cli` → exit 0 (32 files, 881 tests); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>`, one at a time: 12-fixture-types, 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 82-lean-seam, 88-census-generality-fresh → all exit 0.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0, 703 valid (8 warnings: stale trackers on the branch, the expected overlap with T-P6-07 on `types.ts` and the census).
- Full gate: not run by the reviewer (merge train §9.1). Baseline-only: n/a until the train runs. Flakes: none. Load during the runs: 15–30.
- Protocol note: the orchestration prompt gives a Stryker cap of 3; PROTOCOL §14 (2026-12-14) says 2. No Stryker run was started here.
- Verdict: approved (train)
train: ready

### 2026-12-14T19:20Z · wf54-train-13 · review → done
- Train wf54-train-13 (PROTOCOL §9.1): carried T-P6-05 alone. Stacked onto main `c6fbfaa25` (after T-P2-133, train wf75-train-2): clean cherry-pick of the 22 branch commits, stack top `55bf5734f`.
- R4 on the stack top: `node scripts/tsl-census.mjs --corpus generality` → exit 0, no diff (no regeneration commit needed).
- full gate: train wf54-train-13, `pnpm check` on `55bf5734f` → exit 0 (run-check: all steps passed); vitest 3 failed | 16284 passed, the 3 failures are the known `evaluate-decision.differential` KNOWN-FAILURE baseline; baseline-only. Load at the start 23.24.
- Main moved during the gate (`c6fbfaa25` → `819a04f6d`: the T-P2-150 claim, its task file and `.plan/TRACKER.md` only). §9 step 3: only check-plan can be affected; branch rebased onto `819a04f6d` (clean, tree identical to the rebased stack), `node scripts/check-plan.mjs` → exit 0, 703 valid (8 warnings: stale trackers on the branch, expected).
- Status done; merged `--ff-only` under the §5 lock by the train.
