---
id: T-P6-15
title: "Conditional types resolve where the checker can resolve them (at concrete instantiations); a deferred conditional is refused, located, with its check type named"
phase: P6
lane: front
status: done
owner: wf85-impl-T-P6-15
claimed_at: 2026-12-15T21:54Z
size: M
priority: normal
depends_on: [T-P6-02, T-P6-13]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/conditional-types.test.ts"
  - "packages/front/test/fixtures/conditional-types/**"
  - ".reports/tsl/census/generality/**"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: null
---

# T-P6-15 — Conditional types resolve where the checker can resolve them; a deferred conditional is refused, located, with its check type named

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md), [T-P6-13](T-P6-13-generic-type-declarations.md)
> **Filed by:** T-P6-02, generality census construct gap **#7** — `TSL-E105` *unresolved conditional type*: 20 declarations in 1 library (zod 20) (`.reports/tsl/census/generality/report.md`, `census.json` `gaps[]`).

## Goal

The type mapper refuses every type the checker flags `conditional` (`packages/front/src/types.ts`, "unresolved conditional type"). A conditional type whose check type is concrete is not deferred: the checker resolves it to a branch. After T-P6-13 instantiates generic type declarations, the mapper asks the checker for the instantiated (resolved) type and maps the branch; only a conditional that stays deferred (its check type is still a type parameter) is refused, with a detail naming the check type and the declaration it sits in.

## Why

The seventh construct gap, 20 declarations, and a checker type shape (ADR-EL-001 §Decision). The census shows it only in zod, the corpus's one checked TypeScript library with types of its own. Every row is a generic type alias whose body is conditional on its own type parameter (`allKeys<T> = T extends any ? keyof T : never`, `deoptional<T>`, `AssertArray<T>`, `typecast<A, T>`, `MakeReadonly<T>`): it is deferred only because it is uninstantiated, which is why this task waits on T-P6-13.

Census rows (first example per library, `census.json` → `gaps[].examples`):

- `zod@ca42965` `t:src/ZodError.ts#allKeys`: This conditional type does not resolve to a supported shape: unresolved conditional type

## Read first

- [the generality census report](../../../../.reports/tsl/census/generality/report.md) and `census.json` (T-P6-02), the group's rows
- [T-P6-13](T-P6-13-generic-type-declarations.md) (instantiation, `typeBindings`)
- `packages/front/src/types.ts` (the `conditional` fact and the TSL-E105 site; how the checker adapter resolves an instantiated type)
- [ADR-EL-001](../../../../spec/decisions/001-grow-by-constructs-not-idioms.md): the fix is the construct, for every program; no library-shaped recognizer (the `check-front-hygiene` idiom-name ban applies)

## Deliverables

- resolution of conditional types at concrete instantiations through the checker adapter
- a located refusal for a deferred conditional, naming its check type
- tests

## Instructions

1. First re-run the census on `main` after T-P6-13 and record this group's remaining rows; that is the scope. If the group is empty, the task closes with that evidence and the regression tests of step 3.
2. Map a conditional type through the checker's resolved type at the instantiation; distributive conditionals over a union resolve member by member, as the checker does. Never evaluate a conditional in the front end.
3. Tests: a conditional over a concrete type maps to its branch; a distributive conditional over a union maps member-wise; a conditional deferred on a type parameter refuses with TSL-E105 naming the parameter.
4. `infer` in the extends clause resolves through the checker too; when the checker leaves it deferred, refuse.

## Acceptance criteria

- [x] tests: the three cases of Instruction 3 — `pnpm vitest run packages/front/test/<the conditional-type test>` → exit 0
- [x] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the group's declaration count before and after, per library, and every other group that moved
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- A conditional that resolves to `never` still maps to `never` (TSL-E116 today): do not hide it.
- Depth: resolving a recursive conditional (`recursiveZodFormattedError<T>`) must stay under the existing depth bound and refuse beyond it.

## Out of scope

- Mapped and indexed-access types (the census's lower-ranked TSL-E106 and TSL-E116 groups)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/conditional-types.test.ts`, `packages/front/test/fixtures/conditional-types/**`, `packages/front/test/types.test.ts`

### 2026-12-15T21:48Z · orchestrator (plan editor, D-19) · todo → todo (re-filed, D-19)
- Re-filed by [D-19](../../../../.tasks/decisions/D-19-touch-granularity-and-hubs.md) (owner-delegated panel, 2026-12-15: file-granular touches and shared hubs): `touches` set to the file-granular list of PROTOCOL §5.1. Reason (judge): Drops the shared `types.test.ts`: new rows go in `conditional-types.test.ts`, and a row that moves becomes a §6.3 amendment. This also avoids T-P0-46's branch-held `types.test.ts`. It can be the second shared holder of the `types.ts` hub beside T-P0-46.

### 2026-12-15T21:56Z · wf85-impl-T-P6-15 · claimed (plan amendment, PROTOCOL §6.3)
- touches += `packages/front/src/lower/module.ts` (a generic function instance's conditional parameter and result types resolve through the checker's resolved signature at the instance's call sites: the only place the checker instantiates them; census row tempo `guessPattern__ref(…)`), `packages/front/src/tsapi.ts` (adapter read of a conditional's check type, to name it in the TSL-E105 refusal), `packages/front/test/lower-panic.test.ts` (the panic sweep's source scan: the new contained reads are listed or reached), `fixtures/README.md` (append-only provenance row for `packages/front/test/fixtures/conditional-types/**`). No active task holds any of them (checked under the lock).

### 2026-12-16T00:40Z · wf85-impl-T-P6-15 · in-progress → review
- Tree: branch `tsl/T-P6-15-conditional-types`, worktree `../tsl-T-P6-15`, on `main` 44248e40a (claim 7e5b67d6a, touches amendment 44248e40a: +`lower/module.ts`, +`tsapi.ts`, +`lower-panic.test.ts`, +`fixtures/README.md`, §6.3, before any edit). Hub: `packages/front/src/types.ts` shared 2/2 with T-P0-46; local additions only (a new `mapConditional` and `checkTypeText`, one new optional `TypeMapContext` field, the `conditional` branch of `mapType` now calls `mapConditional`), no rename, move or signature change.
- Scope (Instruction 1): the census on `main` after T-P6-13 holds the group with **1** row, not 20: zod 0 (T-P6-13's uninstantiated generic aliases no longer reach the mapper), tempo 1 (`v:src/parts.ts#guessPattern__ref(…)`: the parameter `hour: T extends "hour" ? 12 | 24 : undefined` of a monomorphized generic function). That row is the scope.
- Did:
  - `types.ts`: `mapConditional`. A conditional with a concrete check type never reaches it (the checker resolves it; verified by tests: concrete, distributive, `infer`, recursive, a generic interface's conditional field). A deferred one is mapped only through `ctx.instantiateConditional` (the checker's own instantiation at the instance being lowered); otherwise TSL-E105 "unresolved conditional type[ of type alias `A`]: deferred on its check type `T`", or "…: the call sites of this instance resolve it to different types (check type `T`)". No conditional is evaluated in the front end.
  - `lower/module.ts`: `conditionalInstantiations` / `instanceConditionals`. While a monomorphized instance is lowered, each parameter and result type of the generic's declared signature is paired by type id with the type in the checker's resolved signature at each call site of that instance (`resolvedSignature`, `declaredSignature`, `parameterType`, `signatureShape(...).returnType`); a conditional resolves only when every call site answers the same type. The table is built lazily on the first conditional met, and the hook is restored after the instance.
  - `tsapi.ts`: adapter read `conditionalCheckType` (contained; the native API answers no check type for another type); query inventory updated.
  - `lower-panic.test.ts`: fixture `conditional-types` added to the sweep's targets; `SWEEP` gains the pairs it reaches (`conditional-types`: resolvedSignature, declaredSignature, the signature-shape getters, parameterType; `literal-node-text`, whose existing TSL-E105 now reads the check type: aliasSymbol, conditionalCheckType, typeText); `conditionalCheckType` added to `QUERIES` so the source scan holds it to `certain`.
  - New `packages/front/test/conditional-types.test.ts` (11 tests) and fixture `packages/front/test/fixtures/conditional-types/` (`input.ts`, `instances.ts`, `deferred.ts`); provenance row in `fixtures/README.md`.
- Acceptance:
  - `npx vitest run packages/front/test/conditional-types.test.ts` → exit 0, 11 passed (Instruction 3: concrete → branch `lit "text"`; distributive over `string | number` → the enum `other | text`; deferred on `T` → TSL-E105 naming `T`, located at `deferred.ts:16`, and the aliased form naming `Minute` and `T` at `:25`; Instruction 4: `infer` resolves at a concrete use and in an instance's parameter; the ambiguous instance `select__num` is refused).
  - `node scripts/tsl-census.mjs --corpus generality` then `--check` → exit 0; regenerated twice, byte-identical. Group TSL-E105 *unresolved conditional type*: before zod 0, tempo 1 (1 declaration); after: 0 (group gone). Moved: TSL-E115 by code 4 → 5 declarations (tempo 2 → 3, zod 2), new group *tuple with an optional member* tempo 1: the same `guessPattern__ref(…)` instance, now refused at its next construct (its result `FormatPattern`'s optional tuple member, index 2). No other group, no extracted count changed.
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 (a)/(b) path in the diff).
  - check-step 88 `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 88-census-generality-fresh` → exit 0.
- Pre-review gate (final tree bd0f4d21e + this entry): `npx vitest run packages/front` → 155 files, 8558 passed (includes `lower-panic.test.ts`, 328 tests, with the new target). `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one per command → exit 0 each: 12-fixture-types, 70-front-hygiene, 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 77-regeneration, 88-census-generality-fresh, 89-generality-proofs, 90-report-claims (load 24-80, other waves). `git status` clean after: no golden, Lean corpus or digest change (no corpus input holds a conditional type).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (724 valid; stale-tracker warning, by design on a branch). `--touches-diff` is not available yet: `git diff --name-only main...HEAD` compared by hand with `git show main:<task file>` → every path inside the touches on `main`.
- hub packages/front/src/types.ts: clean (`git merge-tree --write-tree --name-only tsl/T-P0-46-unknown-passthrough-params HEAD`, T-P0-46 at a3c1c6563: `types.ts` auto-merges; the only conflicts are the regenerated `.reports/tsl/census/generality/{census.json,report.md}`, resolved by regenerating, §8 D-11/D-14).
- Mutations (`npx vitest run packages/front/test/conditional-types.test.ts`):
  - M1 `mapConditional` ambiguous branch removed → killed ("an instance whose call sites resolve a conditional to different types is refused …")
  - M2 the resolved-still-conditional test inverted → killed (4 tests)
  - M3 instance hook ignored in `mapConditional` → killed (5 tests)
  - M4 alias name dropped from the detail → killed ("a conditional the checker leaves deferred …")
  - M6 call sites always agree → killed (the ambiguous test)
  - M7 the result pair dropped → killed ("`infer` in a parameter's conditional and a conditional result resolve at the instance")
  - M10 hook not installed in `lowerGenericInstances` → killed (5 tests)
  - M12 `conditionalCheckType` answers nothing → killed (3 tests, including the adapter test)
  - M14 the calls of every instance taken as this instance's → killed (5 tests)
  - Survivors, equivalent on every reachable input: M5 (`deferred` names the declared conditional, not the call site's resolved one): the resolved type is still conditional only for a call whose type arguments are type parameters, and the planner refuses such a call (no instance); M9 (an unanswered call skipped instead of clearing the table) and M15 (a call missing an answer counted as agreement): every call of an instance resolves to the generic's one declared signature (overload sets are refused before monomorphization, `refuseOverloadSet`; a type-correct call always has a resolved signature, and a panic throws through `certain`), so every call answers every key; M11 (the hook not restored after the instance): the table answers only the type ids of the generic's own declared-signature types, which mention its own type parameters and occur in no other declaration. Two guards first written were dropped as equivalent instead of kept: the `Conditional` flag test in `conditionalCheckType` (the native API answers `undefined` for another type with no round trip, `fetchType` on an absent handle; the adapter test pins it on a type parameter) and a conditional filter on the pairs (the mapper asks the table only for conditional types).
- Baseline-only: n/a (no full run by the implementer, §7).
- Flakes: none.
- Deviations: touches amended once on `main` (44248e40a, §6.3, before the edits): two `src` files of the same package and one shared test file; not an estimate miss (≤ 3 `src` files, one package). The panic sweep (`lower-panic.test.ts`, about 9 min) was re-run inside the whole `packages/front` suite on the final tree.
- Next: reviewer (§9 steps 1-4; train). Follow-up candidate (not filed, the census will rank it): the tempo instance's next refusal, TSL-E115 *tuple with an optional member*.

### 2026-12-16T00:35Z · wf85-rev-T-P6-15 (reviewer) · review → review (approved (train))
- Tree: branch rebased onto `main` 1541df812 (the commits since the base 44248e40a are plan-only: task files and trackers). Review head before this entry: cc37cf3e7. Train applies (§9.1): no §7 (a)/(b) path, not an exit task, priority normal.
- §9 step 1: diff read against Deliverables, Instructions 1-4, Pitfalls and Out of scope. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing. Every path of `git diff --name-only main...HEAD` is inside the touches on `main` (compared by hand with `git show main:<task file>`). Hub `packages/front/src/types.ts`: local additions only (`mapConditional`, `checkTypeText`, the type `ConditionalInstantiation`, one optional `TypeMapContext` field; the `conditional` branch of `mapType` now delegates), so no rename, move or signature change. Deviations judged against reproduced evidence. (a) Scope of 1 row: the census on `main` shows group TSL-E105 with 1 row (tempo 1, zod 0), and the branch's report removes it. (b) The amendment of `lower/module.ts`, `tsapi.ts`, `lower-panic.test.ts` and `fixtures/README.md` is on `main` (44248e40a) and predates the edits. (c) The fresh claim (the prompt-vs-repo mismatch) agrees with the plan history (claim 7e5b67d6a). (d) "Not reached" is confirmed by a throwaway probe: a conditional nested in a parameter type (`readonly (T extends … )[]`) is refused TSL-E105 naming `T`. So is a conditional written in a body cast (`as T extends "hour" ? number : string`), which the checker types apart from the declared result. Both are sound.
- §9 step 2 (acceptance, re-run): `npx vitest run packages/front/test/conditional-types.test.ts` → exit 0, 11 passed. `node scripts/tsl-census.mjs --corpus generality` → exit 0, no diff after the rebase. Then `--check` → exit 0. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 88-census-generality-fresh` → exit 0. The "`pnpm check` exits 0" line is the train's (§9.1 step 4).
- §9 step 3 (independent probes):
  - Throwaway fixture (removed after use): one aliased conditional `HourOf<T>` at two instances (`"hour"` → `num`, `"minute"` → `undef`); the body's `const again: HourOf<T>` maps per instance. Three positions share one conditional (two parameters and the result); each instance resolves all three (`lit 12` and `lit "x"`). No cross-instance cache leak.
  - Mutations, run with `npx vitest run packages/front/test/conditional-types.test.ts`:
    - R1: resolved parameter read at index 0 instead of `index` → killed (3 tests).
    - R2: the agreement result ignored, so the first call site always resolves → killed (the ambiguous test).
    - R6: `conditionalCheckType` reads another handle → killed (3 tests, including the adapter test).
    - R7: instance filter inverted (other instances' calls) → killed (5).
    - R11: check-type text always unreadable → killed (2).
    - R12: formal and actual swapped in the pair table → killed (5).
    - R14: the ambiguous branch in `mapConditional` disabled → killed (1).
    - R13 (test/fixture mutation): `selectHigh` no longer calls `select`, so the instance has one call site → killed (the ambiguous test). The test therefore depends on the second call site.
    - Survivor R3: `depth + 1` → `depth` on the resolved re-map. Equivalent on every reachable input: the re-mapped type is non-conditional by the guard just before it, so it cannot loop back through `mapConditional`. Any recursion below it is still bounded by the ordinary depth increments.
- §9 step 4 (cheap gates): `pnpm typecheck:packages` → exit 0. `node scripts/check-front-hygiene.mjs` → exit 0. `node scripts/check-plan.mjs` → exit 0 (the stale-tracker warning is by design on a branch).
- Pre-merge gate on the rebased tree: `npx vitest run packages/front` → 155 files, 8558 passed. Each step run as `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one command per step, each exit 0: 12-fixture-types, 70-front-hygiene, 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 88-census-generality-fresh. `git status` is clean afterwards.
- R4: the listed regenerated artifact `.reports/tsl/census/generality/**` was regenerated after the rebase and is byte-identical. No golden, Lean corpus or digest is listed or changed.
- hub packages/front/src/types.ts: clean. `git merge-tree --write-tree --name-only tsl/T-P0-46-unknown-passthrough-params tsl/T-P6-15-conditional-types` (T-P0-46 at a3c1c6563) auto-merges `types.ts`. The only conflicts are the regenerated `.reports/tsl/census/generality/{census.json,report.md}`, which whichever lands second resolves by regenerating (§8.1 rule 4; T-P0-46 is not train-ready).
- Load during the gates: 1-minute 24-50 (other waves). No flakes. Baseline-only: n/a (no full run; the train runs it).
- Verdict: approved (train)
train: ready

### 2026-12-16T05:21Z · wf85-train-1 (merge train §9.1) · review → done
- Train wf85-train-1 carried T-P6-15, T-P2-139 (in that order).
- Rebase onto `main` 72023989a: the only stop was the regenerated `.reports/tsl/census/generality/{census.json,report.md}` (§8 regenerated class, R5: never hand-merged). Resolved by its generator: `node scripts/tsl-census.mjs --corpus generality` on the rebased T-P6-15 tree, committed as d29eb3124 ("T-P6-15: train wf85-train-1 regenerates the generality census after rebase …"): TSL-C3 68/525 = 12.95 % (main 66/525 = 12.57 %); the group TSL-E105 is gone and TSL-E115 *tuple with an optional member* appears, as the reviewer's handoff predicts. Re-run on the stack top (after T-P2-139): byte-identical.
- R4: no TSIR golden, Lean corpus or digest is listed by a carried task; check-steps 72/74/75 and `packages/cli/test/verify.test.ts` passed in the full gate.
- full gate: train wf85-train-1, `pnpm check` exit 0 (run-check: all steps passed) on the stack top 4da436b4e = main 72023989a + T-P6-15 + T-P2-139; the only failing tests are the 3 KNOWN-FAILURE `tests/differential/evaluate-decision.differential.test.ts` tests (baseline-only, listed as KNOWN-FAILURE by the run); 1-minute load 8-18 during the gate. `main` moved during the gate by one plan-only commit d9cbc1d49 (the T-P0-77 task file); the stack was rebased onto it (tree diff against the gated top: that file only) and `node scripts/check-plan.mjs` re-run, exit 0 (§9.1 step 6, §9 step 3 rule).
- `pnpm check` exits 0 ticked from that run. Status: done.
