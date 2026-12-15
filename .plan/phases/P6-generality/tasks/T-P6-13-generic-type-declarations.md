---
id: T-P6-13
title: "Generic type declarations (interfaces, type aliases) map by named instantiation at each use, instead of refusing the declaration"
phase: P6
lane: front
status: done
owner: wf77-impl-T-P6-13
claimed_at: 2026-12-15T12:46Z
size: L
priority: normal
depends_on: [T-P6-02, T-P0-31]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/mono.ts"
  - "packages/translate/src/**"
  - "packages/front/test/generic-type-declarations.test.ts"
  - "packages/front/test/fixtures/generic-type-declarations/**"
  - "packages/front/test/types.test.ts"
  - "packages/front/test/lower-module.test.ts"
  - "packages/front/test/mono.test.ts"
  - "packages/front/test/recursive-types.test.ts"
  - "packages/translate/test/generic-type-declarations.test.ts"
  - "packages/translate/test/fixtures/generic-type-declarations/**"
  - ".reports/tsl/census/generality/**"
  - "packages/front/src/tsapi.ts"
  - "packages/cli/test/drt-generic-type-declarations.test.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/mono-defaults.test.ts"
  - "packages/front/test/fixtures/mono-defaults/types.ts"
  - "packages/front/test/record-field-accounting.test.ts"
  - "packages/front/test/fixtures/types-detached/input.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/census/qadi.json"
  - "packages/translate/test/sourcemap.test.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: null
---

# T-P6-13 — Generic type declarations (interfaces, type aliases) map by named instantiation at each use, instead of refusing the declaration

> **Status:** `review` · **Size:** L · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md), [T-P0-31](../../P0-front-end/tasks/T-P0-31-generic-recursive-interfaces.md)
> **Filed by:** T-P6-02, generality census construct gap **#2** — `TSL-E122` *<name> is generic*: 87 declarations in 1 library (zod 87) (`.reports/tsl/census/generality/report.md`, `census.json` `gaps[]`).

## Goal

A generic `interface` or `type` alias is no longer refused at its declaration (TSL-E122 "monomorphization lands in T-P0-19"): each **use** at concrete type arguments (`ParseReturnType<string>`, `ZodFormattedError<T, string>` after defaults) maps to one named, deterministic instantiation declaration, the way T-P0-19 instantiates generic functions per call-site tuple. A declaration with no concrete use stays out of the output without a refusal of its users; a use that cannot be made concrete keeps a located, registered refusal.

## Why

The second construct gap, 87 declarations, and a checker type shape (ADR-EL-001 §Decision names it as permitted growth). The census shows it only in zod because zod is the corpus's one checked TypeScript library with types of its own (luxon is unchecked JavaScript, compare-versions is 245 lines); the construct is general TypeScript. Of the 89 zod declarations refused with TSL-E122 (the code ranking), 79 are type declarations (`t:` ids) and 10 are values. The message still says "monomorphization lands in T-P0-19", but T-P0-19 (done) instantiates generic functions only; type declarations fall through `lowerTypeOnly` in `packages/front/src/lower/module.ts`, which refuses any declaration with type parameters. T-P0-31 (todo, a dependency) introduces instantiation-keyed declarations for one recursive generic interface; this task makes it the rule for every generic type declaration.

Census rows (first example per library, `census.json` → `gaps[].examples`):

- `zod@ca42965` `t:src/ZodError.ts#ZodFormattedError`: Generic declaration is outside the verified subset: ZodFormattedError is generic — monomorphization lands in T-P0-19 (its type parameter default U = string does not make it instantiable)

## Read first

- [the generality census report](../../../../.reports/tsl/census/generality/report.md) and `census.json` (T-P6-02), the group's rows
- [T-P0-19](../../P0-front-end/tasks/T-P0-19-monomorphization.md) and `packages/front/src/mono.ts` (instance naming: a pure function of the mapped type arguments, never checker ids)
- [T-P0-31](../../P0-front-end/tasks/T-P0-31-generic-recursive-interfaces.md) (instantiation-keyed declarations, recursion by `ref`)
- `packages/front/src/lower/module.ts` (`lowerTypeOnly`, the class TSL-E122 site) and the `typeBindings` of `packages/front/src/types.ts`
- [ADR-EL-001](../../../../spec/decisions/001-grow-by-constructs-not-idioms.md): the fix is the construct, for every program; no library-shaped recognizer (the `check-front-hygiene` idiom-name ban applies)

## Deliverables

- instantiation of generic interfaces and type aliases at concrete uses (type references in parameters, results, fields, other instantiations), with deterministic ids and names
- the translator emits each instantiation as an ordinary declaration
- tests (positive and negative) and a DRT row

## Instructions

1. Register one declaration per distinct concrete instantiation reached from an extracted or extractable declaration; its id extends the generic's id with the canonical encoding of the type arguments (T-P0-05 naming rules), after applying defaults.
2. Map the body with the type parameters bound (`typeBindings`), so a `T` inside the body maps to the argument, never to TSL-E111.
3. A generic declaration itself produces no outcome row of status `refused` when every use is instantiated; a use whose arguments are not concrete (a type parameter of an uninstantiated generic, polymorphic recursion, more than the instance cap) refuses at the use with a registered code naming why.
4. Keep the instance cap and the polymorphic-recursion refusal of T-P0-19/T-P0-31; never widen the unification walk.
5. Re-measure: TSL-E105 (T-P6-15) and TSL-E111 (T-P6-16) groups shrink where a conditional type or a type parameter sat inside a now-instantiated body; list both groups' before/after counts in the handoff.

## Acceptance criteria

- [x] tests: a generic interface and a generic type alias used at two distinct argument tuples give two declarations with no cross-talk; a default type argument is applied; a use at a type parameter of an uninstantiated generic refuses at the use — `pnpm vitest run packages/front/test/<the generic-type test>` → exit 0
- [x] DRT agreement with Node on a function whose parameter is a generic record instantiated at `string` and at `number`
- [x] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the group's declaration count before and after, per library, and every other group that moved
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)
- [x] (amendment, §8 R1–R3) TSIR goldens regenerated: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs`, then `--check` → byte-identical (check-step 72); Lean corpus regenerated: `node --experimental-strip-types scripts/gen-corpus-lean.mjs`, then `--check` → byte-identical (check-steps 74, 77); digest regenerated: `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` (`packages/cli/test/verify.test.ts`), every change of its claims part justified in the handoff
- [x] (amendment) `.reports/tsl/drt/pr.json` re-pinned after the generators (EL-COMP-009 §8.6): `pnpm ts-lean drt --profile pr --out .tmp/drt-repin`, copy only `pr.json`; check-step 80 (`80-drt-pr`) → exit 0; and `.reports/tsl/census/qadi.json` regenerated (`node --experimental-strip-types scripts/tsl-census.mjs`), check-step `71-census-freshness` → exit 0

## Pitfalls

- Registering the bare generic name would make every use resolve to the default-constraint shape (the T-P0-28 silent-field bug): register instantiations only.
- `Wrapper<Wrapper<T>>` style instantiation sets do not close: refuse, never loop.
- Generic classes (`class ZodType<…>`, one declaration of this group) depend on T-P6-05/T-P6-06/T-P6-09; leave them refused with the class code.

## Out of scope

- Conditional, mapped and indexed-access types inside a body that stay unresolved after instantiation (T-P6-15 and the census's lower-ranked groups)
- Higher-rank generics

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/generic-type-declarations.test.ts`, `packages/front/test/fixtures/generic-type-declarations/**`, `packages/front/test/types.test.ts`, `packages/front/test/lower-module.test.ts`, `packages/front/test/mono.test.ts`, `packages/front/test/recursive-types.test.ts`; `packages/translate/test/**` → `packages/translate/test/generic-type-declarations.test.ts`, `packages/translate/test/fixtures/generic-type-declarations/**`

### 2026-12-14T18:52Z · wf54-impl-T-P6-13 · claimed → todo (claim released, PROTOCOL §3 rule 4)
- Released without work: not eligible while T-P6-07 is active. T-P6-07 (status claimed, owner wf54-impl-T-P6-07, branch `tsl/T-P6-07-regex-literal` mid-review) lists `packages/front/src/types.ts` (added by its 2026-12-13 §6.3 amendment) and `packages/translate/src/**`, both in this task's touches; `check-plan` reports the overlap as a warning at claim time.
- The overlap is not avoidable by narrowing touches: generic interfaces are expanded inline at each use by the type mapper (`packages/front/src/types.ts`, gather pass "A generic interface is not one record", `genericInterfaceInstance`/`genericInstanceId` of T-P0-31), so registering named instantiations (Instructions 1–3) changes `types.ts`, besides the `lowerTypeOnly` TSL-E122 site in `lower/module.ts`.
- Re-claimable once T-P6-07 is done (or its touches no longer list `types.ts`/`packages/translate/src/**`); scheduling should treat T-P6-07 → T-P6-13 as an order.

### 2026-12-15T13:55Z · wf77-impl-T-P6-13 · claimed → review
- Claim: fresh claim from `main` 27f684b2 (`plan(claim)` c4f3a4199, lock taken and released by script; T-P6-07 is done, so the 2026-12-14 overlap is gone; no claimed/in-progress/review task lists any path of the amended touches). The orchestrator prompt called this a re-review fix ("a reviewer requested changes", worktree existing); on disk there was no branch, worktree or review entry, the task was `todo`, so this is a first implementation (reported).
- Did:
  - `packages/front/src/types.ts`: `genericInstance` = the generic-interface instance of T-P0-31 or a new `genericAliasInstance` (a generic type alias of the module being mapped, its alias type arguments with the checker's defaults). `mapObject`: a non-recursive instance of a generic declared by the module being mapped is the record `t:<module>#<generic>__<key>` (`namedInstanceRecord`, the T-P0-31 name: `encodeTypeInstance` of each mapped argument joined by `_`; registered through `genericInstanceDeclaration`, cached in `instances`), unless a collected tagged union claims the fields as its variant (then the variant, T-P0-29), the generic is another module's (structural record of the using module, as before: only the home module declares its instantiations), or an argument does not map (structural record; the attempt is rolled back). `genericInstanceId` split into `instanceName` + `instanceDeclId` (a name the module spells is TSL-E108). Recursive generic aliases now close by named instantiation like interfaces (`Chain__num`); polymorphic recursion is still TSL-E118. The alias pass of `collectTypeDecls` skips generic aliases (their body maps only at a use; mapping it at the declaration only refused unbound parameters TSL-E111).
  - `packages/front/src/tsapi.ts` (touches amended): `aliasTypeArguments(type)` on the checker adapter (panic-contained, `getAliasTypeArguments`).
  - `packages/front/src/lower/module.ts`: `lowerTypeOnly` no longer refuses a generic interface/alias TSL-E122; it is `typeOnly`. A generic class keeps its TSL-E122 (Pitfall 3; `typeParameterDefaultsNote` now only words the class refusal).
  - Tests: `packages/front/test/generic-type-declarations.test.ts` (15) over `fixtures/generic-type-declarations/{input,refusals,uses,variants}.ts`; `packages/translate/test/generic-type-declarations.test.ts` (2, real Lean); `packages/cli/test/drt-generic-type-declarations.test.ts` (DRT, real Lean). Both new spawning files added to `SPAWNING_TESTS` (membership-only, §8).
  - Tests updated for the new behaviour (touches amended, §6.3; no active task lists any of them): `mono.test.ts` (Box is `Box__num`, recur still E122), `mono-defaults.test.ts` + `fixtures/mono-defaults/types.ts` (class still refused naming its default; `Pair` → `Pair__str_str`, new `Duo<number>` → `Duo__num_num`; the fixture also makes the lower-panic sweep reach `aliasTypeArguments`), `call-flows.test.ts` (2 messages name `Sliceable__arr(num)`/`Box__roarr(num)` instead of a digest record), `record-field-accounting.test.ts` (a generic interface is accounted by its instantiations), `fixtures/types-detached/input.ts` (`Chain<T>` made polymorphically recursive, `rest: Chain<T[]>`, so the rollback tests still observe a refusal mid-expansion), `lower-panic.test.ts` (QUERIES += `aliasTypeArguments`; SWEEP: `types` loses `typeParameterDefault`, `panic-survivors` += `sourceFileOf`, `mono-defaults` += `aliasTypeArguments`; module.ts:823/824 entries reached through the generic class `mono-defaults/types.ts#Box`), `translate/test/sourcemap.test.ts` (front refusals 57 → 54).
- Acceptance:
  - (1) `npx vitest run packages/front/test/generic-type-declarations.test.ts` → exit 0, 15 passed: `Box<string>`/`Box<number>` → `Box__str`/`Box__num`, `Pair<number>` and `Pair<number, string>` → one `Pair__num_str` (default applied), `Pair<boolean, number>` → `Pair__bool_num`; `unwrap<T>(h: Holder<T>)` with no call site refused TSL-E122 at the use; generic declarations `typeOnly`, never in `module.types`.
  - (2) `npx vitest run packages/cli/test/drt-generic-type-declarations.test.ts` → exit 0 (7 functions over `Box__str`, `Box__num`, `Pair__num_str`, `Pair__bool_num`, `Box__ref(…Pair__num_str)`, `Chain__num`; 100 cases each, 0 divergences, verdict pass); `npx vitest run packages/translate/test/generic-type-declarations.test.ts` → exit 0, 2 passed (every instance emitted, module compiles in real Lean).
  - (3)/(5) `node scripts/tsl-census.mjs --corpus generality` then `--check` → exit 0. Group `TSL-E122 <name> is generic`: zod 86 → 8 (the 8 left are generic VALUES with no monomorphic call site, e.g. `v:src/helpers/parseUtil.ts#DIRTY`); tempo, std-semver 0 → 0. Other groups that moved (all zod): `TSL-E105 unresolved conditional type` 20 → 0 (tempo 1 → 1), `TSL-E111 unresolved substitution or type parameter` 10 → 0, `TSL-E111 This type parameter is not instantiated` 3 → 0, `TSL-E106 unresolved mapped type` 4 → 0, `TSL-E116 unresolved indexed-access type` 4 → 0, `TSL-E107 type <name> depends on the refused class <name>` 9 → 5, `TSL-E108 intersection with a non-object member` 6 → 2, `TSL-E108 intersection has no mergeable properties` 1 → 0, `TSL-E103 no common literal tag property` 4 → 3, `TSL-E103 union of intersection members` 3 → 2, `TSL-E115 tuple with a rest member` 2 → 1, `TSL-E123 union of function, null, object, undefined members` 1 → 0. Totals: refused 427 → 349, typeOnly 53 → 131, extracted 45 → 45; TSL-C3 (H-15) 66/525 = 12.57 % → 66/525 = 12.57 % (unchanged: a generic declaration is a `typeOnly` outcome in the denominator, as its refusal was, and has no Lean declaration of its own, so the numerator does not move; no re-baselining, H-15 untouched). Instruction 5: T-P6-15's group (E105) and T-P6-16's (E111) empty at the declaration because each row was a generic alias whose body was conditional on / mentioned its own uninstantiated parameter; they now map (or refuse) at each use.
  - (4) `pnpm check` exits 0: deferred to §9 step 5 (no §7 (a)/(b) path: `vitest.config.ts` is a `SPAWNING_TESTS` membership change only).
  - R1–R3: `gen-tsir-goldens.mjs` → `apps__permission-support.tsir.json` (`RecordActionResource-de241a875725` → `Permission__str_str`, same fields) and `manifest.json` (`Permission`, `PermissionKey`, `Role` refused TSL-E122 → `typeOnly`); `--check` → 52 byte-identical. `gen-corpus-lean.mjs` → `Apps/PermissionSupport{.lean,.sourcemap.json,/Oracle.lean}` (the abbrev `Record_Permission__str_str` of the same canonical shape `Shape_action_resource_43287537`), `Apps/IterativeRoleNames.sourcemap.json` (Role's refusal entry gone); `--check` → 148 byte-identical. `pnpm ts-lean verify --gate --report … --digest …` → verdict pass, 775/775 PROVEN, TSL-C3 218/320 (68.13 %, unchanged by the same argument). Claims part main → branch: only `summary.declarations` 376 → 373 and `summary.extractionRefused` 57 → 54 (the three generic type declarations above are no longer refusals); verdict, steps, register, theorems identical.
  - DRT pin: `pnpm ts-lean drt --profile pr --out .tmp/drt-repin` → PASS, 23204 cases; `pr.json` copied: one line, the `tsirHash` of `apps/permission-support.ts` (no count, no rise). qadi census: `node --experimental-strip-types scripts/tsl-census.mjs` → TSL-E122 105 → 58 (47 generic type declarations of qadi `t:` refused → typeOnly), refused 656 → 609, typeOnly 259 → 306, extracted 71 → 71.
- Pre-review gate (load 3-12): `npx vitest run packages/front` → 153 files, 8532 passed (a first run had 2 failures, `lower-panic` "every contained read … is reached" and `panic-survivors` "a panic at the enum's initializer read", both because I edited a comment in types.ts during that run (line numbers of the traced source shifted); the rerun on the stable tree is green); `npx vitest run packages/translate` → 181 files, 3208 passed + `sourcemap.test.ts` failing on the expected 57 → 54, fixed, then `sourcemap.test.ts` alone → passed; `npx vitest run packages/cli` → 35 files, 886 passed; `npx vitest run tests/vitest-projects.test.ts` → passed. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time → ok for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 79-source-maps, 80-drt-pr, 88-census-generality-fresh, 90-report-claims, 70-front-hygiene, 12-fixture-types, 83-builtin-ids, 85-extract-callers.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (710 valid; stale-tracker warning, by design on a branch); generators `--check` as above.
- Tree: base `main` c4f3a4199 (the claim commit).
- Baseline-only: n/a (no full run by the implementer, §7).
- Probes (implementer mutations, each applied alone, `npx vitest run packages/front/test/generic-type-declarations.test.ts` unless noted):
  - `lowerTypeOnly` refuses a generic declaration again → killed ("the generic declarations themselves are typeOnly", and 2 more)
  - `genericInstance` without the alias branch → killed ("a generic type alias at two argument tuples", "default type argument", "recursive generic alias")
  - `genericAliasInstance` without its home-module check → killed ("a recursive instantiation of another module's generic alias refuses …": the message would change)
  - `genericAliasInstance` without `isGenericDeclaration` → killed ("a non-generic alias of an object type is no instantiation")
  - `namedInstanceRecord` without its home-module check → killed ("an instantiation of another module's generic keeps the structural record")
  - `namedInstanceRecord` without the variant check → killed ("an instantiation that is a variant of a collected tagged union …")
  - no rollback when an argument does not map → killed (`phantom2`: the `{ z }` record of the first argument would stay)
  - an unmappable argument refuses instead of falling back → killed (`phantom`)
  - `namedInstanceRecord` returns `undefined` instead of registering → killed (5 tests)
  - the alias pass maps generic aliases again → killed (TSL-E111 at the declaration)
  - `instanceDeclId` without the declared-name check → killed (`readWrapString`: `type Wrap__str = string`)
  - `certain` removed from each of the 4 new reads (`aliasSymbol`, `primaryDeclaration`, `sourceFileOf`, `aliasTypeArguments`) → killed by `lower-panic.test.ts` "every contained read of the swept files is certain"
  - survivor, equivalent: dropping `caches(ctx).instances.set(handleId, named)` (the cache) — a re-mapping re-registers the same record (`genericInstanceDeclaration` is idempotent by canonical JSON) and notes the same earliest site, so the output is identical on every input; only the work is repeated.
  - removed as redundant before review: an `aliasArgs.length === 0` guard (equivalent once `isGenericDeclaration` is checked). `tsapi.aliasTypeArguments`'s `undefined`-element guard mirrors `typeArguments` (defensive; the native API returns none).
- Regenerated artifacts: changed (TSIR goldens, Lean corpus, digest, verify report, DRT pin, both censuses), claims diff above.
- Flakes: none.
- Deviations: (1) an instantiation of another module's generic keeps the using module's structural record (T-P0-31's home-module rule, extended from recursive to non-recursive instances): Instruction 1's id `t:<generic's module>#…` would need a program-wide pass registering instances in another module's declaration list; the structural record was already the behaviour and the translator's canonical shapes make the two the same Lean type. Reviewer to accept. (2) A recursive generic ALIAS now closes by named instantiation (as interfaces since T-P0-31) instead of TSL-E118; the `types-detached` fixture was changed to keep a refusing recursion. (3) A nested instance name spells the inner declaration id (`Box__ref(t:…/input.ts%23Pair__num_str)`), the unchanged T-P0-31/T-P0-19 encoding; long but injective. (4) Touches amended (§6.3) for the files listed in Did and the regenerated artifacts (R1); `fixtures/README.md` provenance not added (not in touches; P6 fixture tasks since T-P6-05 did not add one either).
- Open: none filed. T-P6-15/T-P6-16 should re-measure at uses (their declaration-level groups are empty).
- Next: reviewer: §9 step 5 runs the full gate (or the train); R4 regenerates goldens → corpus → digest after rebase.

### 2026-12-15T15:20Z · wf77-rev-T-P6-13 · review → in-progress (changes requested)
- Tree: branch rebased onto `main` a1d8972ca before the review runs (clean, no conflict; the 14 new `main` commits touch only `scripts/`, mutation-runner tests, check-step 89 and plan files); new head of the implementation commit 48824af52.
- §9.1 diff: deliverables met for same-module generics; tracker diff `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; every changed path is inside the amended touches (`vitest.config.ts`: `SPAWNING_TESTS` membership only, not §7 (b)); no spec change, no CCR needed.
- Deviations judged: (1) another module's generic keeps the user's structural record → accepted: a reviewer Lean probe (`swap(p: NumPair): Pair<number>`, `back`, `anon(b: {value: number}): Box<number>`) translates and compiles (`lean` status 0), so the structural record and the named instance are interchangeable in Lean; (2) recursive generic alias by named instantiation → accepted (T-P0-31's rule, DRT-covered by `Chain__num`); (3) nested names spell the inner id → accepted (existing encoding); (4) touches amendments → accepted; (5) no `fixtures/README.md` row → **rejected**, see finding 2.
- §9.2 acceptance re-run (rebased tree, load 2-14): `npx vitest run packages/front/test/generic-type-declarations.test.ts packages/translate/test/generic-type-declarations.test.ts packages/cli/test/drt-generic-type-declarations.test.ts` → exit 0, 18 passed (real Lean and DRT ran: 978 ms, 3386 ms); `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; `gen-tsir-goldens.mjs --check` → 52 byte-identical; `gen-corpus-lean.mjs --check` → 148 byte-identical; R4 digest regeneration `pnpm ts-lean verify --gate --report … --digest …` → verdict pass, 775/775 PROVEN, TSL-C3 218/320 (68.13 %), files byte-identical to the branch; claims part `main` → branch: only `summary.declarations` 376 → 373 and `summary.extractionRefused` 57 → 54 (as the handoff says).
- Pre-review gate (rebased tree): `npx vitest run packages/front` → 153 files, 8532 passed; `packages/translate` → 181 files, 3209 passed; `packages/cli` → 35 files, 886 passed; `tests/vitest-projects.test.ts` → passed. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time → ok: 12-fixture-types, 70-front-hygiene, 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 79-source-maps, 80-lake-oracle, 80-drt-pr, 83-builtin-ids, 85-extract-callers, 88-census-generality-fresh, 89-generality-proofs (new on `main`), 90-report-claims.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (stale-tracker warning, by design); `node scripts/check-lean-axioms.mjs TsLeanCorpus` → clean.
- §9.3 reviewer mutations (independent; `generic-type-declarations.test.ts` unless noted):
  - R1 `namedInstanceRecord` without `?? pendingVariantRecordOf(ctx, fields)` (types.ts:2959) → **SURVIVED** the new test file AND the whole `packages/front` suite + `translate/test/alias-variant-order.test.ts` + both new Lean tests (8538 passed). Not equivalent: probe module `type H = { readonly r: Ok<number> }` declared BEFORE `interface Ok<T> { _tag: "ok"; v: T }`, `interface Err {…}`, `type Res = Ok<number> | Err`, with `fromH(h: H)` and `toRes(h: H): Res { return h.r }`: on the branch `H.r` is the variant `ResOk`; under R1 it is a separate record `Ok__num` (with the `_tag` field) and `toRes` returns it as a `Res` — the T-P2-77 pending-union path is reachable and untested.
  - R2 without `variantRecordOf(ctx, fields, ownUnions) ??` → killed ("an instantiation that is a variant of a collected tagged union …")
  - R3 instance key joined with `""` instead of `_` → killed (3 tests)
  - R4 `aliasTypeArguments` always `[]` → killed (5 tests)
  - R5 `aliasTypeArguments` without its `undefined`-element guard → survived (`generic-type-declarations` + `lower-panic`, 343 passed): defensive, mirrors `typeArguments`; the native API returns no `undefined` element. Accepted as equivalent on reachable inputs.
  - R6 `genericAliasInstance` without its home-module check → killed ("a recursive instantiation of another module's generic alias refuses …")
  - Test strength: `types.ts` and `lower/module.ts` reverted to `main` → 11 of 15 new tests fail; `module.ts` alone reverted → 3 fail.
- Probes (throwaway, removed): a generic union alias (`Opt<number>`, `Opt<string>`) maps to two distinct structural unions, extracted; a generic intersection alias maps; a non-generic alias of an instantiation (`NumPair = Pair<number>`) keeps the structural record while `Pair<number>` is `Pair__num_str`, both compile in Lean together.
- Baseline-only: n/a (no full run: changes requested before §9 step 5).
- Flakes: none.
- Findings (to fix, then re-review repeats §9 steps 1-4, these mutations and the pre-merge gate):
  - [ ] 1. Kill R1: add a test (fixture in `fixtures/generic-type-declarations/`, e.g. the `H`/`Ok`/`Err`/`Res` order above in its own file or in `variants.ts`) where a generic instantiation is first met while its tagged union alias is still pending in the alias pass, asserting the field is the union's variant record (`ResOk`-style) and no `Ok__…` record is registered; show the R1 mutation fails it (`mutation → killing test` line).
  - [ ] 2. Add the `fixtures/README.md` provenance row for `packages/front/test/fixtures/generic-type-declarations/**` (§8 Fixtures register; the file is append-only, add it to touches per §6.3). The handoff's justification does not hold: T-P6-38 (`merged-declaration-outcome`) and T-P0-31 (`generic-recursive-interfaces`) both added rows.
  - [ ] 3. (optional, nit) A non-recursive instantiation whose name a declaration of its module spells (`Wrap<number>` beside `interface Wrap__num`) now refuses TSL-E108 where `main` extracted it with a structural record; falling back to the structural record (as for an unmappable argument) would avoid the regression. Either change it or justify keeping the refusal in the handoff.

### 2026-12-15T16:05Z · wf77-impl-T-P6-13 · in-progress → review (review fixes)
- Tree: branch head 1f5691531 (already on `main` a1d8972ca, 0 commits behind).
- Did:
  - Finding 1 (R1): new fixture `packages/front/test/fixtures/generic-type-declarations/pending.ts` (the reviewer's probe: `type H = { readonly r: Ok<number> }` declared before `interface Ok<T>`, `Err`, `type Res = Ok<number> | Err`; `fromH`, `toRes(h: H): Res { return h.r }`), added to the fixture `tsconfig.json`; new test "an instantiation first met while its tagged union alias is still pending is that union's variant record (T-P2-77)": `H.r` is `ref ResOk`, `toRes` returns `ref Res`, both extracted, no `t:…/pending.ts#Ok__*` declaration.
  - Finding 2: `fixtures/README.md` provenance row for `packages/front/test/fixtures/generic-type-declarations/**` appended (after the T-P0-31 row); touches amended (§6.3: the register is append-only, §8 Fixtures requires the row; no active task conflicts on an append-only file).
  - Finding 3 (taken, my recommendation): `namedInstanceRecord` (types.ts) now falls back to the structural record, with the argument-mapping attempt rolled back, when a declaration of the module spells the instantiation's name (`Wrap<number>` beside `interface Wrap__num`, `Wrap<string>` beside `type Wrap__str = string`), as `main` did; no TSL-E108. A RECURSIVE instantiation has no structural record, so `genericInstanceId` keeps its TSL-E108 (T-P0-31, `generic-recursive-interfaces.test.ts` `Tree__num`). The test "an instantiation named like a declaration of its module …" now asserts both uses are extracted with `RecordW-…` records, `Wrap__num` keeps its own fields, no `Wrap__str` record, no TSL-E108 in `refusals.ts`.
- Acceptance: `npx vitest run packages/front/test/generic-type-declarations.test.ts` → exit 0, 16 passed. Regenerated artifacts unchanged by these fixes (no corpus/census/golden input spells a colliding instance name): 71-census-freshness, 72-tsir-goldens, 74-corpus-lean, 77-regeneration, 80-drt-pr, 88-census-generality-fresh, 90-report-claims ok, `git status` shows no artifact change. `pnpm check` exits 0: deferred to §9 step 5.
- Pre-review gate (load 6-12): `npx vitest run packages/front` → 153 files, 8533 passed; `npx vitest run packages/translate` → 181 files, 3209 passed; `npx vitest run packages/cli` → 35 files, 886 passed; `npx vitest run tests/vitest-projects.test.ts` → 7 passed. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time → ok: 12-fixture-types, 70-front-hygiene, 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 79-source-maps, 80-drt-pr, 88-census-generality-fresh, 90-report-claims.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (710 valid; stale-tracker warning, by design on a branch).
- Baseline-only: n/a (no full run by the implementer, §7).
- Mutations (`npx vitest run packages/front/test/generic-type-declarations.test.ts`):
  - R1 `namedInstanceRecord` without `?? pendingVariantRecordOf(ctx, fields)` → killing test: "an instantiation first met while its tagged union alias is still pending is that union's variant record (T-P2-77)" (also "an instantiation that is a variant of a collected tagged union …", whose `#Ok__` filter now sees `pending.ts`); 2 failed.
  - finding-3 guard `|| declaredTypeNames(ctx.sourceFile).has(name)` removed → killing test: "an instantiation named like a declaration of its module keeps the structural record, never shares the name" (TSL-E108 refusal returns).
  - the rollback on that new path is the statement already shared with an unmappable argument (killed by `phantom2`); on a name collision it is equivalent for the fixture's primitive arguments, kept so the fallback leaves nothing behind for a record argument.
- Flakes: none.
- Deviations: none new; touches += `fixtures/README.md` (§6.3, finding 2).
- Next: reviewer re-review (§9 steps 1-4, R1 and the finding-3 mutation, then §9 step 5 / train).

### 2026-12-15T15:12Z · wf77-rev-T-P6-13 · review (re-review, approved (train))
- Tree: branch head 99c6f398d on `main` a1d8972ca (merge-base = `main`, 0 behind: the rebase is a no-op); `git status` clean before and after every run.
- §9.1 diff (fix commit 1f5691531..99c6f398d and the whole `main...HEAD`): every path inside the amended touches (`fixtures/README.md` added per §6.3, append-only row; `vitest.config.ts` still `SPAWNING_TESTS` membership only, not §7 (b); no §7 (a) path); tracker diff `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; no spec change, no CCR.
- Findings of 2026-12-15T15:20Z, verified:
  - [x] 1. R1 killed: `namedInstanceRecord` without `?? pendingVariantRecordOf(ctx, fields)` → 2 failed ("an instantiation first met while its tagged union alias is still pending …", "an instantiation that is a variant of a collected tagged union …").
  - [x] 2. `fixtures/README.md` row for `packages/front/test/fixtures/generic-type-declarations/**` present, lists all six files including `pending.ts`.
  - [x] 3. Fallback taken: a colliding instantiation name keeps the structural record (`RecordW-…`), `readWrap`/`readWrapString` extracted, no TSL-E108 in `refusals.ts`; the recursive collision (`Tree__num`) still refuses TSL-E108 (`generic-recursive-interfaces.test.ts`, in the `packages/front` run below). Accepted: it restores `main`'s behaviour for a non-recursive collision.
- §9.2 acceptance re-run: `npx vitest run packages/front/test/generic-type-declarations.test.ts packages/translate/test/generic-type-declarations.test.ts packages/cli/test/drt-generic-type-declarations.test.ts` → exit 0, 19 passed (real Lean and DRT); census `--check`, goldens, Lean corpus and digest staleness through steps 88, 72, 74/77 and `packages/cli/test/verify.test.ts` below (unchanged since the first review's R4 regeneration on the same `main`: byte-identical).
- §9.3 reviewer mutations (new code, `generic-type-declarations.test.ts`):
  - M1 = R1 above → killed (2 tests).
  - M2 collision guard `|| declaredTypeNames(ctx.sourceFile).has(name)` removed → killed ("an instantiation named like a declaration of its module keeps the structural record …").
  - M3 collision check against a name no declaration spells (`has(name + "_")`) → killed (same test).
  - M4 collision path returns `undefined` WITHOUT `rollbackTypeMap` → survived; equivalent on every reachable input: a module declaration can spell an instance name only when every argument encodes to a bare identifier, i.e. a primitive keyword (`encodeTypeInstance`: `num`/`str`/`bool`/`bigint`/`undef`/`null`/`void`; every other encoding contains `(`), and mapping a primitive argument registers nothing, so the rollback has nothing to undo. Agrees with the implementer's note.
- Pre-merge gate (§9 step 5, train; load 6-53, high from other waves): `npx vitest run packages/front` → 153 files, 8533 passed; `npx vitest run packages/translate` → 181 files, 3209 passed; `npx vitest run packages/cli tests/vitest-projects.test.ts` → 36 files, 893 passed. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one module per command → exit 0 each: 12-fixture-types, 70-front-hygiene, 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 79-source-maps, 80-lake-oracle, 80-drt-pr, 83-builtin-ids, 85-extract-callers, 88-census-generality-fresh, 89-generality-proofs, 90-report-claims.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (710 valid; stale-tracker warning, by design on a branch); `node scripts/check-lean-axioms.mjs TsLeanCorpus` → clean.
- R4: no regeneration commit needed (`main` unchanged since the first review's R4 run; generator `--check` steps green, tree clean). Claims part `main` → branch unchanged from the first review: only `summary.declarations` 376 → 373 and `summary.extractionRefused` 57 → 54, justified in the implementer handoff.
- Full gate: not run (merge train, §9.1; not a solo exception: normal priority, no §7 (a)/(b) diff, not an exit task). The "`pnpm check` exits 0" line stays for the train's `full gate:` line.
- Baseline-only: n/a (no full run by the reviewer under the train).
- Flakes: none.
- Verdict: approved (train)
train: ready

### 2026-12-15T16:25Z · wf77-train-4 · review → done (merge train §9.1)
- Train wf77-train-4 (board: `.git/tsl-train`, main a1d8972ca, T-P6-13 at 971e1be68; the only carried task). Stack: detached worktree `../tsl-train-wf77-4`; the branch was already on `main`, so the stack top was the branch head.
- R4 on the stack top (TSIR goldens → Lean corpus → digest): `gen-tsir-goldens.mjs` 52 goldens, `gen-corpus-lean.mjs` 148 files, `pnpm ts-lean verify --gate --report … --digest …` verdict pass, TSL-C3 218/320 (68.13 %); `git status` clean: no regeneration commit.
- full gate: train wf77-train-4, `pnpm check` exit 0 on 971e1be68 (run-check: all steps passed, 97 steps; vitest 16640 passed, 3 failed = the 3 known `evaluate-decision.differential` baseline tests; load 15-52, other waves). baseline-only: yes.
- Main moved during the gate (a1d8972ca → 9be1bc04e: plan(claim)/plan(jobs) commits only, `.plan/**` task files, trackers, `.plan/mutation-jobs.json`; no package this task touches): §9 step 3 rule applied: rebased onto 9be1bc04e (clean), then `node scripts/check-plan.mjs` → exit 0 (stale-tracker warning, by design); `gen-tsir-goldens.mjs --check` → 52 byte-identical; `gen-corpus-lean.mjs --check` → 148 byte-identical; `pnpm typecheck:packages` → exit 0; `npx vitest run tests/mutation-runner.test.ts` (reads `.plan/mutation-jobs.json`) → 1 failed, 91 passed: "jobProblem and parseJobs" expects the committed spool to be empty and the new plan(jobs) commits queue 7 jobs. Reproduces on `main` 9be1bc04e alone (`-t "jobProblem and parseJobs"` → 1 failed; load 12.86): not the train's (§9.1 step 5, §11 rule 10), reported to the orchestrator.
- Flakes: none.
- Main moved again before the merge (9be1bc04e → 12c34498a: two plan(jobs) commits, `.plan/mutation-jobs.json` only): rebased (clean); the same failure of `tests/mutation-runner.test.ts` "jobProblem and parseJobs" is main's own spool content, no package of this task changed.
