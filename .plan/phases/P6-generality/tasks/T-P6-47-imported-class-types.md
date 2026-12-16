---
id: T-P6-47
title: "A class type used from another module maps to the class lowering's verdict (its record, or TSL-E107 naming the lowering's code), never to its instance type's structure"
phase: P6
lane: front
status: done
owner: wf88-impl-T-P6-47
claimed_at: 2026-12-16T06:28:04Z
size: M
priority: normal
depends_on: [T-P6-05]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/imported-class-types.test.ts"
  - "packages/front/test/fixtures/imported-class-types/**"
  - ".reports/tsl/census/generality/**"
  - "fixtures/README.md"
  - ".reports/tsl/census/qadi.json"
  - "packages/front/test/class-member-kinds.test.ts"
  - "packages/front/test/fixtures/class-member-kinds/refusals.ts"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-012]
evidence: []
ccr: null
---

# T-P6-47 — A class type used from another module maps to the class lowering's verdict

> **Found by:** T-P6-05's implementer (wf54-impl-T-P6-05, 2026-12-13), PROTOCOL §6 step 5.

## Goal

A parameter, field or return type that names a class declared in ANOTHER module of the program maps to what the class
lowering decides for that class (`recordClassShape` in `packages/front/src/types.ts`, T-P6-05): a reference to the record
the lowering emits when it admits the class, and a TSL-E107 refusal naming the lowering's own code when it refuses it. It
never maps to a structural record of the instance type (its methods as function fields).

## Why

T-P6-05 makes the type mapper read the class lowering's verdict, but the type collection is per module
(`collectTypeDecls(types, [file])` in `packages/front/src/lower/module.ts`), so the class records and refusals it caches are
seen only in the class's own module. In another module the instance type falls through to the structural mapper, as on main
before T-P6-05. Probe on the T-P6-05 branch (two files: `p.ts` declares `class Point { readonly x!: number; sum(): number }`,
`q.ts` does `import type { Point } from "./p.ts"; export function xq(p: Point): number { return p.x }`):

- `v:src/p.ts#xp(p: Point)` → `{ k: "ref", decl: "t:src/p.ts#Point" }` (T-P6-05)
- `v:src/q.ts#xq(p: Point)` → `{ k: "ref", decl: "t:src/q.ts#RecordSumX-…" }`, a synthesized record whose field `sum` is a
  function: the method is read as an own data field of the instance, which it is not (it is on the prototype).

So a class the lowering REFUSES (heritage, a mutable field, a private member) is still extracted structurally from any other
module. Imported interfaces map structurally too (a synthesized `Record…` per module), which is sound for an interface but
not for a class (methods, private slots, identity: ADR-EL-012).

## Read first

- `packages/front/src/types.ts`: `recordClassShape`, pass 4 of `collectTypeDeclsOnce` (T-P6-05), the name-keyed lookup at
  the top of `mapType`
- `packages/front/src/lower/module.ts`: where `collectTypeDecls` is called per module; how a cross-module type id would be
  declared (a TSIR `ref` to another module's `t:` id, or a refusal)
- T-P6-05's handoff (the per-module scope of the caches)

## Deliverables

- the type mapper recognises a class declared in another program module (by the type symbol's declaration) and applies
  `recordClassShape` to it: the refusal is TSL-E107 naming the code; the admitted case maps to the record (a cross-module
  `ref` if the program model allows it, else a refusal naming why, never the structural record)
- tests: an admitted and a refused class used from another module at a parameter, a field and a return type

## Instructions

1. Test first: the two-file fixture above, plus a refused class (heritage) imported the same way.
2. In `mapType`, before the structural path, resolve the type symbol's declaration; when it is a user class of another
   module (not an Effect adapter class), decide by `recordClassShape` of that declaration.
3. Regenerate the generality census and list the groups that moved.

## Acceptance criteria

- [x] `pnpm vitest run packages/front/test/imported-class-types.test.ts` → exit 0
- [x] `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88); the handoff lists every group that moved
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1): full gate: train wf88-train-3, exit 0 with only the baseline failures (3 KNOWN-FAILURE evaluate-decision.differential), baseline-only

## Pitfalls

- A class's instance type also carries methods: a structural record of it is never the class's value (ADR-EL-012).
- Name collisions: the name-keyed caches skip enum members since T-P6-05; key a cross-module lookup by declaration, not name.

## Out of scope

- Heritage (T-P6-06), other member kinds (T-P6-09)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-16T07:40Z · wf88-impl-T-P6-47 · claimed → in-progress → review
- Did: `packages/front/src/types.ts`: `mapType` asks `importedClassType` before its name-keyed lookup. A type whose symbol is a user class of ANOTHER program module (`programClassOf`; not an Effect data class or service; not `typeof C`, which has construct signatures, read through `callableShape`) maps to the verdict of that module's own type collection: `ownerCollection` runs `collectTypeDecls(ctx, [file])` for the class's module once per program (memo per checker adapter), the same collection that module's lowering runs. Admitted (its `recordClasses` entry and its record in `decls`) → `{ k: "ref", decl: "t:<file>#<Class>" }`; refused → TSL-E107 located at the use, `class <C> of another module (<id>): <code> <detail>` (shape refusal, same wording as T-P6-05's own-module refusal), `it extends Error: …` (error class), `its module refuses its record (<code>)` (record refused in pass 5), `its module declares no record for it (an ambient or merged class …)`. An anonymous class of another module is refused TSL-E107 (no name to key a record by). Keyed by declaration: an imported `Point as P` beside a local `interface Point` maps each correctly. `recordClassOf` falls back to the imported record classes (per adapter), so a getter read through an imported class type is refused TSL-E310 as in its own module, and `new` of an imported class is the call of `<Class>.constructor` typed by its record (T-P6-09's TSL-E205 "until T-P6-47" no longer fires for it). Import cycles: a collection that meets a module whose collection is under way refuses that use ("… on an import cycle …"); every collection from there to the innermost is marked `cyclic`, and a record refusal read from a cyclic collection says so (`its record is refused (<code>) where its module's records and this module's name each other, an import cycle`) instead of blaming the class's module, which may emit the record. An owner-admitted verdict is always one the module's own lowering also makes (an owner run only adds refusals), so a `ref` never dangles. Tests: `packages/front/test/imported-class-types.test.ts` (13) over fixture `packages/front/test/fixtures/imported-class-types/` (9 modules); `class-member-kinds.test.ts` flips its pinned `importedRect` test (refused TSL-E205 "until T-P6-47" → extracted, calls `Rect.constructor`) and the comment in `fixtures/class-member-kinds/refusals.ts`; provenance row in `fixtures/README.md`. Touches amended on main (§6.3): e54b6fb78 (+fixtures/README.md), cc6a8b822 (+class-member-kinds.test.ts, +fixtures/class-member-kinds/refusals.ts), 641073298 (+.reports/tsl/census/qadi.json). Not an estimate miss (no extra src file, one package).
- Translation check (probe, not committed): the fixture program translates with `use.ts` importing `…ImportedClassTypes.Classes` and naming `Classes.Record_Point`; all six modules (Shapes, External, Classes, Use, Box, BoxUse) elaborate with `lean` 4.34.0 (exit 0 each). So the program model admits the cross-module `ref` (T-P2-55), no refusal-for-why was needed.
- Acceptance:
  - `pnpm vitest run packages/front/test/imported-class-types.test.ts` → exit 0, 13 passed
  - `node scripts/tsl-census.mjs --corpus generality` → exit 0, artifacts byte-identical (no group moved: no generality library names a class of another module at a type position); `node scripts/tsl-census.mjs --corpus generality --check` → exit 0
  - `pnpm check` exits 0: deferred to §9 step 5 (reviewer / merge train)
- Cheap gates (rebased on 641073298): `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 (front hygiene: ok); `node scripts/check-plan.mjs` exit 0 (735 tasks valid, 26 warnings, none T-P6-47's but the V9 overlap with T-P6-16 on the hub and the census); `node scripts/check-plan.mjs --touches-diff T-P6-47` exit 0 (17 paths, all inside); no tracker on the branch.
- Pre-review gate: `npx vitest run packages/front` exit 0, 157 files, 8644 tests. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`: 71-tsir-determinism 0, 72-tsir-goldens 0, 73-assumptions 0, 74-corpus-lean 0, 75-lake-corpus 0, 88-census-generality-fresh 0; 71-census-freshness 1 before the qadi regeneration (Predicate.ts stale; with main's types.ts swapped in the step passes, so the move is this change's), 0 after it. Cross-package consumers of the changed fixtures, run as well: `npx vitest run packages/translate/test/class-member-kinds.test.ts packages/translate/test/class-heritage.test.ts packages/cli/test/drt-class-member-kinds.test.ts packages/cli/test/drt-class-type-positions.test.ts packages/cli/test/drt-class-heritage.test.ts tests/check-plan.test.ts` exit 0, 6 files, 223 tests.
- Regenerated artifacts: `.reports/tsl/census/generality/**` unchanged. `.reports/tsl/census/qadi.json` changed (8b64c6aad): `packages/core/src/Predicate.ts#compileTree` TSL-E108 → TSL-E107 (its parameter `Admitted` is a class of `Admission.ts`: it was mapped structurally and refused for a digest collision, now it carries its module's verdict); totals unchanged (91/986 extracted, 565 refused), code ranking TSL-E108 137 → 136. Regenerated twice, byte-identical. TSIR goldens, Lean corpus and digest: steps 72/74/75 green, nothing regenerated.
- Hub: `hub packages/front/src/types.ts: clean` (`git merge-tree --write-tree --name-only tsl/T-P6-16-type-parameters-in-bodies HEAD` after rebasing: types.ts merges clean; the only conflict is `fixtures/README.md`, an append-only file: keep both rows). Hub edits are local: two new functions (`ownerCollection`, `importedClassType`), two new per-adapter WeakMaps and a stack, one new line in `mapType`, one `??` fallback in `recordClassOf`; no exported or dispatching symbol renamed, moved or re-signed.
- Probes (implementer mutations, each against `imported-class-types.test.ts` + `class-type-positions.test.ts` unless named): M1 no lookup in mapType → 12 tests fail; M3 own-module class through the owner path → class-type-positions `HolderOfNumber` fails; M4 no `typeof C` guard → "the class value (`typeof Point`) …"; M5 no Effect class exclusion → `adapter-effect.test.ts` 3 fail (refusals.ts#yieldError, #readMessage TSL-E401); M6 anonymous class mapped structurally → 2 fail; M8 no in-progress guard → cycle test; M9 no cyclic marking → cycle test; M10 admit without the owner's declared record → 3 fail (Keyed, cycle, Sym); M11 no error-class branch → "an error class and a class merged …"; M12 no shape-refusal branch → Counter and Tagged tests; M13 no owner record-refusal branch → 3 fail; M14 cyclic wording inverted → 3 fail; M15 no imported fallback in recordClassOf → getter test; M16 imported record class not recorded → getter test; M17 no owner memo → 13 fail (unbounded recursion on the cycle); M19 stack not popped → "a module first collected inside a collection on a cycle …". Survivors, justified: M2 (drop the `symbolFacts(...).has("class")` precheck) is equivalent: `programClassOf` returns undefined unless the primary declaration is a ClassDeclaration, whose symbol always has the Class flag; the precheck only spares two adapter reads. The `declIdOrRefusal` diagnostic return is unreachable: `programClassOf` admits only project source files, and the loader refuses a project source outside the repository root (TSL-E005, probed with a throwaway fixture: `ProjectErrors: … TSL-E005 Project source outside the repository root`). The `catch` that drops a half-built memo entry is reached only by a non-panic error out of `collectTypeDecls`, i.e. a defect (it contains `CheckerPanicError` itself). `canonicalSymbol` was dropped (a type's symbol is never an import alias; the mutation skipping it survived, so the call was a no-op).
- Baseline-only: n/a (the implementer runs no full check, §7).
- Flakes: one scratch qadi census run at load ~39 degraded `Signature.ts` (extraction-failed, no stderr detail: a worker timeout); a second run and the committed regeneration had no degraded row (load 34-37).
- Evidence: commits dca728ec1, a6196c612, 556e51d52, 8b64c6aad; base 641073298; tree 1fe05cac922962b3d08ef104976e15cacc02faf0 (before this entry).
- Deviations: 1. Touches amended three times on main (see Did), each a §6.3 plan commit; accepted. 2. An anonymous imported class is refused rather than mapped structurally (the task names no case; "never its instance type's structure" decides it); accepted.
- Open: `packages/front/src/lower/expr.ts:1096-1099` still says a class imported from another module "is mapped structurally until T-P6-47" in a comment and in its TSL-E205 message; the branch now fires only where an instance type maps to something other than the class's record, so the wording is stale (expr.ts is a shared hub outside this task's touches; a one-line follow-up for its next holder). T-P6-48 (depends on this task) asked for the same cross-module refusal; most of it is delivered here (a refused record class and an error class of another module are refused TSL-E107 naming the code), its own fixture and test under `class-type-positions/` remain.
- Next: reviewer: §9 step 5 (or the train) runs `pnpm check`; `fixtures/README.md` conflicts with T-P6-16 as an append-only file only.

### 2026-12-16T08:55Z · wf88-rev-T-P6-47 · review → in-progress (changes requested)
- Step 1 (diff vs Deliverables/Pitfalls, §7): tracker diff on the branch empty; `node scripts/check-plan.mjs --touches-diff T-P6-47` exit 0 (17 paths inside); `node scripts/check-plan.mjs` exit 0 (735 valid, 26 warnings); `node scripts/check-front-hygiene.mjs` ok. Deviations 1-3 (fresh claim, co-holder T-P6-16, three §6.3 amendments) checked on main: accepted. Deviation 4 (anonymous imported class refused): accepted.
- Step 2: `pnpm vitest run packages/front/test/imported-class-types.test.ts` exit 0, 13 passed.
- Step 3 probes (reviewer, independent): R1 drop `ownerCaches.decls.has(id)` → 3 fail (killed); R2 mark only the owner `cyclic` → 1 fail (killed); R3 drop the error-class branch → 1 fail (killed); R4 drop the `dataClassOf` exclusion → adapter-effect.test.ts 3 fail (killed); R5 drop the `serviceTable(...).byDeclaration.has(declaration)` exclusion → SURVIVES (imported-class-types, class-member-kinds, class-type-positions and all 9 Effect/service front test files: 491 passed).
- Throwaway probe at the public interface (two modules, `extractTypeValid`, fixture deleted after): `owner.ts` declares a top-level `class Point { readonly x!: number; readonly y!: number }`, a function-local `class Point { readonly label!: string }` returned by `makeLocal()`, and `namespace NS { export class Point { readonly q!: boolean } }`; `user.ts` has `passNs(p: NS.Point): NS.Point`, `passLocal(p: ReturnType<typeof makeLocal>)` and `interface Holder { readonly p: NS.Point }`. On the branch all three EXTRACT with `{ k: "ref", decl: "t:owner.ts#Point" }`, the record `{ x: num, y: num }` of an unrelated class; on main (main's types.ts swapped in) they map to the structural records `{ q: bool }` and `{ label: str }`. A silent wrong translation this change introduces.
- Findings (fix, then re-request review):
  - [ ] **Name-keyed owner lookup maps a different class to the top-level record (soundness, Pitfall "key a cross-module lookup by declaration, not name").** `importedClassType` builds `id = declIdOrRefusal(ctx, file, name, at)` from the class's NAME and admits when `ownerCaches.recordClasses.get(id)` exists, without checking that the owner's record is THIS declaration. A class nested in a function or a namespace of the other module, sharing the name of a top-level record class there, maps to that record (probe above). Fix: admit only when the owner's record was made from `declaration` itself (e.g. the declaration is a top-level statement of `file`, or compare the record's declaration/span), else refuse TSL-E107 naming why; add the namespace class and the function-local class to the fixture with tests at a parameter, a field and a return type.
  - [ ] **Survivor R5: the Effect service exclusion is untested.** Removing `serviceTable(adapter, ctx.sourceFiles).byDeclaration.has(declaration)` passes every front test run above. Add a test where a service class (`Context.Tag`) declared in one module is named by type in another and is still handled by the Effect adapter, not refused TSL-E107; or justify the guard as equivalent on every reachable input.
  - [ ] Pre-existing, not this task's to fix (file it per §6 step 5 if not already filed): the own-module name-keyed path has the same collision: in `owner.ts`, `ownNs(p: NS.Point): NS.Point` maps to `t:owner.ts#Point` on main and on the branch.
  - [ ] Open item kept: `packages/front/src/lower/expr.ts:1096-1099` "until T-P6-47" wording (outside touches; a follow-up, not blocking).
- Cheap gates: plan, touches-diff and front hygiene above green; typecheck and §9 step 5 not run (bounce).
- Verdict: changes requested.

### 2026-12-16T09:20Z · wf88-impl-T-P6-47 · in-progress → review (changes requested by wf88-rev-T-P6-47, addressed)
- Did (findings):
  - [x] **Name-keyed owner lookup (soundness).** `importedClassType` now admits a class of another module only when its declaration is a top-level statement of its module (`file.statements.some((statement) => statement === declaration)`), the only declarations the module's collection makes records of (`collectTypeDeclsOnce` gathers `file.statements`, one name per top-level class, a merged class refused). A class declared in a function or a namespace of that module, whatever its name, is refused TSL-E107 at the use: `class Point of another module is declared inside a function or a namespace there: a class record is a top-level class of its module, which this class is not`; it is never mapped to the record of the top-level class of the same name. Fixture `imported-class-types/nested.ts` (a top-level `Point {x,y}`, a `Point {label}` local to `makeLocal()`, `namespace NS { export class Point {q} }`) and `nested-use.ts`: `passTop(p: Point): Point` → `ref t:<nested.ts>#Point` (param and result); `passNs(p: NS.Point): NS.Point` and `passLocal(p: ReturnType<typeof makeLocal>): ReturnType<typeof makeLocal>` (parameter and return) and `interface HolderNs/HolderLocal { readonly p: … }` (field) refused TSL-E107 with that message; `nested-use.ts` declares no type. (Before this fix all four extracted as `ref t:owner.ts#Point`, the reviewer's probe.)
  - [x] **Survivor R5 (service exclusion).** Not equivalent: a READABLE class-form port never reaches `importedClassType` (`mapEffectType` runs first in `mapType` and refuses its instance type TSL-E403, the same identity `byIdentity` holds), but a port the checker cannot read (`class Bad extends Context.Service<Bad, 1e999>()("app/Bad") {}`) is absent from `byIdentity`, so it does reach it, and `byDeclaration.has` throws its contained `CheckerPanicError` for that declaration (T-CHK-13). With the guard the use is refused for the port's own cause, TSL-E218 ("useBad: it depends on `Bad`, which spells `1e999` …"); without it, the owner collection runs and the class is refused TSL-E107 "class Bad of another module …: TSL-E121 has heritage", a wrong cause. New program `imported-class-types/services/` (own tsconfig, so the unreadable port meets no other case): `useClock(c: Clock)` stays the adapter's TSL-E403; `useBad(b: Bad)` refused TSL-E218, not TSL-E107. Two tests.
  - [x] **Pre-existing own-module collision** filed per §6 step 5 as T-P6-66 (plan commit 843362698 on main, `depends_on: [T-P6-47]`, same function of the hub, §8.1 rule 3).
  - [ ] **Open (non-blocking, outside touches):** `packages/front/src/lower/expr.ts:1096-1099` "until T-P6-47" wording, unchanged; a one-line follow-up for the hub's next holder (as in the previous entry).
- Commits: 227280a9e (fix, fixtures, tests, provenance row), 385248a8a (identity comparison, typecheck).
- Mutations (→ killing test, `imported-class-types.test.ts`): N1 top-level check removed (`if (false)`) → 2 fail ("a class of a namespace sharing …", "a class local to a function sharing …"); R5 `|| serviceTable(...).byDeclaration.has(declaration)` removed → 1 fails ("a port the checker cannot read is refused for its own cause (TSL-E218), never TSL-E107 …"). Earlier mutations M1-M19 unaffected by this change.
- Acceptance:
  - `pnpm vitest run packages/front/test/imported-class-types.test.ts` → exit 0, 18 passed
  - `node scripts/tsl-census.mjs --corpus generality --check` via check-step 88 → exit 0 (no group moved: no generality or qadi module names a nested class of another module)
  - `pnpm check` exits 0: deferred to §9 step 5 (reviewer / merge train)
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 (front hygiene: ok); `node scripts/check-plan.mjs` exit 0 (735 valid, 26 warnings); `node scripts/check-plan.mjs --touches-diff T-P6-47` exit 0 (22 paths, all inside); no tracker on the branch.
- Pre-review gate: `npx vitest run packages/front` exit 0, 157 files, 8649 tests. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time: 71-census-freshness 0, 88-census-generality-fresh 0, 71-tsir-determinism 0, 72-tsir-goldens 0, 73-assumptions 0, 74-corpus-lean 0, 75-lake-corpus 0. The new fixtures have no consumer outside `imported-class-types.test.ts` (grep).
- Regenerated artifacts: none changed by this round (qadi and generality census fresh).
- Hub: `packages/front/src/types.ts` shared: the change is a new branch inside `importedClassType` (this task's own function); no exported symbol touched. Branch not rebased (main moved by plan commits only: 843362698 and others); the reviewer's §9 step 5 rebases.
- Load: 1-minute load 43-54 throughout (above 24; no claim or full check started, §14).
- Baseline-only: n/a (no full check, §7).
- Next: reviewer: re-run the two findings' tests and mutations, then §9 step 5 / train.

### 2026-12-16T08:48Z · wf88-rev-T-P6-47 · review (approved (train))
- Re-review after changes requested (§9 step 5 last sentence): steps 1-4 on the new diff (227280a9e, 385248a8a), the findings' tests and mutations, then the pre-merge gate on the rebased tree.
- Step 1: the fix is a new branch inside `importedClassType` (this task's own function of the shared hub `types.ts`): a class of another module is admitted only when its declaration is, by identity, a top-level statement of its module; otherwise TSL-E107 naming why. This is keyed by declaration (Pitfall 2), so a namespace or function-local class no longer maps to the top-level record of the same name. Finding 1 resolved. Finding 2: the R5 guard is kept and tested (services/ program). I accept the justification: removing the guard turns the unreadable port's own TSL-E218 into a wrong-cause TSL-E107, which I confirmed with probe P3 below. Finding 3: filed as T-P6-66 (843362698 on main, depends_on T-P6-47), accepted. Finding 4 (`lower/expr.ts:1096-1099` "until T-P6-47" wording): still open, outside touches, non-blocking; the next holder of the expr.ts hub should fix it. Provenance row updated. Tracker diff on the branch: empty. `node scripts/check-plan.mjs --touches-diff T-P6-47` exit 0. Not a solo exception (no §7 (a)/(b) path, not an exit task, priority normal), so it goes on the train.
- Step 2: `pnpm vitest run packages/front/test/imported-class-types.test.ts` → exit 0, 18 passed (before the rebase). Census acceptance: check-step 88 `88-census-generality-fresh` → exit 0 on the rebased tree.
- Step 3 (independent probes, each against `imported-class-types.test.ts`): P1 replace the identity test with "the module has any top-level class" (`statement.kind === SyntaxKind.ClassDeclaration`) → 2 fail (namespace and function-local tests), killed; P2 invert the top-level condition → 14 fail, killed; P3 drop `|| serviceTable(...).byDeclaration.has(declaration)` → 1 fails ("a port the checker cannot read is refused for its own cause (TSL-E218) …"), killed. I read the new tests: they pin the exact message at parameter/return and field, `module(NESTED_USE).types` empty, and `not.toContain("of another module")` for the bad port. Survivors: none.
- Step 5 (pre-merge gate). Rebased onto main twice. First onto 843362698 (plan commits only). Main then moved to fe0365177 (train wf90-train-1: T-P2-140 and T-P6-16, the hub co-holder of `types.ts`), so I rebased again. `types.ts` auto-merged with no conflict: `git range-diff` shows only `fixtures/README.md` changed in the rebased commits, so no hub conflict was resolved (§8.1 rule 4 n/a). The only conflicts were the `fixtures/README.md` append-only rows, resolved by keeping both: T-P6-16's row first, then T-P6-47's. Reviewer duty R4: the listed regenerated artifacts are `.reports/tsl/census/generality/**` and `.reports/tsl/census/qadi.json`. Their gates (88, 71-census-freshness) are green on the rebased tree, so nothing was regenerated. Run on fe0365177 + branch:
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-47` exit 0; tracker diff empty
  - `npx vitest run packages/front` exit 0, 158 files, 8663 tests
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time: 71-census-freshness 0, 71-tsir-determinism 0, 72-tsir-goldens 0, 73-assumptions 0, 74-corpus-lean 0, 75-lake-corpus 0, 88-census-generality-fresh 0
  - fixture consumers outside front: `npx vitest run packages/translate/test/class-member-kinds.test.ts packages/translate/test/class-heritage.test.ts packages/cli/test/drt-class-member-kinds.test.ts packages/cli/test/drt-class-type-positions.test.ts packages/cli/test/drt-class-heritage.test.ts` exit 0, 5 files, 10 tests
- Hub: `packages/front/src/types.ts` shared. Co-holder T-P6-16 is now merged (fe0365177) and the rebase onto it merged clean. Before that merge, `git merge-tree --write-tree --name-only tsl/T-P6-16-type-parameters-in-bodies HEAD` showed types.ts clean and only the append-only `fixtures/README.md` conflicting.
- Full gate: not run by the reviewer (§9.1 merge train). The "`pnpm check` exits 0" line is the train's. Baseline-only: n/a (no full run here).
- Load: 1-minute load 43-49 during the review. No full check or Stryker run was started; targeted runs only.
- Verdict: approved (train)

train: ready

### 2026-12-16T10:05Z · wf88-train-3 · review → done
- Train wf88-train-3 (§9.1), carrying T-P6-47 alone; boarded at main fe0365177 (branch head 83fa76bd7, already based on it, so the stack top is 83fa76bd7 with no rebase stop).
- R4 on the stack top: the task lists no TSIR golden, Lean corpus or digest; its regenerated artifacts (`.reports/tsl/census/generality/**`, `.reports/tsl/census/qadi.json`) are checked by the full gate (check-steps 71-census-freshness and 88 green), nothing regenerated.
- full gate: train wf88-train-3, `pnpm check` on 83fa76bd7 → exit 0 (`run-check: all steps passed`); vitest 3 failed | 16848 passed of 16851, the 3 failures being the known `tests/differential/evaluate-decision.differential.test.ts` KNOWN-FAILURE baseline; baseline-only. Load 1-min 21-48 during the gate (started at 21.5).
- Main moved during the gate by one plan-only commit (ae471efe2: T-P4-28 and T-P2-138 task files, both trackers); branch rebased onto ae471efe2 cleanly (no file of this task changed); §9 step 3 rule: `node scripts/check-plan.mjs` exit 0 (736 valid), `npx vitest run tests/check-plan.test.ts` 213 passed.
- Flakes: none.
- Open (carried from the review, non-blocking): `packages/front/src/lower/expr.ts:1096-1099` "until T-P6-47" wording, for the hub's next holder.
