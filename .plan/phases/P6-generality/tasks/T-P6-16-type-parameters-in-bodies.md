---
id: T-P6-16
title: "A type parameter inside a type body maps through the instantiation's binding; an unbound one is refused at the use, naming the parameter and its generic"
phase: P6
lane: front
status: done
owner: wf90-impl-T-P6-16
claimed_at: 2026-12-16T05:24:10Z
size: S
priority: normal
depends_on: [T-P6-02, T-P6-13, T-P6-15]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/type-parameters-in-bodies.test.ts"
  - "packages/front/test/fixtures/type-parameters-in-bodies/**"
  - ".reports/tsl/census/generality/**"
  - "fixtures/README.md"
  - "packages/front/test/lower-panic.test.ts"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: null
---

# T-P6-16 — A type parameter inside a type body maps through the instantiation's binding; an unbound one is refused at the use

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md), [T-P6-13](T-P6-13-generic-type-declarations.md)
> **Filed by:** T-P6-02, generality census construct gap **#10** — `TSL-E111` *unresolved substitution or type parameter*: 10 declarations in 1 library (zod 10) (`.reports/tsl/census/generality/report.md`, `census.json` `gaps[]`).

## Goal

TSL-E111 ("unresolved substitution or type parameter") fires when the type mapper meets a type parameter with no entry in `typeBindings`. In zod every row is a type parameter inside the body of a generic type alias (`OK<T> = { status: "valid"; value: T }`, `DIRTY<T>`, `SafeParseSuccess<Output>`, `Refinement<T>`, `Effect<T>`, `typeToFlattenedError<T, U>`) reached through a field or a union member. After T-P6-13 binds the parameters of an instantiated body, what remains is a parameter that is genuinely unbound at its use; it is refused there, and the detail names the parameter and the generic it belongs to, instead of the generic "unresolved substitution or type parameter".

## Why

The tenth construct gap, 10 declarations, and a checker type shape (ADR-EL-001 §Decision). The census shows it only in zod, the corpus's one checked TypeScript library with types of its own. The refusal names no parameter today, so a user cannot tell which binding is missing.

Census rows (first example per library, `census.json` → `gaps[].examples`):

- `zod@ca42965` `t:src/ZodError.ts#inferFlattenedErrors`: This type parameter is not instantiated: unresolved substitution or type parameter

## Read first

- [the generality census report](../../../../.reports/tsl/census/generality/report.md) and `census.json` (T-P6-02), the group's rows
- [T-P6-13](T-P6-13-generic-type-declarations.md) (instantiation, `typeBindings`)
- `packages/front/src/types.ts` (the `substitution`/`typeParameter` facts and the TSL-E111 site)
- [ADR-EL-001](../../../../spec/decisions/001-grow-by-constructs-not-idioms.md): the fix is the construct, for every program; no library-shaped recognizer (the `check-front-hygiene` idiom-name ban applies)

## Deliverables

- substitution types and type parameters inside instantiated bodies map through the bindings (a substitution type maps through its base after binding)
- a located refusal naming the unbound parameter and its generic
- tests

## Instructions

1. First re-run the census on `main` after T-P6-13 and record this group's remaining rows; that is the scope. If the group is empty, the task closes with that evidence and the regression tests of step 3.
2. A substitution type (the checker's form for a constrained type parameter in a conditional branch) maps through its binding, never through its constraint.
3. Tests: a type parameter in a field, in a union member and in a function-type parameter of an instantiated alias maps to the argument; an unbound one refuses with TSL-E111 whose detail names `T` and the generic.

## Acceptance criteria

- [x] tests: the cases of Instruction 3 — `pnpm vitest run packages/front/test/<the type-parameter test>` → exit 0
- [x] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the group's declaration count before and after, per library, and every other group that moved
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied: full gate: train wf90-train-1, exit 1 with only baseline failures (3 KNOWN-FAILURE evaluate-decision.differential) and 1 load flake (tests/mutation-gate.test.ts exit-scope timeout, green alone), baseline-only.
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- Mapping a type parameter to its constraint is unsound (it silently widens the type): refuse instead.

## Out of scope

- Higher-rank type parameters (a generic function type as a field)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/type-parameters-in-bodies.test.ts`, `packages/front/test/fixtures/type-parameters-in-bodies/**`, `packages/front/test/types.test.ts`

### 2026-12-15T21:48Z · orchestrator (plan editor, D-19) · todo → todo (re-filed, D-19)
- Re-filed by [D-19](../../../../.tasks/decisions/D-19-touch-granularity-and-hubs.md) (owner-delegated panel, 2026-12-15: file-granular touches and shared hubs): `touches` set to the file-granular list of PROTOCOL §5.1; `depends_on` += T-P6-15 (§8.1 rule 3: same-function overlap, ordered, not shared). Reason (judge): Drops the shared `types.test.ts`. Add `depends_on` T-P6-15: substitution types are the checker's form inside the conditional branches that T-P6-15 starts mapping, so both change the same mapper path.

### 2026-12-16T07:15Z · wf90-impl-T-P6-16 · todo → claimed → in-progress → review
- Claim: `plan(claim)` 5102310e1 (hub `packages/front/src/types.ts` shared 1/2: no other active holder; T-P6-47 is `todo`). Plan commits on `main` under the §5 lock: d2234d37a `touches +fixtures/README.md` (provenance row, §8 append-only); ca7ddcad5 `touches +packages/front/test/lower-panic.test.ts` (the T-CHK-04 sweep fails on any new adapter read of `types.ts` that no fixture reaches; free at amendment time); eb5ceed8b files **T-P6-65** (below). No `estimate miss` (no `src` file added).
- Instruction 1 (scope): the committed census on `main` 6b759d860 has **0** TSL-E111 rows (`grep -c E111 .reports/tsl/census/generality/census.json` → 0): T-P6-13 emptied the group (zod 10 → 0; std-semver 0 → 0; tempo 0 → 0). Re-run on the branch: `node scripts/tsl-census.mjs --corpus generality` → exit 0, `git status` clean (byte-identical census.json, report.md, retired.md); group count per library after: std-semver 0, tempo 0, zod 0; **no other group moved**. TSL-C3 unchanged at 12.95 % (68/525); H-15 untouched.
- Did (`packages/front/src/types.ts`): the TSL-E111 refusal's detail names the unbound type parameter and the generic it belongs to (`unboundTypeParameterDetail`, `TYPE_PARAMETER_OWNERS`): `type parameter \`U\` of method \`map\``, `of function \`identity\``, an anonymous generic quoted (`of function type \`<T>(a: T) => T\``), cut at 80 characters with `…`; replacing the old "unresolved substitution or type parameter". Instruction 2: a substitution type (`NoInfer<T>`) has no symbol, so it never matched a binding and still does not; it is refused TSL-E111 naming it (`substitution type \`NoInfer<T>\` is not mapped: …`) and is never mapped through its constraint (Pitfall). Reading its base needs `CheckerAdapter.substitutionBase` in `packages/front/src/tsapi.ts`, held by T-P2-160 (claimed) → **filed T-P6-65** (depends on T-P6-16, T-P2-160; also `mono.ts`: a generic function with a `NoInfer<T>` parameter gets no instance, TSL-E122, measured in a probe). A type parameter inside an instantiated body already mapped through the binding (T-P6-13 instantiations, instance bindings): the tests pin it.
- Tests: `packages/front/test/type-parameters-in-bodies.test.ts` (9) over `fixtures/type-parameters-in-bodies/` (`input.ts`: a parameter in a field `Ok<number>`, a union member `Outcome<string>`, a function-type parameter `Handler<boolean>`, a conditional's branch `Picked<"a">`, an instance body `wrap__num`, the substitution `keep__lit(3)`; `unbound.ts`: function type, interface method, class method, function / arrow / function expression through `typeof`, the cut quote). `lower-panic.test.ts`: fixture `type-parameters-in-bodies` added to `FIXTURES`, `SWEEP` += `panic-packages: primaryDeclaration, parentOf, nodeText` and `type-parameters-in-bodies: typeText`. `fixtures/README.md`: provenance row.
- Acceptance:
  - `npx vitest run packages/front/test/type-parameters-in-bodies.test.ts` → exit 0, 9 passed
  - `node scripts/tsl-census.mjs --corpus generality` → exit 0, no diff; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 88-census-generality-fresh` (`--check`) → exit 0, all steps passed
  - `pnpm check` exits 0: deferred to §9 step 5 (§7 amended 2026-12-01; no §7 exception (a)/(b) path in the diff)
- Pre-review gate (§7), each on HEAD 7b0712b44:
  - `npx vitest run packages/front` → exit 0, 157 files, 8629 passed (load 31.9 at start)
  - `npx vitest run packages/front/test/lower-panic.test.ts` → exit 0, 340 passed (run at d361a4efc; the later commit changes only a call's argument and a comment, and the whole-package run above includes it)
  - `npx vitest run tests/vitest-projects.test.ts` → exit 0, 7 passed (the new test file reaches no child-process API: not spawning)
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → exit 0; `--step 71-tsir-determinism` → exit 0; `--step 72-tsir-goldens` → exit 0; `--step 88-census-generality-fresh` → exit 0
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (735 tasks valid, 30 warnings, none new for T-P6-16 beyond the known census-glob overlap with T-P0-77, a regenerated artifact); `node scripts/check-plan.mjs --touches-diff T-P6-16` → exit 0 (8 paths, all inside its touches on `main`).
- Implementer mutations (`packages/front/src/types.ts`, each applied alone, `npx vitest run packages/front/test/type-parameters-in-bodies.test.ts`):
  - substitution branch removed (`if (symbol === undefined)` → never) → killed by "a substitution type is refused TSL-E111 naming it, never mapped through its constraint"
  - owner-name branch removed → killed by "an unbound type parameter of a generic method …" and "each generic form names …"
  - truncation removed → killed by "each generic form names …" (`applyMany`)
  - whitespace collapse removed → killed by "each generic form names …" (`fexpr`)
  - each `TYPE_PARAMETER_OWNERS` row removed (FunctionDeclaration, FunctionExpression, ArrowFunction, MethodDeclaration, MethodSignature, FunctionType: 6 mutants) → all killed ("each generic form names …", "… generic method …", "… generic function type …")
  - the old detail restored → killed by three tests
  - `facts.has("substitution") ? undefined : typeSymbol` → `typeSymbol`: survived, equivalent (the TS 7 checker gives a substitution type no symbol), so the ternary was removed (7b0712b44)
  - `kind === undefined` guard removed: survives; equivalent on every reachable input: a parameter whose owner is outside the table never reaches the TSL-E111 site unbound. Probed: a generic class `Cell<T>` (TSL-E122/E107 first), polymorphic `this` (`Chain`, TSL-E109), a call signature (`Poly`, TSL-E230), a constructor type (TSL-E107), a generic interface's own `T` (bound at each instantiation, T-P6-13; `Shelf<T>` TSL-E109); a mapped type's `K` and an `infer` are resolved by the checker or refused TSL-E106/E105 first. A future owner would still be named (`type parameter \`T\` is not bound here`), never accepted.
- Hub: `hub packages/front/src/types.ts: clean` (no co-holder branch: T-P6-47 is `todo`; nothing to `git merge-tree` against).
- Spec: none changed (no CCR). Lean: none changed. No `pnpm check` run by the implementer (§7).
- Open: T-P6-65 (substitution base through the adapter, and the monomorphizer's inference through a substitution). Seen in passing, not filed: inside `wrap<T>`'s body the local `const out: Ok<T>` maps to a structural record `RecordStatusValue-…` while the instance's result is `Ok__num` (same fields; extracted, Lean typing not checked here).


### 2026-12-16T07:40Z · wf90-rev-T-P6-16 · review → in-progress (changes requested)
- Reviewed HEAD b1b86f416 (not rebased; no full gate run, outcome is not approve). §9 step 1: diff inside touches (`node scripts/check-plan.mjs --touches-diff T-P6-16` → exit 0, 8 paths); tracker diff empty; hub `packages/front/src/types.ts` has no co-holder on `main` a932370a7 (only local additions: a new const, a new function, one changed call argument). Deviation (Instruction 2 delivered as a refusal, the base read filed as T-P6-65 because T-P2-160 holds `tsapi.ts`): accepted. Instruction 1 found the group empty, so the task closes on the Instruction 3 tests, and §6 step 3(c) allows a follow-up task in that case.
- Acceptance re-run: `npx vitest run packages/front/test/type-parameters-in-bodies.test.ts` → exit 0, 9 passed; `node scripts/tsl-census.mjs --corpus generality` → exit 0, no diff (census.json has 0 TSL-E111 rows); `--check` → exit 0; `npx vitest run packages/front/test/lower-panic.test.ts` → exit 0, 340 passed (load 24.0).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (735 valid, 30 warnings).
- Reviewer mutations (each applied alone; `type-parameters-in-bodies.test.ts`): OWNER_TEXT_LIMIT 80→79 killed; drop `…` killed; MethodDeclaration labelled "function" killed; owner name through nodeText killed; owner = the declaration itself killed; binding lookup removed killed; test `e111` filter without the file killed; `>` → `>=` at the cut **survived** (boundary); `.trim()` removed survived (equivalent: nodeText has no surrounding whitespace); substitution mapped through `baseConstraint` survived (equivalent: the adapter gives a substitution no base constraint, so it still refuses); **an unbound type parameter mapped through `baseConstraint` survived** (M6, below).
- Findings:
  - [ ] **F1 (the task's pitfall has no test).** Mutant M6 adds `{ const c = certain(() => adapter.baseConstraint(type)); if (c !== undefined) return mapType(ctx, c, at, depth + 1) }` after `if (bound !== undefined) return bound` in `mapType`'s substitution/typeParameter branch. That is exactly the unsound widening the Pitfall forbids, and it survives `type-parameters-in-bodies.test.ts`, `generic-type-declarations`, `overloaded-function-types`, `types` and `conditional-types` (87 passed). It survives because every type parameter in the fixture is unconstrained, so its constraint maps to nothing. A throwaway probe added `export function applyStr(f: <T extends string>(a: T) => T): number { return 8 }` to `unbound.ts`. Under M6 the outcome is `extracted []`: `T` is widened to `str`. Unmutated, it is `refused [TSL-E111]` with "type parameter `T` of function type `<T extends string>(a: T) => T` is not bound here". Fix: add a constrained unbound type parameter (for example `applyStr`), and a constrained substitution (`keepStr<T extends string>` with `NoInfer<T>`), to the fixture. Assert they refuse TSL-E111 and name the parameter. Show M6 killed in the handoff. The test title "never mapped through its constraint" claims this guard, but no test checks it today.
  - [ ] **F2 (detached doc comment in the hub).** `TYPE_PARAMETER_OWNERS`, `OWNER_TEXT_LIMIT` and `unboundTypeParameterDetail` were inserted between `mapConditional`'s JSDoc ("A conditional type the checker left deferred (T-P6-15 …") and `function mapConditional`. That JSDoc now sits on nothing: two doc blocks run back to back before `TYPE_PARAMETER_OWNERS`. Move the new declarations above that JSDoc, or below `mapConditional`.
  - [ ] **F3 (nit, boundary).** `source.length > OWNER_TEXT_LIMIT` → `>=` survives: no quote is exactly 80 characters long. Either add a quote of exactly 80 characters that is not cut, or record the mutant as accepted in the handoff.
- baseline-only: n/a (no full gate run). Next review: steps 1–4 on the new diff, then F1's mutation re-applied, then the pre-merge gate (train).

### 2026-12-16T06:40Z · wf90-impl-T-P6-16 · in-progress → review (reviewer findings F1–F3 fixed)
- [x] **F1** (Pitfall untested): `unbound.ts` gains `applyStr(f: <T extends string>(a: T) => T)` (a constrained unbound type parameter) and `input.ts` gains `keepStr<T extends string>` with `const kept: NoInfer<T>` and its caller `keepHi` (a constrained substitution). New test "a constrained unbound type parameter refuses TSL-E111, never widened to its constraint" asserts `applyStr` refused `[TSL-E111]` with "type parameter \`T\` of function type \`<T extends string>(a: T) => T\` is not bound here"; the substitution test now also asserts `keepStr__lit("hi")` refused `[TSL-E111]` (line 50, the substitution detail) and `keepHi` refused `[TSL-E217]`.
- [x] **F2** (detached JSDoc in the hub): `mapConditional`'s JSDoc moved back onto `function mapConditional`; `TYPE_PARAMETER_OWNERS`, `OWNER_TEXT_LIMIT` and `unboundTypeParameterDetail` now sit between `mapType` and that JSDoc. No code change (local move of a comment within the shared hub, §8.1 rule 2).
- [x] **F3** (boundary): `unbound.ts` gains `applyExact`, whose function type `<T>(first: T, second: T, third: T, fourth: T, fifth: T, last: T) => readonly T[]` is exactly 80 characters; the "each generic form" test asserts it is quoted whole (line 57).
- Mutations (each applied alone to `packages/front/src/types.ts`, restored with `cmp` against a backup; `npx vitest run packages/front/test/type-parameters-in-bodies.test.ts`):
  - M6 `{ const c = certain(() => adapter.baseConstraint(type)); if (c !== undefined) return mapType(ctx, c, at, depth + 1) }` after `if (bound !== undefined) return bound` → **killed** by "a constrained unbound type parameter refuses TSL-E111, never widened to its constraint" (1 failed, 9 passed)
  - `source.length > OWNER_TEXT_LIMIT` → `>=` → **killed** by "each generic form names its parameter and itself …" (`applyExact` cut; 1 failed, 9 passed)
  - Under M6 the substitution assertions (`keep__lit(3)`, `keepStr__lit("hi")`) still pass: the adapter gives a substitution type no base constraint even over a constrained `T extends string` (measured here), so M6 restricted to the substitution path stays equivalent, as the reviewer recorded; the constrained substitution is pinned anyway so T-P6-65's base read cannot widen it unnoticed.
- Acceptance:
  - `npx vitest run packages/front/test/type-parameters-in-bodies.test.ts` → exit 0, 10 passed
  - `pnpm check` exits 0: deferred to §9 step 5 (§7; no exception (a)/(b) path in the diff)
- Pre-review gate (§7):
  - `npx vitest run packages/front` → exit 0, 157 files, 8630 passed (includes `lower-panic.test.ts`; load 27–32 during the run)
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → exit 0; `--step 71-tsir-determinism` → exit 0; `--step 72-tsir-goldens` → exit 0; `--step 88-census-generality-fresh` → exit 0
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (735 tasks valid, 30 warnings, tracker staleness advisory on a branch); `node scripts/check-plan.mjs --touches-diff T-P6-16` → exit 0 (8 paths, all inside its touches on `main`).
- Hub: `hub packages/front/src/types.ts: clean` (still no co-holder branch). No new spawning test (the test file is unchanged in kind). Spec, Lean, census: unchanged.

### 2026-12-16T07:06Z · wf90-rev-T-P6-16 · review → review (approved (train))
- Re-review of 2110b5643 (F1–F3), rebased onto `main` e54b6fb78 → c3ec8292f (clean rebase). §9 step 1: diff inside touches (`node scripts/check-plan.mjs --touches-diff T-P6-16` → exit 0, 8 paths); tracker diff empty; F2 verified (only `mapConditional`'s JSDoc moved, no code change); F1 and F3 fixtures checked (`applyStr` at `unbound.ts:52`, `applyExact` function-type text measured at exactly 80 characters). Deviation (Instruction 2 delivered as a refusal, base read filed as T-P6-65) stays accepted.
- [x] F1 fixed · [x] F2 fixed · [x] F3 fixed.
- Acceptance re-run: `npx vitest run packages/front/test/type-parameters-in-bodies.test.ts` → exit 0, 10 passed; `node scripts/tsl-census.mjs --corpus generality` (on the rebased tree, R4) → exit 0, byte-identical (no diff; 0 TSL-E111 rows); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 88-census-generality-fresh` → exit 0.
- Reviewer mutations (each alone on `packages/front/src/types.ts`, restored and `cmp`-checked; `type-parameters-in-bodies.test.ts`): M6 (unbound parameter mapped through `baseConstraint`) → killed (1 failed); `>` → `>=` at the cut → killed; `OWNER_TEXT_LIMIT` 80 → 81 → killed; substitution branch disabled → killed; `FunctionType` owner row dropped → killed (3 failed); binding lookup disabled → killed (2 failed). Survivors: none new.
- Pre-merge gate (rebased tree c3ec8292f): `npx vitest run packages/front` → exit 0, 157 files, 8645 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → exit 0; `--step 71-tsir-determinism` → exit 0; `--step 72-tsir-goldens` → exit 0; `--step 88-census-generality-fresh` → exit 0.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (735 valid, 27 warnings; tracker staleness advisory on a branch).
- R4: the only listed regenerated artifact (`.reports/tsl/census/generality/**`) regenerated byte-identical; no commit needed. No digest in touches.
- Hub: `hub packages/front/src/types.ts: clean` with co-holder T-P6-47 (`git merge-tree --write-tree --name-only tsl/T-P6-47-imported-class-types HEAD`: `types.ts` auto-merges; the only conflict is `fixtures/README.md`, a §8 append-only file the train resolves).
- Full gate: not run (merge train §9.1; no solo exception: no §7 (a)/(b) path, not an exit task, priority normal). baseline-only: n/a (train runs the full gate).
- train: ready

### 2026-12-16T08:25Z · wf90-train-1 · review → done
- Train wf90-train-1 (§9.1), carrying T-P2-140, T-P6-16 in that order; boarded at main cc6a8b822. Position 2 (top), rebased onto T-P2-140 without conflict.
- R4 on the stack top (9b64d2ca8): TSIR goldens, Lean corpus and the generality census regenerated byte-identical (no commit); the digest is checked by the full gate.
- full gate: train wf90-train-1, `pnpm check` on 9b64d2ca8 → exit 1; vitest 4 failed | 16829 passed of 16833: the 3 known `evaluate-decision.differential` KNOWN-FAILURE baseline, plus `tests/mutation-gate.test.ts` "exit-scope: a whole-front attestation, …" timed out at 30 s under load (1-min 36-72 during the gate); re-run alone (`-t 'exit-scope: a whole-front attestation'`) → 1 passed in 3.3 s, load 40.28 (§11 rule 10 load flake; neither task touches its inputs). Every other step ok. Result: baseline-only.
- Main moved during the gate by plan-only commits (387532cab..843362698: task files, `.plan/mutation-jobs.json`, trackers); stack rebased onto 843362698 cleanly; §9 step 3 rule: `node scripts/check-plan.mjs` exit 0, `npx vitest run tests/mutation-runner.test.ts tests/check-plan.test.ts` 310 passed, check-step 67 exit 0.
- Flakes: 1 (above).
