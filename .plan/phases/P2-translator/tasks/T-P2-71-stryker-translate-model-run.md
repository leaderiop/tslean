---
id: T-P2-71
title: "Translate Stryker raise, area model-run: model-run.ts ≥ 80 (ignoreStatic)"
phase: P2
lane: translate
status: review
owner: wf35-impl-T-P2-71
claimed_at: 2026-12-02T05:23:11Z
size: M
priority: normal
depends_on: [T-P2-70]
human_gate: null
touches:
  - "packages/translate/test/mutation-model-run*.test.ts"
  - "packages/translate/test/fixtures/mutation-model-run*/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-71 — translate area `model-run` reaches a mutation score ≥ 80

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> Part of the split of T-P2-65's package goal; T-P2-69 closes the package. Read T-P2-68's handoff (the per-file table, the probe switch) and T-P2-65's (`mutation-type-decls.test.ts`, the model for these tests).

## Goal

`TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/model-run.ts npx stryker run stryker.config.mjs` exits 0 (score ≥ 80, static mutants ignored per T-P2-70).

## Instructions

1. Measure the area with the narrowed run above (`TSL_STRYKER_INCREMENTAL=1`, under the §14 load guard). List survivors and no-coverage per file.
2. Kill them in new in-process files `packages/translate/test/mutation-model-run*.test.ts` (fixtures under `packages/translate/test/fixtures/mutation-model-run*/`). Assert behaviour the spec or a model states, not the mutant's text. Do not spawn processes in them.
3. Timeouts count as detected: check each Timeout is a real non-termination (`Hit limit reached`), not a slow test; list the rest as survivors.
4. Equivalent mutants: record each with the reason; above 2 % of the area, stop and report (§10).

## Acceptance criteria

- [x] the narrowed run exits 0; cite score, Ignored count, and the report path
- [x] `npx vitest run packages/translate` green
- [x] `git diff main...HEAD -- 'stryker.config.*'` is empty
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- Other areas; the config (T-P2-70); the package close (T-P2-69).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · orchestrator · created
- Filed from T-P2-68's re-measure and the owner's standing instruction to take the orchestrator's recommendation (2026-12-01): translate's score is measured with Stryker's `ignoreStatic` (T-P2-70), and the raise is split per area.

### 2026-12-02T08:55Z · wf35-impl-T-P2-71 · in-progress → review
- Did: four in-process test files (no process spawned, `tests/vitest-projects.test.ts` green) and one shared harness under the fixtures glob, all inside `touches`:
  - `packages/translate/test/fixtures/mutation-model-run/harness.ts`: hand-built TSIR (every node at 3:7), `outcome(expr)` = `<depth> <show(value)>` | `fails: <why>` | `undecided: <why>`, `body(stmts)` (the run of a called function), `fails(what, reason)` (the `fail` message shape with `REASON`).
  - `mutation-model-run-numbers.test.ts` (205 tests): every numeric row (add/sub/mul/div/floorDiv/mod/neg, the order and equality tables) against `Num.lean` / ECMA-262, with the exact failure text; `===` over every value kind (Lean's derived `==` below the top level); ToBoolean; ToString of a concatenation; `show`.
  - `mutation-model-run-exprs.test.ts` (85): the binds short-circuit forms charge whether a branch runs, member/index reads and the `getDM` narrowing, records and spreads, type tests, assumed casts, reads of locals/constants/functions (poisoned and self-reading constants), calls.
  - `mutation-model-run-library.test.ts` (160): every facade form (`Array.*`, `Math.*`, `Set`/`Map`, `JSON.stringify`, `String.at`/`split`) with ECMA-262 results and the per-element depth (`BUILD_COST`/`ELEMENT_COST`).
  - `mutation-model-run-stmts.test.ts` (21): let/assign (whole-value `a.b = v`), if, switch, for…of with every jump, the labelled-jump `Loop.run` refusal in every statement kind, throw/try/finally, loops, depth and step budgets.
- Acceptance:
  - narrowed run `TSL_STRYKER_INCREMENTAL=1 TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/model-run.ts npx stryker run stryker.config.mjs` → **exit 0, score 90.59** (2677 mutants: 2394 Killed, 4 Timeout, 223 Survived, 26 NoCoverage, **30 Ignored** (ignoreStatic)); report `.reports/tmp/stryker/translate/mutation.json` (gitignored). Before (same command on main's tests, first run, 89 min, load 20–110): 61.09 (1604 / 13 / 537 / 493, exit 1). The final cited run is incremental (2644 of 2677 results reused from the run on this branch's tests, the source unchanged); a clean non-incremental run takes about 90 min.
  - Timeouts: 2 are real non-termination (`Hit limit reached`: 1137:43 and 1249:40, `i++` → `i--`); 2 have no reason (1020:31 `endsWith("")`, 1029:12 `case ""`), so they are listed as survivors: score with them as survivors 2396 / 2647 = **90.52 %**.
  - `npx vitest run packages/translate` → 110 of 111 files passed, 1898 passed / 2 skipped; the one failure, `oracle.test.ts` (a lake build race: `no such file … Backward.olean`, clang exit 135, load ~31), passed alone: `npx vitest run packages/translate/test/oracle.test.ts` → 14 passed (load 30.35 → 21.58), §11.10.
  - `git diff main...HEAD -- 'stryker.config.*'` → empty (0 lines).
  - `pnpm check` exits 0 → deferred to §9 step 5 (the implementer does not run it; no §7 exception applies: tests only).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (stale-tracker warning only, by design on a branch); `npx vitest run packages/translate/test/mutation-model-run*` → 4 files, 471 passed; `npx vitest run tests/vitest-projects.test.ts` → 7 passed. No generator's input changes (tests only), so no `--check` and no check-step applies.
- Implementer mutations: the diff adds no guard, branch, refusal or fallback (tests and a test harness only); the Stryker run above is the mutation evidence.
- Equivalent mutants (instruction 4), 15 survivors, 0.57 % of the area (< 2 %):
  - 177:64, 178:64 (`a.v > 0n` → `>=` in `mul`): `a.v === 0n` returned `NaN` before; 192:13 (`b.v > 0n` → `>=` in `divInfinite`): `b.v === 0n` failed before; 295:46 (`>=` in `sign`): zero handled before; 305:24 (`>=` → `>` in `abs`): `int(-0n)` is `int(0n)`.
  - 218:34 (`i < 0n` → `<=` in `floorDiv`): `i = 0` makes `i % j === 0n`; 218:47 (`j < 0n` → `<=`): `j = 0` returned before.
  - 323:56, 329:56 (`<=` → `<` in `extremum`): on equal ints both sides are the same value.
  - 242:130 (`b.v < 53n` → `<=` in `pow`): `|a| ≥ 2` with `b = 53` is ≥ 2^53, unsafe, the same `unsupported` failure.
  - 338:25 (`+ 2^32` → `- 2^32` in `toUint32`): the limit is passed to the host `split`, which applies ToUint32 again; `0` stays `0`.
  - 267:32 (`b.k === "nan"` → `""` in `strictEq`): a `NaN` right operand with a non-NaN left falls to `a.k === b.k`, false either way.
  - 596:9, 602:9 (`fr.depth += reference.letCost`): `letCost` is 0.
  - Not counted as equivalent, listed: `truncDiv` (lines 221–229, 19 NoCoverage) is dead code: no caller in `model-run.ts` and no `truncDiv` op in the TSIR schema (`NumOp`). Out of scope here (src change); for T-P2-69 or a cleanup task.
- Deviations: none on the Goal. A shared harness lives at `packages/translate/test/fixtures/mutation-model-run/harness.ts` (inside the fixtures glob of `touches`), not under `test/support/`, which is outside `touches`.
- Observation (not fixed, out of scope): `Run.note` raises the reading run's `peak` while a read constant is evaluated in its own frame, so a constant reading a deeper constant reports that constant's depth (the verdict is unchanged: the read constant was itself within the budget). The poisoned-read tests assert only the verdict and the value.
- Flakes: `oracle.test.ts` once (above). Load during the Stryker runs: 1-min 14–112.
- Scratch: the survivor listings and the three reports are in the worktree's `.tmp/` (gitignored); nothing scratch committed.
- Next: reviewer §9 (train). A non-incremental narrowed run reproduces the score from a clean checkout in about 90 min (`TSL_STRYKER_INCREMENTAL` unset).
