---
id: T-FLOW-31
title: "The translator reads a library callback's calling type with the declaration table (a flatMap callback returning a declared reference is declared at the element, not at its own result)"
phase: FLOW
lane: translate
status: done
owner: wf31-impl-T-FLOW-31
claimed_at: 2026-12-01T21:48:18Z
size: S
priority: normal
depends_on: [T-FLOW-30, T-FLOW-25, T-FLOW-26, T-FLOW-27, T-BLT-25, T-BLT-31, T-BLT-32, T-BLT-34, T-BLT-35, T-CHK-25, T-OUT-14, T-OUT-23, T-VAL-08, T-P5-05, T-P5-10, T-P2-36]
human_gate: null
touches:
  - "packages/translate/src/library-args.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/expr.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/fixtures/ownership-exact/**"
  - "packages/translate/test/lambda-result-exactness.test.ts"
  - "packages/translate/test/fixtures/lambda-result-exactness/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02]
findings: [C01.25]
fulfils: []
relates: [T-FLOW-30, T-FLOW-21, T-FLOW-06]
---

# T-FLOW-31 — classify a flatMap callback's arm in the translator

> **Filed 2026-10-11 under PROTOCOL §6.5** (`[impl-flow30]`) from the T-FLOW-30 implementation. A loud failure (ill-typed Lean), not a wrong value; T-FLOW-30 keeps the shape refused in the front end until this lands.

## Goal
`libraryArgTypes` (`packages/translate/src/library-args.ts`) calls `BUILTIN_FLOW_FACTS.parameterTypes(call)` WITHOUT the program's type table. `flattenedResult` (`@ts-lean/tsir`, T-FLOW-21) then cannot classify a callback result that is a declared reference (`Rule`, an alias of an array) and returns the callback's OWN result as the calling type's result. The front end (exactness, with the table) relates the arm to the call's result element. So for `rs.flatMap<NotedRule>((r) => ({ condition: r.condition, effect: r.effect }))` the external is declared `p1 : α0 → JsResult ε α0` (the callback's own `Rule`) while `emitArgs` converts the callback to return `NotedRule`: Lean rejects the application ("Type mismatch ... Shape_condition_effect_note ... expected Record_Rule"). Pass the type table (`declResolver` in `expr.ts`, `programTypeTable` in `program.ts`'s `externalUses`) so both read the same calling type, then drop the `spread && ownResult.k === "ref"` guard in `lambdaResultsExact` (`exact.ts`).

## Why
Reproduced 2026-10-11 on the T-FLOW-30 branch with `rs.flatMap<NotedRule>((r) => ({ condition: r.condition, effect: r.effect }))` (`lrFlatElement` in `packages/translate/test/fixtures/lambda-result-exactness/input.ts`): the front accepts the exact literal, the translator emits the external at the wrong callback type, `lake` rejects the module. Before T-FLOW-30 the shape was refused TSL-E305 (a lambda was never exact), so nothing reached the translator; T-FLOW-30 therefore keeps a `flatMap` callback whose result is a declared reference refused.

## Findings addressed
- **C01.25** (new, `.tasks/FINDINGS.md`).

## Decision
- **D-02 Decision 4/6:** one calling type for a library callback, read by exactness and by the translator.

## Deliverables
- `libraryArgTypes(call, types)` passes the table to `parameterTypes`; both callers (`expr.ts` `extCall`, `program.ts` `externalUses`) supply it; the emitted signature and the converted callback agree.
- The T-FLOW-30 guard removed; `lrFlatElement` extracted, translated and run against Node in the real Lean compiler; `fmElement`/`fmAlias` (non-exact) stay refused.
- A tuple or alias arm still lands (or is refused) exactly as `flattenedResult` classifies it.

## Acceptance criteria
- [x] `lrFlatElement` is extracted, emitted, and agrees with Node in real Lean (rows with the stand-in as in `lambda-result-exactness.test.ts`).
- [x] No other external signature changes (the corpus `External.lean` regeneration is byte-identical or each change is justified); the five generators `--check` and the census `cmp` are identical or justified.
- [x] A mutation that drops the table from either caller fails a named test.
- [x] `pnpm check` exits 0 (reviewer, §9 step 5; ticked from the full gate of train wf31-train-4).

## Out of scope
- Tuple conversion (`TSL-E512` stays).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T22:13Z · wf31-impl-T-FLOW-31 · in-progress → review
- Did: `libraryArgTypes(call, types: TypeTable)` (`packages/translate/src/library-args.ts`) passes the program's declaration table to `BUILTIN_FLOW_FACTS.parameterTypes`, so `flattenedResult` classifies a `flatMap` arm typed at a declared reference and the callback lands at the call's result element. The parameter is required: both callers supply it, `expr.ts` `extCall` with `typeTable(declsOf(ctx))` and `program.ts` `externalUses` with `typeTable(types)` (the same union of the modules' declarations `ctx.program.facts.types` holds), so the name a module calls is the name `External.lean` declares. The T-FLOW-30 guard (`unclassifiedSpreadArms` and its use in `analyzeExactness`, `packages/front/src/ownership/exact.ts`) is removed; `lrFlatElement` and `lrFlatOptionElement` moved to the accepted rows of `ownership-exact.test.ts`. Red first (commit 96433a39: 3 failures in the new file, `Type mismatch ... Record_Rule` in Lean), then the fix (b363a382).
- New interface test `packages/translate/test/lambda-result-exactness.test.ts` + fixture `packages/translate/test/fixtures/lambda-result-exactness/` (6 functions: `lrFlatElement`, `lrFlatOptionElement`, `lrFlatAlias`, and the no-widening controls `lrFlatElementSame`, `lrFlatAliasSame`, `lrFlatPairSame`): (1) every external a module calls is declared by `collectExternalSignatures`; (2) per function, the declared callback type (e.g. `lrFlatElement`: `(p1 : (α0 → TsLean.JsResult ε α1)) : TsLean.JsResult ε (List α1)`, was `α0 → ... α0`); (3) 18 `#guard` rows (0/1/3 rules) in real Lean against fresh Node runs with the stand-in as in `flatmap-result.test.ts`; (4) control: a non-flattening stand-in is rejected. Classified spawning: one `SPAWNING_TESTS` entry in `vitest.config.ts` (membership-only, §8; `npx vitest run tests/vitest-projects.test.ts packages/translate/test/lambda-result-exactness.test.ts` -> 16 passed).
- Deviations (keep the Goal and D-02 Decisions 4/6): (a) `expr.ts` builds a `TypeTable` with `typeTable(declsOf(ctx))` rather than `declResolver`, because `parameterTypes` takes a `TypeTable` and `declResolver` returns a `TypeResolver`; (b) `program.ts` uses `typeTable(types)` over its existing union map rather than calling `programTypeTable(modules)` a second time (same declarations; the flow context already rejects conflicting duplicates). (c) A TS alias of an array or tuple (`RuleList`, `RulePair`) is inlined to its structural type in TSIR, so the alias rows exercise the array/tuple path; they land exactly as `flattenedResult` classifies them (signatures asserted, Lean rows agree with Node). Tuple conversion stays out of scope (`fmTuple` still TSL-E305 in the front).
- Acceptance:
  - [x] `lrFlatElement` extracted, emitted, agrees with Node in real Lean: `npx vitest run packages/translate/test/lambda-result-exactness.test.ts` -> 9 passed (18 guards, `lean` status 0, `note := none` in the converted callback); front: `lrFlatElement`/`lrFlatOptionElement` extracted with no exactness finding; `fmElement`/`fmAlias` still TSL-E305 (rows unchanged, passing).
  - [x] No other external signature change: `node --experimental-strip-types scripts/gen-{tsir-goldens,corpus-lean,lean-grids,lean-tokens,loop-examples}.mjs --check` -> all exit 0 (corpus `External.lean` byte-identical); census: `node scripts/tsl-census.mjs` on this tree and with main's four source files checked out in the same worktree, both exit 0, `cmp` of the two `qadi.json` -> identical (committed report restored, tree clean).
  - [x] Mutations (script `wf31-impl-T-FLOW-31/mutate-flow31.py` in the session scratchpad, file restored in `finally`): `expr-drops-table` (expr.ts passes no table) -> 4 failed in lambda-result-exactness ("every external a module calls is the one External.lean declares", `lrFlatElement declares ...`, `lrFlatOptionElement declares ...`, "every row elaborates ..."); `program-drops-table` -> the same 4 failed; `library-args-ignores-table` -> 3 failed (`lrFlatElement declares ...`, `lrFlatOptionElement declares ...`, Lean rows); restore the T-FLOW-30 guard (main's `exact.ts`) -> 2 failed in ownership-exact (`lrFlatElement`, `lrFlatOptionElement` extracted rows); `front-refuses-any-lambda-arm` -> 8 failed. 0 survivors.
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception: no scripts/**, package.json, lockfile, lakefile, toolchain or schema.ts; the vitest config change is a `SPAWNING_TESTS` membership entry only).
- Pre-review gate: `npx vitest run packages/front` -> 108 files, 7345 passed; `npx vitest run packages/translate` -> 104 files, 1407 passed; check-steps one at a time (node module runner): `71-census-freshness` 0, `73-assumptions` 0, `74-corpus-lean` 0, `75-lake-corpus` 0 (TsLeanCorpus built, axioms clean), `88-census-generality-fresh` 0.
- Cheap gate: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` -> ok; `node scripts/check-plan.mjs` -> 599 tasks valid, 2 warnings (stale trackers on a branch, by design); generators `--check` as above.
- Scope: `git diff --stat main...HEAD` = exact.ts, ownership-exact.test.ts, fixtures/ownership-exact/input.ts, translate src expr.ts, library-args.ts, program.ts, the new test and fixture dir (all in touches), the `SPAWNING_TESTS` entry (§8) and this task file; no tracker edit. Load during the runs: 16-25 (now 44.24 45.89 37.32).
- Open: none.

### 2026-12-01T23:50Z · wf31-rev-T-FLOW-31 · review → review (approved (train))
- Step 1 (diff): `git diff --stat main...HEAD` = 11 files, all in `touches` plus the task file and one `SPAWNING_TESTS` entry in `vitest.config.ts` (membership-only, §8 SPAWNING_TESTS rule; not §7 exception (b)). Tracker diff `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` -> empty. Deliverables met: `libraryArgTypes(call, types)` passes the table; `extCall` (`expr.ts`) and `externalUses` (`program.ts`) both read `ctx.program.facts.types` / the same `types` map (verified: `declsOf(ctx) = ctx.program.facts.types`, `facts.types = types` in `indexProgram`), so deviations (a) and (b) are sound and keep D-02 Decisions 4/6 (one calling type); deviation (c) (aliases inlined by TSIR) is consistent with the signature rows `lrFlatAlias`/`lrFlatAliasSame`/`lrFlatPairSame`. The only remaining caller of `parameterTypes` without a table is none (`flows.ts` already passes `this.context.types`). T-FLOW-30 guard removed; `fmElement`/`fmAlias` rows unchanged. Out of scope respected (no tuple conversion). Package test fixtures carry no `fixtures/README.md` row by repo convention (none of the 66 `packages/translate/test/fixtures` dirs do).
- Step 2 (acceptance, re-run): `npx vitest run packages/translate/test/lambda-result-exactness.test.ts` -> 9 passed (Lean status 0, 18 guards); `ownership-exact.test.ts` within the front suite -> passed (`lrFlatElement`/`lrFlatOptionElement` extracted, `fmElement`/`fmAlias` TSL-E305); byte-identity: the five generators `--check` -> all exit 0 (corpus `External.lean` byte-identical, 138 corpus files), census check-steps 71-census-freshness and 88-census-generality-fresh -> exit 0 (reports fresh, so the census is unchanged).
- Step 3 (independent mutations, reviewer script `wf31-rev-T-FLOW-31/rev-mutate.py`, files restored in `finally`, tree clean after):
  - R1 `expr.ts` passes `typeTable(new Map())` -> 4 failed in lambda-result-exactness ("every external a module calls ...", `lrFlatElement declares ...`, `lrFlatOptionElement declares ...`, "every row elaborates ...");
  - R2 `program.ts` table built from an empty map -> the same 4 failed;
  - R3 `library-args.ts` calls `parameterTypes(call)` (table ignored) -> 3 failed;
  - R4 front refuses every non-array lambda arm in the widening check -> 6 failed in ownership-exact (incl. `lrFlatElement`, `lrFlatOptionElement`);
  - T1 test stand-in pair order swapped -> "every row elaborates and agrees with Node" failed (guards discriminate the tuple rows);
  - T2 test stand-in flatten reversed -> the Lean rows failed;
  - T3 fixture `lrFlatElement` body changed (effect := condition) -> 9 passed: equivalent by construction (expected values come from a fresh Node run of the same fixture, so Lean and Node move together; confirms no hard-coded expectations). 0 survivors.
- Step 4/5 (rebased onto main 0ee4cb6d; main moved only by plan files; R4: the task lists no regenerated artifact, nothing to regenerate). Pre-merge gate on the rebased tree:
  - `npx vitest run packages/translate` -> 104 files, 1407 passed;
  - `npx vitest run packages/front tests/vitest-projects.test.ts` -> 7351 passed, 1 failed: `scale-sweep.test.ts` "10,000 interfaces ... within 20 s" (21132 ms, load 50.83); re-run alone (§11.10) -> passed (12.6 s), load 50.83 49.68 42.11. Load flake, not the diff.
  - check-steps one at a time (node module runner): 71-census-freshness 0, 71-tsir-determinism 0, 72-tsir-goldens 0 (51 byte-identical), 73-assumptions 0, 74-corpus-lean 0, 75-lake-corpus 0 (axioms clean), 88-census-generality-fresh 0.
  - Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` -> ok; `node scripts/check-plan.mjs` exit 0 (599 tasks valid, 2 stale-tracker warnings on a branch, by design); generators `--check` (tsir-goldens, corpus-lean, lean-grids, lean-tokens, loop-examples) all exit 0.
- Full gate: not run by the reviewer (merge train §9.1; no solo exception: no §7 (a)/(b) diff, not an exit task, priority normal). baseline-only: to be recorded by the train's full gate.
- Verdict: approved (train)
train: ready

### 2026-12-02T00:00Z · wf31-train-4 · review → done
- Train wf31-train-4 (PROTOCOL §9.1), carrying T-FLOW-31 alone; boarded at branch head dc3113a5 (handoff ends `train: ready`, verified). Stack: detached worktree at `main` @ 2ebd073e, the branch's 5 commits cherry-picked cleanly (top 4b43e7e8; `vitest.config.ts` auto-merged, `SPAWNING_TESTS` entry only).
- R4: the task lists no regenerated artifact (byte-identity task, proven by the generators' `--check` in the full gate: check-steps 72, 74, 77); nothing to regenerate, no regeneration commit.
- full gate: train wf31-train-4, `pnpm check` on 4b43e7e8 -> exit 0 ("run-check: all steps passed"; Test Files 1 failed | 370 passed (371), Tests 3 failed | 12956 passed (12959); the 3 failures are the KNOWN-FAILURE `evaluate-decision.differential` tests). baseline-only: yes. Load at start 23.14 (1-min), up to ~52 during the run.
- Main did not move during the gate (2ebd073e before and after).
- Flakes: none.
- Verdict: done (merged by the train)
