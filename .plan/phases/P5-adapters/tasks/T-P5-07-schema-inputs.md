---
id: T-P5-07
title: "Effect Schema as input domains (DRT arbitraries and assumption discharge)"
phase: P5
lane: adapters
status: done
owner: wf10-impl-T-P5-07
claimed_at: "2026-11-30T05:03:35Z"
size: M
priority: normal
depends_on: [T-P5-02, T-P4-03, T-P4-05]
human_gate: null
touches:
  - "packages/drt/src/schema.ts"
  - "packages/front/src/adapters/effect.ts"
  - "packages/drt/test/schema.test.ts"
kpis: [TSL-S4]
adrs: [ADR-EL-016, ADR-EL-014]
evidence: []
---

# T-P5-07 — Effect Schema as input domains (DRT arbitraries and assumption discharge)

> **Status:** `done` · **Size:** M · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P5-02](T-P5-02-effect-adapter-front.md), [T-P4-03](../../P4-drt/tasks/T-P4-03-arbitraries.md), [T-P4-05](../../P4-drt/tasks/T-P4-05-drt-gate.md)
> **Unblocks:** [T-P5-EXIT](T-P5-EXIT-p5-exit.md)

## Goal

When a verified function's input is decoded by an Effect Schema (`Schema.decodeUnknown…`), DRT generates inputs from the schema (`effect/unstable/arbitrary`), and the report records the input-domain assumption as **discharged by validation** instead of ASSUMED.

## Why

This turns the most common Effect boundary into checked evidence rather than trust, and gives DRT realistic inputs (doc 05-B, `@effect/vitest` `it.prop`).

## Read first

- `node_modules/effect/package.json` exports (`./unstable/arbitrary`)
- `node_modules/@effect/vitest/dist/index.d.ts` (`prop`)

## Deliverables

- `schema.ts` + tests

## Instructions

1. `effect/unstable/arbitrary` is Effect's own Arbitrary (`sampleEffect`), **not** fast-check (review I13). Write a small adapter that turns it into a fast-check arbitrary (or sample K values per seed), and document it.

## Acceptance criteria

- [x] tests pass; a schema-validated corpus function shows `ASSUMED → validated` in the report (met in the DRT discharge record for the corpus function `describeRole`; the verify-report half is deviation 1, filed as T-P5-12)
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `unstable` Effect APIs can move (Effect 4 RC). Pin and wrap them.

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-11-30T06:13Z · wf10-impl-T-P5-07 · in-progress → review
- Did:
  - `packages/front/src/adapters/effect.ts` (appended, nothing existing changed): `schemaInputDomains(sourceFiles, repoRoot)` → `SchemaInputDomain[]` (`decl`, `fn`, `param`, `paramName`, `schema: { module, name, exported }`, `span`): every top-level function parameter declared `typeof S.Type`, directly or through same-module non-generic aliases. Syntax only (no checker query); a type parameter or parameter that shadows the name, an imported alias/schema, a generic alias (also with a default) and an applied alias are not followed (a missed domain is the conservative answer). Not called by the extraction: TSIR, goldens, Lean corpus and digest are unchanged.
  - `packages/drt/src/schema.ts` (new; not re-exported from `index.ts`, outside touches): the only import of `effect/unstable/arbitrary`, pinned (`PINNED_EFFECT_VERSION = "4.0.0-rc.117"`, a test checks the installed version). The adapter (review I13): `sampleSchema(schema, { seed, count, size? })` = K values per seed (`Arbitrary.sampleEffect` under `Effect.runSyncExit`; deterministic and prefix-stable in the seed), and `schemaArbitrary(schema)` = a fast-check arbitrary drawing a 31-bit seed from fast-check's own stream and taking Effect's first sample for it, `fc.noShrink` (a shrunk seed is an unrelated value); Effect's `SampleError` becomes `SchemaSampleError`, never an unchecked value. Plus `inSchemaDomain` (`Schema.is`), `loadSchema(modulePath, name)` (dynamic import; accepted only if `Schema.isSchema`: the ORIGIN check of a front candidate), `schemaArgumentsArbitrary(params, codec, domains)` (schema-drawn where a schema is loaded, `arbitraryFor` elsewhere), `dischargeInputDomain` → `InputDomainDischarge { before: "ASSUMED", after: "validated" | "ASSUMED", cases, outside, reason }` and `describeDischarge` (`<decl> #<param>: ASSUMED → validated (...)`).
  - `packages/drt/test/schema.test.ts` (new, 14 tests): the corpus recognition (8 domains: `describeRole.role` → exported `RoleName`; `describeObligation`, `describeSignature`, `eq`/`neq`/`valueRefKind`, `refText`/`isPathRef` → non-exported consts; `describeRole.subject: SubjectId` (a `Brand.Brand`, not a schema) is not one); the narrowness cases on a temp project; the adapter (determinism, domain, no shrink, sampler give-up); and the corpus function `describeRole`: the type-derived `str` generator leaves the domain `ASSUMED → ASSUMED (k of 200 arguments are outside the schema's domain)`; drawing `role` from `RoleName` makes every case encode at its TSIR type and pass the oracle decoders' `inhabits`, the real function runs on each, and the record is `ASSUMED → validated (200 cases drawn from apps/schema-alias-widening.ts#RoleName, every one accepted by Schema.is)`; a non-exported schema stays ASSUMED; no case is no evidence.
- Acceptance:
  - `pnpm vitest run packages/drt/test/schema.test.ts` → exit 0, 14 passed
  - `pnpm check` (detached, tree 6fb4857b4711d97381f6443e9f9b4c6aaf0c76af = HEAD 34c476ec on base 9044b497) → exit 0, `run-check: all steps passed`; vitest 11893 tests, 3 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests, `ratchet: 0 unexpected failure(s)`
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-front-hygiene.mjs` → exit 0, `front hygiene: ok`
  - `node scripts/check-plan.mjs` → exit 0 (533 tasks valid after the filing; warnings: an unrelated T-P2-33/T-P4-14 overlap, the stale tracker expected on a branch)
  - generators: the diff changes no generator input (the recognizer is not called by extraction); check-steps 72 (TSIR goldens), 74/77 (Lean corpus, regeneration) and `packages/cli/test/verify.test.ts` (digest) passed inside the full run
  - `git diff --stat main...HEAD` → only the task file, `packages/drt/src/schema.ts`, `packages/drt/test/schema.test.ts`, `packages/front/src/adapters/effect.ts` (all in touches); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty
- Baseline-only: yes (an earlier full run, before the fixes below, failed 3 non-baseline tests, all mine: `tests/vitest-projects.test.ts` (d) (the test imported `run.ts`, which reaches a child-process API), `packages/tsir/test/spread-calls.test.ts` (`fc.tuple(...each)`), `packages/front/test/lower-panic.test.ts` "every contained read and certain wrap ... is reached" (the first recognizer asked the checker through 9 new `certain` sites the panic sweep cannot reach, and `lower-panic.test.ts` belongs to the claimed T-FLOW-29, so no UNREACHED entry could be added). Fixed by: `makeCase`'s two codec checks inlined in the test, a left fold of `fc.tuple`, and a syntax-only recognizer whose origin check moved to `loadSchema` (deviation 2).)
- Probes: 9 mutants, 9 killed (after one test was added): outside-count ignored, schema ignored by the argument arbitrary, shadowing check dropped, `Schema.isSchema` dropped, shrinking restored, every const taken as exported, generic aliases followed (survived first; killed by the `type D<T = number>` case), the no-case guard dropped, an unexported schema treated as reachable. Script: the private scratchpad `wf10-p507-mutate.sh`.
- Regenerated artifacts: unchanged (none listed; none changed).
- Flakes: none. Load average during the final full run about 44 (`43.81 43.94 43.92`).
- Evidence: branch `tsl/T-P5-07-schema-inputs` (HEAD 34c476ec before this entry); the full-check log `.tmp/full-check.log` of the worktree.
- Deviations:
  1. "in the report" is met only in the DRT discharge record (`InputDomainDischarge`/`describeDischarge`), not in `runDrt`'s report or the `tsl-report/1` verify report. Evidence: (a) no corpus function with a schema-typed parameter is extracted today: the eight the recognizer finds are refused by the type mapper (`describeRole`/`describeSignature` TSL-E108, `describeObligation` TSL-E106, the `ValueRef` ones TSL-E103/E101; `.reports/tsl/verify/report.json`; their TSIR goldens hold no functions), so no verified corpus function has a schema domain; (b) the case generator `caseArbitrary` is in `packages/drt/src/run.ts` (outside touches, owned next by T-P5-11); (c) the register and its claim level are `packages/cli/src/claims.ts` / `verify.ts` (outside touches; `judgeAssumption` is ASSUMED for every entry, D-08 report invariants). Filed as **T-P5-12** (plan commit 3787697b on main: a corpus fixture whose schema maps, `caseArbitrary` drawing from loaded schemas, the DRT record and the verify-report discharge; T-P5-EXIT now depends on it). Proposed: accept (the Goal's two halves and the decision are kept; the wiring is the filed task).
  2. The front recognizer is syntax-only (same-module names), and "is it an Effect Schema" is decided by origin at the value (`loadSchema`: `Schema.isSchema` under the pinned effect), not by a checker query in the front. Reason: every checker read in `packages/front/src` must be reached by the panic sweep or listed in `lower-panic.test.ts` UNREACHED (in T-FLOW-29's touches, claimed), and the recognizer is not part of the lowering. Soundness: a missed domain keeps the type-derived inputs and the ASSUMED assumption; a false candidate is rejected unless its value is a real Effect Schema, and `validated` additionally needs every drawn argument to pass `Schema.is`. Proposed: accept.
  3. `effect` is resolved from the root `node_modules` (the root `package.json` pins `effect@4.0.0-rc.117`); `packages/drt/package.json` does not list it (outside touches). Proposed: accept, or add the dependency line in T-P5-12.
- Open: T-P5-12 (filed). `packages/drt/src/index.ts` does not re-export `schema.ts` (outside touches); T-P5-12 imports it by path or adds the export line.
- Next: the reviewer re-runs `pnpm vitest run packages/drt/test/schema.test.ts` and the cheap gates; main moved after the full run (T-P0-53: `packages/front/test/types.test.ts` and plan files only; T-P0-64 claim), nothing in the packages this diff touches.

### 2026-11-30T07:30Z · wf10-rev-T-P5-07 · review → in-progress (changes requested)
- Reviewed: branch `tsl/T-P5-07-schema-inputs` at 9f1739ff (base 9044b497), PROTOCOL §9 steps 1–4; the full gate was not run (outcome is not approve).
- Step 1: diff = the task file, `packages/drt/src/schema.ts`, `packages/drt/test/schema.test.ts`, `packages/front/src/adapters/effect.ts` (all in touches); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; `effect/unstable/arbitrary` imported only by `schema.ts`, root `package.json` pins `effect@4.0.0-rc.117`.
- Deviations: 1 accepted (the touches/Deliverables of this task cannot reach run.ts, claims.ts, verify.ts or a new corpus fixture; T-P5-12 on main carries the verify-report acceptance verbatim, depends on this task and T-P5-11, and T-P5-EXIT depends on it). 2 accepted (syntax-only candidates, origin checked by `loadSchema`/`Schema.isSchema`; a missed domain is conservative). 3 accepted (note for T-P5-12). Nit: T-P5-12's Why says the recognizer is "keyed by the Schema origin"; it is keyed by same-module syntax, origin is checked at load.
- Step 2: `pnpm vitest run packages/drt/test/schema.test.ts` → exit 0, 14 passed.
- Step 4 (cheap gates): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (531 tasks valid, 2 warnings: T-P2-33/T-P4-14 overlap, stale tracker expected on a branch); `pnpm vitest run tests/vitest-projects.test.ts packages/front/test/lower-panic.test.ts packages/tsir/test/spread-calls.test.ts` → 3 files, 201 passed.
- Step 3 (independent mutations, 12 run against `schema.test.ts`, 7 killed, 5 survived): killed: arrow functions not visited, alias chain not followed, every const exported, SampleError swallowed, domain param index off by one, `inSchemaDomain` always true, generic-alias check dropped. Survivors below.
- Findings (fix, then re-request review):
  - [ ] **F1 (soundness of the record): a single out-of-domain argument is not tested.** Mutant `if (outside > 0)` → `if (outside > 1)` in `dischargeInputDomain` survives: a run with exactly one argument outside the schema would be recorded `ASSUMED → validated`. Add a test with tuples where exactly one argument at `param` fails `Schema.is` (e.g. 199 schema-drawn + one `"ABC"`) and assert `after: "ASSUMED"`, `outside: 1`.
  - [ ] **F2 (wrong domain recorded as validated): `typeof S.Encoded` (any `typeof S.<member>` other than `Type`) is not tested as a non-domain.** Mutant dropping the `right === "Type"` check in `schemaOfTypeNode` survives. A parameter typed with the schema's ENCODED type would then be drawn from the decoded side and pass `Schema.is`, i.e. "validated" for a domain the function does not take. Add `typeof S.Encoded` (directly and through an alias) to the narrowness fixture in `schema.test.ts` and expect it absent.
  - [ ] **F3 (degenerate evidence): `schemaArbitrary` ignoring its fast-check seed is not tested.** Mutant `{ seed: 7, count: 1 }` (a constant seed) survives: every one of the 200 "cases" is the same value and the record still reads `ASSUMED → validated (200 cases …)`. Add an assertion that the draws vary (e.g. `new Set(values.map(JSON.stringify)).size > 1` in the `schemaArbitrary` test, and/or on the `role` column of the `describeRole` tuples).
  - [ ] **F4 (documented behaviour untested): `function f(x: …)` declarations.** Mutant disabling the `FunctionDeclaration` visit in `schemaInputDomains` survives (the corpus hits and the temp fixture are all `const f = (…) =>`). Add a `function` declaration (and a `const f = function (…) {…}`) to the narrowness fixture.
  - [ ] **F5 (nit): `.d.ts` skip untested** (mutant removing `if (sf.isDeclarationFile) continue` survives). Optional: add a `.d.ts` with a `declare function g(x: typeof S.Type): string` to the temp project and expect no domain, or drop the claim from the doc.
- Mutation script: the reviewer's private scratchpad `rev-p507-mutate.mjs` (12 mutants, each restored after the run).
- Load average during review: `36.68 41.50 43.04`.

### 2026-11-30T07:26Z · wf10-impl-T-P5-07 · in-progress → review
- Did (every finding of the 07:30Z review; only `packages/drt/test/schema.test.ts` changed, no source change):
  - [x] F1: new test "a single argument outside the schema keeps the domain ASSUMED": 199 tuples drawn from `RoleName` plus one `["ABC", "alice"]` → `after: "ASSUMED"`, `cases: 200`, `outside: 1`, line `ASSUMED → ASSUMED (1 of 200 arguments are outside the schema's domain)`.
  - [x] F2: the narrowness fixture gains `Encoded` on `S`, `type E = typeof S.Encoded` and `encoded(x: typeof S.Encoded, y: E)`; neither parameter is a domain.
  - [x] F3: the `schemaArbitrary` test asserts more than RUNS/2 distinct draws (`JSON.stringify`), and the `describeRole` test asserts more than one distinct `role` across the 200 tuples.
  - [x] F4: the fixture gains `export function declared(n: number, x: typeof S.Type)` (→ `declared#1 S exported`) and `export const expressed = function (x: A)` (→ `expressed#0 S exported`).
  - [x] F5: the temp project gains `d.d.ts` (`export declare const T = "t"`, a literal-initialised ambient const that `moduleNames` registers, and `export declare function g(x: typeof T.Type): string`); `g` is not a domain.
  - [x] Nit on T-P5-12: its Why now says the recognizer is a syntax-only candidate keyed by same-module names, with the origin checked at load by `loadSchema` (`Schema.isSchema`). Plan commit 916e7dfc on main, under the lock; `node scripts/check-plan.mjs --check-trackers` → exit 0.
- Acceptance:
  - `pnpm vitest run packages/drt/test/schema.test.ts` → exit 0, 15 passed
  - `pnpm vitest run packages/drt/test/schema.test.ts tests/vitest-projects.test.ts packages/tsir/test/spread-calls.test.ts` → exit 0, 3 files, 31 passed
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-front-hygiene.mjs` → exit 0, `front hygiene: ok`
  - `node scripts/check-plan.mjs` → exit 0 (531 tasks valid; warnings: T-P2-33/T-P4-14 overlap, stale tracker expected on a branch)
  - generators: no generator input changed (test-only diff since the last review)
  - `git diff --stat main...HEAD` → the same four files, all in touches; no tracker edit
- Probes: the five reviewer survivors re-run against the new tests, all killed: F1 `outside > 0` → `outside > 1`; F2 `right === "Type"` check dropped (`encoded` parameters reported); F3 constant seed 7 in `schemaArbitrary` (distinct count 1 in both tests); F4 `FunctionDeclaration` visit disabled; F5 `.d.ts` skip removed (`g#0 T exported` reported). Script: the private scratchpad `wf10-p507fix-mutate.sh` (each mutant restored; `git status` after: only the test file modified).
- Baseline-only: not re-run (the implementer need not run the full gate; the diff since the 34c476ec full run touches only the test file). The reviewer's full run is still due (§9 step 5).
- Flakes: none. Load average: `35.70 33.79 38.48`.
- Next: re-review (§9 steps 1–4 on the new diff, then the full gate on the rebased tree).

### 2026-11-30T07:45Z · wf10-rev-T-P5-07 · review → in-progress (changes requested)
- Reviewed: branch `tsl/T-P5-07-schema-inputs` at c7fb7b0d (base 9044b497), PROTOCOL §9 steps 1–4 on the new diff (b00ed422..c7fb7b0d: the task file and `packages/drt/test/schema.test.ts` only); the full gate was not run (outcome is not approve).
- Step 1: diff vs main = the same four files, all in touches; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. F1–F5 and the T-P5-12 nit (916e7dfc on main) are addressed as described. Deviations 1–3 stay accepted.
- Step 2: `pnpm vitest run packages/drt/test/schema.test.ts` → exit 0, 15 passed.
- Step 4 (cheap gates): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (531 tasks valid, 2 warnings: T-P2-33/T-P4-14 overlap, stale tracker expected on a branch).
- Step 3 (independent mutations, 22 run against `schema.test.ts`, 18 killed, 4 survived): the 12 mutants of the first review (all killed now, including the five former survivors), plus 10 new ones: killed: shrinking restored, `Schema.isSchema` dropped in `loadSchema`, shadow check dropped at `typeof`, no-case guard dropped, function-expression visit dropped, type parameters not counted as shadowing. Survivors: the cycle guard (N3), the applied-alias check (N5: equivalent, a non-generic alias with type arguments is a TS error and the generic check refuses a generic one), a const without an initializer registered (N7: conservative, `loadSchema` rejects an undefined value), and the outside count reading the wrong argument (N10, F6 below).
- Findings (fix, then re-request review):
  - [ ] **F6 (soundness of the record): `dischargeInputDomain` is only tested at `param: 0`.** Mutant `!inSchemaDomain(schema, args[domain.param])` → `!inSchemaDomain(schema, args[0])` in `packages/drt/src/schema.ts` survives: for a domain at parameter 1 (e.g. `twice#1`, or any corpus function whose schema parameter is not first) the record would check parameter 0 and could read `ASSUMED → validated` while every argument at the domain's parameter is outside the schema. Add a test that discharges a domain with `param: 1` (e.g. a `SchemaParam { param: 1, schemaId, schema: RoleName }` over tuples whose position 0 is in `RoleName` and position 1 is `"ABC"`, and the reverse) and expects `after: "ASSUMED"` with the right `outside` count, plus `validated` when only position 1 is in the domain.
  - [ ] **F7 (nit): the alias cycle guard is untested.** Mutant dropping `|| seen.has(name)` in `schemaOfTypeNode` (`packages/front/src/adapters/effect.ts`) survives; without it a circular alias pair (`type C1 = C2; type C2 = C1`, a TS error but valid syntax) recurses without bound (a RangeError from the front instead of "no domain"). Add `type C1 = C2`, `type C2 = C1`, `export const cyclic = (x: C1): string => ""` to the narrowness fixture and expect no domain.
- Mutation script: the reviewer's private scratchpad `wf10-rev-T-P5-07/rev2-p507-mutate.mjs` (22 mutants, each restored; `git status` after: clean).
- Load average during review: `33.83 33.57 37.96`.

### 2026-11-30T06:28Z · wf10-impl-T-P5-07 · in-progress → review
- Did (every finding of the 07:45Z review; only `packages/drt/test/schema.test.ts` changed, no source change):
  - [x] F6: new test "a domain at parameter 1 is checked at parameter 1, not at parameter 0": the `RoleName` domain of `describeRole` recorded as `SchemaParam { param: 1 }`, 200 roles drawn with `schemaArbitrary`. Tuples `[role, "ABC"]` → `after: "ASSUMED"`, `cases: 200`, `outside: 200`, line `#1: ASSUMED → ASSUMED (200 of 200 arguments are outside the schema's domain)`; 50 `[role, "ABC"]` then 150 `["ABC", role]` → `outside: 50`; tuples `["ABC", role]` (only position 1 in the domain) → `after: "validated"`, `outside: 0`.
  - [x] F7: the narrowness fixture gains `type C1 = C2`, `type C2 = C1`, `export const cyclic = (x: C1): string => ""`; `cyclic` is not a domain (the expected list is unchanged).
- Acceptance:
  - `pnpm vitest run packages/drt/test/schema.test.ts` → exit 0, 16 passed
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-front-hygiene.mjs` → exit 0, `front hygiene: ok`
  - `node scripts/check-plan.mjs` → exit 0 (531 tasks valid; warnings: T-P2-33/T-P4-14 overlap, stale tracker expected on a branch)
  - generators: no generator input changed (test-only diff since the last review)
  - `git diff --stat main...HEAD` → the same four files, all in touches; no tracker edit
- Probes: the two reviewer survivors re-run against the new tests, both killed: F6 `args[domain.param]` → `args[0]` in `dischargeInputDomain` (the new param-1 test fails); F7 `|| seen.has(name)` dropped in `schemaOfTypeNode` (the narrowness test fails with `RangeError: Maximum call stack size exceeded`). Script: the private scratchpad `wf10-impl-T-P5-07-fix/p507fix2-mutate.sh` (each mutant restored; `git status` after: only the test file modified).
- Baseline-only: not re-run (the implementer need not run the full gate; test-only diff). The reviewer's full run is still due (§9 step 5).
- Flakes: none. Load average: `31.42 32.80 36.87`.
- Note: this entry's time is `date -u`; the earlier entries' times appear to be local time (UTC+1) labelled Z.
- Next: re-review (§9 steps 1–4 on the new diff, then the full gate on the rebased tree).

### 2026-11-30T07:14Z · wf10-rev-T-P5-07 · review → done (approved)
- Reviewed: branch `tsl/T-P5-07-schema-inputs` at 08ccf0eb (base 9044b497), PROTOCOL §9 steps 1–5; then rebased onto main.
- Step 1: the new diff (bc962296..08ccf0eb) is the task file and `packages/drt/test/schema.test.ts` only: the param-1 discharge test (F6) and the `C1`/`C2` alias cycle in the narrowness fixture (F7), as described. Diff vs main = the same four files, all in touches; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deviations 1–3 stay accepted. The implementer's timestamp note is right: `date -u` read 06:28Z at the start of this review, so the earlier `wf10-rev-T-P5-07` entries (07:30Z, 07:45Z) were local time (UTC+1) labelled Z; this entry is `date -u`.
- Step 2: `pnpm vitest run packages/drt/test/schema.test.ts` → exit 0, 16 passed.
- Step 3 (independent mutations, 25 run against `schema.test.ts`, 23 killed, 2 survived): the 22 of the previous review (F6's N10 and F7's N3 now killed) plus N11 outside read at the last argument (killed), N12 every tuple counted once any is outside (killed), N13 param reported as 0 (killed). Survivors N5 (equivalent: an applied non-generic alias is a TS error, a generic one is refused) and N7 (conservative: `loadSchema` rejects an undefined value), both accepted in the previous review. Script: the reviewer's private scratchpad `wf10-rev-T-P5-07/rev3-p507-mutate.mjs` (each mutant restored; `git status` after: clean).
- Step 4 (cheap gates): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (531 tasks valid, 2 warnings: T-P2-33/T-P4-14 overlap, stale tracker expected on a branch).
- Step 5: rebased onto main 916e7dfc; R4: no regenerated artifact listed (none changed). Full run 1 (`pnpm check`, HEAD 9c666258): exit 1; all 90 steps ran, only vitest failed: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests plus 3 `packages/cli/test/oracle-build.test.ts` fake-lake tests (T-RUN-09 "hung lake" block: `lake env lean --version` reports "" under load, the known load flake). Re-run alone: `pnpm vitest run packages/cli/test/oracle-build.test.ts` → exit 0, 22 passed (load `16.77 22.07 28.12`). Main then moved to 1eca3be3 (T-P0-63: `packages/front/src/ownership/local.ts`, same package as this task; T-P6-02: census scripts; plan commits), so the branch was rebased again and the full gate repeated.
- Full run 2 (`pnpm check`, HEAD 59e6993b on main 1eca3be3) → exit 0, `run-check: all steps passed` (90 steps); vitest 11944 tests, 3 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests, `ratchet: 0 unexpected failure(s)`. Load average after: `30.67 36.07 35.55`.
- Main moved again before the merge (ac7cd803: plan-only `.tasks` depends_on edits and `.tasks/TRACKER.md`); rebased, `node scripts/check-plan.mjs` re-run (below in the merge), nothing else affected.
- Baseline-only: yes.
- Regenerated artifacts: none listed, none changed.
