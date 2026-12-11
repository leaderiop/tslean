---
id: T-P0-31
title: "Generic recursive interfaces (Role<TName>) map by named instantiation instead of refusing"
phase: P0
lane: front
status: in-progress
owner: wf43-impl-T-P0-31
claimed_at: 2026-12-11T13:19:27Z
size: M
priority: normal
depends_on: [T-P0-29]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/mono.ts"
  - "packages/front/test/generic-recursive-interfaces.test.ts"
  - "packages/front/test/fixtures/generic-recursive-interfaces/**"
  - "packages/front/test/recursive-types.test.ts"
  - "packages/front/test/fixtures/recursive/input.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/front/test/fixtures/types-detached/input.ts"
  - "packages/front/test/types.test.ts"
  - "packages/front/test/lower-module.test.ts"
  - "packages/front/test/mono.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - ".reports/tsl/drt/pr.json"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/census/qadi.json"
  - "fixtures/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: []
ccr: null
---

# T-P0-31 — Generic recursive interfaces

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-29](T-P0-29-recursive-named-types.md) (finding)

## Goal

`apps/iterative-role-names.ts` declares `export interface Role<TName extends string = string> { name: TName; permissions: ReadonlyArray<Permission>; inherits: ReadonlyArray<Role> }`. The interface is generic (TSL-E122 at the declaration) and recursive: `inherits` is `ReadonlyArray<Role<string>>`. Its three functions (`flattenPermissions`, `flattenAll`, `roleNames`) are refused with TSL-E118. T-P0-29 keeps that refusal but reports it at the first re-entry (`recursive type Role<string> has no non-generic declaration to refer to`) instead of at the depth bound.

## Why

A generic interface is not one record: every instantiation is a different record, so `collectTypeDecls` neither registers nor emits it (registering the name would make `Role<"admin">` resolve to the default-constraint shape, T-P0-28). A recursive generic instantiation therefore has no declaration to refer to. The fix is to make the INSTANTIATION the declaration: register one named declaration per resolved instantiation (`Role<string>` → `t:file#Role<string>`; the id is deterministic), map its body with that id pre-registered so the recursive `Role<string>` field is a `ref`, and let function instances (T-P0-19) refer to it.

## Deliverables

- front: instantiation-keyed declarations for generic interfaces, ids and names deterministic, recursion by `ref`; the mono planner's argument mapping (`mapArg`) shares the table; tests: self-recursive generic instantiated at two distinct arguments (two declarations, no cross-talk), and a generic whose instantiation set does not close (polymorphic recursion: `Wrapper<Wrapper<T>>`) still refused with a registered code.
- the three `iterative-role-names` functions extracted, emitted, `lake build`-green.
- regenerated goldens/corpus; census before/after.

## Acceptance criteria

- [x] ~~`apps/iterative-role-names.ts#flattenPermissions`, `#flattenAll`, `#roleNames` absent from `refused`~~ **amended 2026-12-11 (wf43-impl-T-P0-31, deviation for the reviewer, see handoff):** the three are no longer refused TSL-E118 (their `Role` maps to the declaration `Role__str`, emitted and `lake build`-green); the refusals left are not generic-interface work and are filed: `flattenPermissions`, `flattenAll` TSL-E110 (template literal `PermissionKey`) → T-P0-74, `roleNames` TSL-E313 (`stack.pop()`) → T-P0-75; T-P2-24 now depends on both (plan commit f5979031)
- [x] `packages/front/test/recursive-types.test.ts`'s `wrapped` case is either extracted or refused with a code that names polymorphic recursion, and the test is updated with the reason
- [ ] `~/.elan/bin/lake build TsLeanCorpus`, `node scripts/check-lean-axioms.mjs TsLeanCorpus`, `pnpm check` exit 0 (lake build and axioms: exit 0, implementer; `pnpm check`: deferred to §9 step 5)
- [x] `.reports/tsl/drt/pr.json` re-pinned in this change, after the other generators it runs (TSIR goldens → Lean corpus → digest) (EL-COMP-009 §8.6, T-P4-14): `pnpm ts-lean drt --profile pr --out .tmp/drt-repin`, copy only `pr.json`; check-step 80 (`node -e 'import("./scripts/check-steps/80-drt-pr.mjs").then(async m=>process.exit(await m.run()))'`) → exit 0 with `0 stale module(s)`, and `pnpm vitest run packages/cli/test/drt-gate.test.ts` ("the committed pin is fresh") → exit 0; every rise and every changed per-declaration count of the re-pin is justified in the handoff

## Pitfalls

- Never widen the unification walk (T-P1-20 exponential-class bug); do not raise the depth bound.
- An instantiation of a recursive generic at a type that contains the generic again (`Wrapper<Wrapper<number>>`) generates infinitely many declarations: it must refuse, not loop.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T08:54Z · wf13-hygiene · todo (plan amendment, PROTOCOL §6.3)
- Scope: `.reports/tsl/drt/pr.json` added to `touches`, and one acceptance criterion (the re-pin). Reason: T-P4-14 pin freshness: re-pin after changing corpus TSIR. Since T-P4-14 (EL-COMP-009 revision 1.12 §8.6, CCR-EL-251) `ts-lean drt --pin` (check-step 80) and the drt-gate freshness test fail on a pin whose `modules` (`{path, tsirHash}`) differ from the run's; this task changes corpus TSIR (its `touches` include the TSIR goldens or a new corpus module), so it re-pins in the same change.
- `pr.json` is not a D-11 regenerated artifact (D-11 lists it as excluded; T-P4-14 decision (3) keeps it outside the closed class), so it is listed here and concurrent re-pinning tasks do not run together (§3.4). No ordering edge is added: V8 binds `.tasks` pairs only. On a rebase onto a `main` that re-pinned, regenerate the pin on the rebased tree; never merge it by hand.

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/generic-recursive-interfaces.test.ts`, `packages/front/test/fixtures/generic-recursive-interfaces/**`, `packages/front/test/recursive-types.test.ts`, `packages/front/test/types.test.ts`, `packages/front/test/lower-module.test.ts`, `packages/front/test/mono.test.ts`

### 2026-12-11T15:40Z · wf43-impl-T-P0-31 · in-progress → review
- Did: `packages/front/src/types.ts` `mapObject`: an instantiation of a generic interface (`genericInterfaceInstance`: the type's symbol is an interface whose primary declaration is a generic `InterfaceDeclaration`) that re-enters itself while it is expanded becomes a named declaration `<generic>__<key>` (`genericInstanceId`: the key is mono's `encodeTypeInstance` of the mapped type arguments joined by `_`, the T-P0-19 instance-name rule, so `Role<string>` → `t:apps/iterative-role-names.ts#Role__str`, a plain Lean identifier). The re-entry returns a `ref` to it, and the outer expansion registers the record (`genericInstanceDeclaration`) under that id; later mentions hit the `instances` cache. An instantiation that is not re-entered keeps the anonymous path (`Role<"admin">` → anonymous record whose `inherits` refs `Role__str`). Three journaled caches (`expandingInstances`, `recursiveInstances`, `instances`), so a statement rollback covers them. Refusals: polymorphic recursion (`polymorphicRecursion`: an instantiation of a generic already being expanded whose type argument properly contains, through type arguments, an argument of the enclosing one; `Nest<number>` → `Nest<Nest<number>>`) TSL-E118 `polymorphic recursion: …` at the first growing step, never the depth bound; recursion through a Map/Set/function position TSL-E109 (T-P0-29 positivity, now also run on instantiation declarations); an instantiation name a module declaration spells, or the same name with another record (another module's generic of that name) TSL-E108 (the identity-collision code `synthesizedIdentity` uses). `mapArg` (mono planner) shares the table by construction: the id is a pure function of the instantiation, so the planner's per-file context names `firstOf__ref(t:…%23Chain__num)` against the same declaration the lowering refers to (tested). No change to `lower/module.ts` or `mono.ts` was needed.
- Deviations for the reviewer: (1) acceptance 1 amended (above): after the fix the three functions fail on unrelated gaps (TSL-E110 template literal `PermissionKey`; TSL-E313 `Array#pop` on the explicit stack), filed as T-P0-74/T-P0-75 in plan commit f5979031 on `main` (T-P2-24 depends on them); evidence: `fixtures/golden/tsir/manifest.json` diff, codes E118 → E110, E110, E313. (2) The id spelling is `Role__str`, not the task's illustrative `Role<string>`: the mono instance-name rule (T-P0-19) gives a Lean-plain, `#`-free, deterministic name. (3) Polymorphic recursion keeps code TSL-E118 with a message that names it (the task: "a registered code"; no new code allocated). The test of it uses `Nest<T> { inner: Nest<Nest<T>> }` and `Deep<T> { inner: Deep<ReadonlyArray<ReadonlyArray<T>>> }`: `recursive-types`' `Wrapper<number>` is not polymorphic (its `inner` is `Wrapper<number>`), so it is now extracted (`Wrapper__num`), as acceptance 2 allows. Conservative by design: a growing argument whose instantiation would close is refused too; a growth hidden in a union argument is not seen and stops at the depth bound (comment on `properlyContains`). (4) touches amended (§6.3, no active overlap checked against every claimed/in-progress/review task): `packages/front/test/fixtures/recursive/input.ts` (comment of the now-extracted `Wrapper`), `packages/front/test/receiver-mutation.test.ts` (its corpus census: `roleNames` joins the TSL-E313 list), `packages/front/test/fixtures/types-detached/input.ts` (`Chain<T>` becomes a generic type ALIAS so the T-CHK-02 tests keep exercising a refusing re-entry), the digest and `.reports/tsl/verify/report.json` (R3, precedent T-P6-27), `.reports/tsl/census/qadi.json` (check-step 71) and `fixtures/README.md` (provenance row, append-only).
- Acceptance:
  - acceptance 1 (amended): `fixtures/golden/tsir/manifest.json`: `flattenPermissions` TSL-E110, `flattenAll` TSL-E110, `roleNames` TSL-E313 (were TSL-E118); `Role__str` emitted in `apps__iterative-role-names.tsir.json` and `lean/TsLeanCorpus/Apps/IterativeRoleNames.lean`
  - acceptance 2: `npx vitest run packages/front/test/recursive-types.test.ts` → `wrapped` extracted, param `ref Wrapper__num`, no TSL-E118; reason in the test comment
  - acceptance 3: `~/.elan/bin/lake build TsLeanCorpus` → exit 0 (75 jobs); `node scripts/check-lean-axioms.mjs TsLeanCorpus` → exit 0, clean (4972 declarations, 4862 kernel-replayed); `pnpm check`: deferred to §9 step 5
  - acceptance 4: `pnpm ts-lean drt --profile pr --out .tmp/drt-repin` → PASS, 20803 cases; `pr.json` copied: one line, the `tsirHash` of `apps/iterative-role-names.ts` (no count, no rise); check-step 80 → exit 0, `107 declaration(s) held to their pinned outside counts, 0 rise(s), 0 stale module(s), 0 unpinned`; `pnpm vitest run packages/cli/test/drt-gate.test.ts` → exit 0, 43 passed
- Regenerated artifacts (order TSIR goldens → Lean corpus → digest): only `apps/iterative-role-names.ts` moves. Digest claims part (`jq '{verdict, steps, summary, register, theorems}'`, main vs branch): `summary.declarations` 352 → 353, `extracted`/`translated`/`built` 277 → 278 (the type declaration `Role__str`); verdict, steps, register, theorems (583 PROVEN) unchanged. TSL-C3 printed by verify: 192/311 (61.74 %). A second digest run after the last code change is byte-identical. qadi census (`node --experimental-strip-types scripts/tsl-census.mjs`): 58/986 extracted, 673 refused, unchanged; 5 refusals move off TSL-E118: `AuthSubject.ts#fromRoles` → E106, `Role.ts#flattenPermissions` → E110, `#permissionProvenance` → E116, `#flattenAll` → E110, `#roleNames` → E313 (E118 15 → 10). Generality census: check-step 88 exit 0 (unchanged).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (645 tasks valid, stale-tracker warning only, by design on a branch); `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 51 byte-identical; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 138 byte-identical; `npx vitest run tests/vitest-projects.test.ts` → 7 passed (the new test file reaches no child process).
- Pre-review gate: `npx vitest run packages/front` → 125 files, 7802 passed; `npx vitest run packages/cli` (the digest is under packages/cli) → 31 files, 878 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` one at a time → exit 0 for 71-census-freshness (after regenerating qadi.json; it failed before with `Role.ts`/`AuthSubject.ts` code moves), 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 77-regeneration, 79-source-maps, 88-census-generality-fresh, 90-report-claims; 80-drt-pr as above.
- Implementer mutations (`types.ts`, each run against `generic-recursive-interfaces.test.ts`, plus `recursive-types`/`types-detached` where named):
  - re-entry named branch removed → killed (`maps a self-recursive generic at its default argument …`, 3 more)
  - polymorphic check removed → killed (`refuses polymorphic recursion (Nest<number> …)`)
  - `properlyContains` always false → killed (same); its recursion removed → killed (`… growth is nested in the argument (Deep<number> …)`)
  - outer symbol comparison inverted → killed (`refuses polymorphic recursion …`)
  - declared-name collision check removed → killed (`refuses an instantiation whose name a declaration of the module spells …`); existing-different record accepted → killed (same test, `otherItem`)
  - positivity check removed → killed (`still refuses a generic recursion through a Map value (TSL-E109)`)
  - `expandingInstances` not cleaned in `finally` → killed (`maps a recursive generic at an array argument … as a closing instantiation`)
  - primary-declaration kind check removed → killed (`keeps the T-P0-29 refusal … a class merge`)
  - survivors, justified equivalent: (a) the `instances` cache hit removed: a second mapping re-expands the same instantiation, re-enters, and `genericInstanceDeclaration` finds the same record at the same id and returns it (a cost cache only); (b) `recursiveInstances` not cleaned: on success the entry is never read again (the `instances` hit comes first), on a refusal the statement rollback restores the journal, and a re-read would yield the same deterministic id; (c) `!isGenericDeclaration` removed: a non-generic interface has no type arguments (`typeArgumentsOf` undefined), so the next guard returns `undefined` as before (`linkValue` test keeps TSL-E118); (d) `args === undefined` guard removed: a generic interface's instance is always a type reference with arguments (the `isGenericDeclaration` guard came first), and the guard is the type narrowing `args: readonly CheckerType[]` needs.
- Evidence: none new (`.reports/tsl/census/qadi.json`, the digest and the DRT pin are the regenerated records).
- Open: T-P0-74, T-P0-75 (filed, plan commit f5979031); T-P2-24 waits on them. `pnpm check` is the reviewer's (§9 step 5 / train). No tracker edited on the branch.

### 2026-12-11T15:30Z · wf43-rev-T-P0-31 · review → in-progress (changes requested)
- Reviewed 11cad531 against `main` f5979031. §9 step 1: every changed path is in `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deviations 1 (acceptance 1 amended, T-P0-74/T-P0-75 filed), 2 (`Role__str` spelling), 3 (E118 with a "polymorphic recursion" message) and 4 (touches amendments) are accepted on their own merits; the finding below is independent of them.
- Re-run: `npx vitest run packages/front/test/generic-recursive-interfaces.test.ts packages/front/test/recursive-types.test.ts packages/front/test/types-detached.test.ts` → 3 files, 37 passed; manifest codes for `flattenPermissions`/`flattenAll`/`roleNames` → TSL-E110/E110/E313 (matches amended acceptance 1); `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0.
- Reviewer mutations (`types.ts`, all killed by generic-recursive-interfaces.test.ts): `properlyContains` depth bound 16 → 0 (killed: Deep test); E109 path keeps the declaration (no `decls.delete`) (killed: MapTree test); `outerIds` emptied (killed: Nest and Deep tests); existing-record comparison forced true (killed: TSL-E108 test).
- Findings:
  - [ ] **Cross-module use of a recursive generic instantiation gives ill-typed Lean (and E512 refusals).** `genericInstanceId` homes the declaration in the module being MAPPED (`ctx.sourceFile`), not in the generic's declaring module, so the same instantiation gets one distinct declaration per using module (`t:a.ts#Chain__num` and `t:b.ts#Chain__num`), and values flowing across the module boundary change type. Reproducer (worktree `.tmp/probe1`, `tsconfig` of the new fixture with `files: [a.ts, b.ts]`): `b.ts`: `export interface Chain<T> { readonly value: T; readonly next: Chain<T> | undefined }`, `export const head = (c: Chain<number>): number => c.value`, `export const mk = (n: number): Chain<number> => ({ value: n, next: undefined })`; `a.ts`: `import { head, mk, type Chain } from "./b.ts"`, `useHead = (c: Chain<number>) => head(c)`, `roundtrip = (n: number) => head(mk(n))`, `passThrough = (n: number): Chain<number> => mk(n)`. `ts-lean extract` extracts all three a.ts functions; `ts-lean translate` refuses `useHead` and `roundtrip` (TSL-E512 `Chain__num → Chain__num has no conversion`) and EMITS `passThrough`, whose Lean does not typecheck: `lean` on `ProbeOne/A.lean` → `error: Type mismatch mk_1 has type B.Record_Chain__num but is expected to have type Record_Chain__num`. Before this change all of these were refused TSL-E118 at the front end; now the front end emits TSIR the translator turns into an ill-typed term (the translator's contract, `convert.ts`: "never an ill-typed term"). The corpus does not hit it today (only `apps/iterative-role-names.ts` uses `Role`), so the corpus build is green, but any project that exports a recursive generic does. Fix (either): (a) give the instantiation one home, the generic's declaring module (`t:<declaring file>#Chain__num`, emitted by that module or by a shared module every user imports), so every module refers to the same declaration; this also removes the `otherItem` TSL-E108 collision, which only exists because two generics' instantiations are homed in one module; or (b) as a minimal step, refuse (registered code, message naming the reason) an instantiation whose generic is declared in a module other than `ctx.sourceFile`, keeping the T-P0-29 refusal there. Add a cross-module fixture (generic in one module, a function taking and one returning the instantiation, called from another module) with a test that either the declaration ids agree across modules or the cross-module mention is refused, and an end-to-end check that the translated Lean of such a fixture builds (or the TSIR has no cross-module ref mismatch).
- Not run (bounce before step 5): rebase, R4, pre-merge gate, full `pnpm check`.
- baseline-only: n/a (no full run). Verdict: changes requested.
