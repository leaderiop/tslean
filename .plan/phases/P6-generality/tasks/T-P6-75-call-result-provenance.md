---
id: T-P6-75
title: "The result of a user call as an owned local: a callee whose every return is a fresh, unshared value hands the caller an owned `Date` (tempo's `const d = date(x); d.setDate(…)`)"
phase: P6
lane: front
status: done
owner: wf114-impl-T-P6-75
claimed_at: 2026-12-18T19:20:24Z
size: M
priority: normal
depends_on: [T-P6-53]
human_gate: null
touches:
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/src/ownership/local.ts"
  - "packages/front/src/value-sources.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/call-result-provenance*.test.ts"
  - "packages/front/test/fixtures/call-result-provenance*/**"
  - "packages/translate/test/call-result-provenance*.test.ts"
  - "packages/translate/test/fixtures/call-result-provenance*/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
  - "packages/front/test/date-setters-local.test.ts"
  - "packages/front/test/fixtures/date-setters-local/input.ts"
  - "packages/front/test/fixtures/date-setters-local/tempo-shape.ts"
  - "packages/translate/test/date-setters-local.test.ts"
  - "packages/translate/test/fixtures/date-setters-local/alias/input.ts"
  - "packages/front/src/effects.ts"
kpis: [TSL-C3, TSL-S3]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-345
---

# T-P6-75 — The result of a user call as an owned local

> **Status:** `todo` · **Size:** M · **Lane:** front (ownership) · **Priority:** normal
> **Depends on:** [T-P6-53](T-P6-53-date-setters-on-a-local-receiver.md) (a `Date` setter on an owned local, the §4a builder rule)
> **Filed by:** T-P6-53 (wf113-impl-T-P6-53), from its Goal: tempo's `addDay` and `monthEnd` start with `const d = date(inputDate)`, a call of tempo's own `date()` (`fixtures/generality/tempo@e80e7f2/src/date.ts`), whose every path returns a new `Date` (`new Date(date)`, or `fromISO`'s local `d = new Date(str)`). Spec 007 §1 reads a call result as a value of unknown origin, so the setter on `d` stays `TSL-E313` ("the local `d`") even once realm.8 (T-P6-54) admits `setDate`; the same holds for a record field write (`const o = mk(); o.n = 1`, `TSL-E314`).
> **Unblocks:** [T-P6-03b](T-P6-03b-generality-proofs-b.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

A local initialised by a call to a user function of the program whose result is provably fresh and unshared at every return (`isUniquelyOwned` storage, a local builder it returns by `return d`, or the result of another such function) is an owned local of the caller, so §4a admits its builder updates (a `Date` setter, `push`, `set`) exactly as for `const d = new Date(x)`. Every other call result keeps its refusal.

## Why

D-17 decision 4 (ownership enforced, not assumed) admits tempo's setters only through the §2-§4 machinery; T-P6-53 delivered the local-builder half. The call-result half is a separate interprocedural fact (a "fresh result" summary, the dual of `retains`), with its own soundness argument: the callee must keep no reference to what it returns (no store into module state, a capture, a parameter or a thrown value), on every path, including recursion.

## Read first

- spec 007 §1 (fresh storage, uniquely owned), §3 (escape), §4a (*The owned local builder*, *The `Date` setter*); `packages/front/src/value-sources.ts` (`isFreshStorage`, `isUniquelyOwned`); `packages/front/src/ownership/local.ts` (the `retains` fixpoint); `packages/front/src/lower/receiver-mutation.ts` (`admittedLocalBuilders`)
- T-P6-53's handoff (the alias grid, the conservative refusals)

## Instructions

1. Under its own CCR, state in spec 007 §1/§4a when a user call's result is fresh storage: a program-wide fixpoint over the callees' returns (every `return` expression uniquely owned, or a local the callee owns and only returns; a recursive callee is fresh only at the greatest fixpoint that is sound), never across an external, a lambda value or a method.
2. Implement it as a fact read by `admittedLocalBuilders` and the escape analysis, not a new list of node kinds.
3. Grid: tempo's shapes with a fresh-returning `date()`; refused rows for a callee that also stores the value (module array, captured cell, parameter field), returns a parameter on some path, or returns a module constant; Node vs Lean.

## Acceptance criteria

- [x] tempo's `addDay` and `monthEnd` pass the ownership stage once `date()` extracts (their remaining refusals named in the handoff with codes) — `pnpm vitest run packages/front/test/call-result-provenance*.test.ts` → exit 0
- [x] every refused row of the grid stays refused with its code; no row is modelled as a copy — `pnpm vitest run packages/translate/test/call-result-provenance*.test.ts` → exit 0
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 after regeneration
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- Front-core mutation scope (D-16): `ownership/**`, `lower/receiver-mutation.ts`, `value-sources.ts`. Mutants are runner jobs (deferred by D-21); §7 implementer mutations are hand-applied.
- A callee that returns `cache ?? (cache = new Date())` or stores its result anywhere is NOT fresh; a callee refused at extraction contributes no fact (its body is not verified).

## Out of scope

- Local-time setters (T-P6-54); `date()`'s own refusals (clock T-P6-60, parse T-P6-55, `string | Date` T-P6-57, `undefined | null` T-P6-56).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-18T20:05Z · wf114-impl-T-P6-75 · todo → claimed → in-progress → review
- Did: (branch `tsl/T-P6-75-call-result-provenance`, worktree `/home/yopu/Project/Perso/tsl-T-P6-75`.) The workflow prompt called this a change request, but the task was `todo` with no branch: claimed fresh (28e8d4411, CCR-EL-345 reserved; no §5.1 glob to narrow). Touches amended twice on main: a83d85d3c (+5 T-P6-53 test/fixture files whose user-call-result rows flip under the new fact) and 2e5e33f30 (+`packages/front/src/effects.ts`: `mutatesParams` must read the fact, or `const d = date(inputDate)` made tempo's callers mutate their parameter, `TSL-E301`). One src file and five test files added: no `estimate miss` (≤ 3 src files, one package).
  - The fact (`ownership/local.ts#freshResults`, spec 007 §1 *Fresh result*): a function of the program whose every own `return` (never a lambda's) is `isUniquelyOwned` (or `return;`), or a bare local it owns and only returns (locally allocated, no escape anywhere in its body, holding nothing: the escape analysis' own `collect` facts); a call of a set member is uniquely owned in that judgement. Greatest fixpoint from all non-async functions (monotone, so each round keeps a subset); sound by induction on the depth of the calls that return. `programFreshResults(program)` computes it over the program's retention summary.
  - `value-sources.ts`: `FreshResults` (`NO_FRESH_RESULTS` default everywhere) threads through `valueShape` / `valueRoots` / `isFreshStorage` / `isUniquelyOwned`; a `call` whose callee is in the set allocates and holds nothing. `new Date(x)` holds no operand (ECMA-262 §21.4.2.1 step 4.a reads a `Date` argument's slot): needed for tempo's `return new Date(date)`.
  - Builder rule (`receiver-mutation.ts`): `admittedLocalBuilders(body, fresh)`; the lowering (module.ts, untouched) judges one declaration before the program is whole, so its default is `PROVISIONAL_FRESH_RESULTS` (every user call fresh); `extract.ts` re-judges every function body on the whole program's fact right after the thrown-type refusals (`provisionalBuilderRefusals`: only calls the provisional reading admitted and the real fact does not), `TSL-E313` with the usual witness; skipped under the TEST-ONLY `keepReceiverMutation`.
  - Escape analysis: `analyzeLocalMutation` collects facts under the set (a fresh call's local is locally allocated, contents empty); retention stays the conservative run's (a superset). Effects: `paramMutationFacts(…, fresh)`; `refineMutationEffects` drops a parameter the lowering marked only through a fresh result's flow and keeps every other reason.
  - Spec (CCR-EL-345): 007 r1.31 §1 *Fresh result* + the `Date` constructor note, §4a *A user call's fresh result* (and *The `Date` setter*'s user-call clause narrowed); 008 r1.94 `TSL-E313` row narrowed (no new code, example `const d = pick(x)`); README r1.350. `SPAWNING_TESTS` += `packages/translate/test/call-result-provenance.test.ts` (membership-only hunk).
- Acceptance:
  - `pnpm vitest run packages/front/test/call-result-provenance*.test.ts` → `npx vitest run packages/front/test/call-result-provenance.test.ts` exit 0, 6/6. tempo shapes (`fixtures/call-result-provenance/tempo-shape.ts`: tempo's `date()` with its `Date` branch `return new Date(input)` and its `fromISO` shape `fromTime` — a local `Date` built, `setTime`, returned): `date`, `fromTime`, `addDayUtc`, `monthEndUtc` extract, `mutatesParams` `[]`; tempo's own local-time bodies `addDay` / `monthEnd` stay `TSL-E214` (realm.8, T-P6-54). The REAL tempo (probe, `extractTypeValid` of `fixtures/generality/tempo@e80e7f2/tsconfig.ts-lean.json`): `addDay`, `monthEnd`, `date` `TSL-E123` (`undefined | null | string | Date`, T-P6-56), `fromISO` `TSL-E230` (a default value in a destructuring declaration; T-P6-55's parse work), and behind them `TSL-E214` for the local-time setters (T-P6-54), the clock (T-P6-60), the parse (T-P6-55) and `string | Date` (T-P6-57). Once `date()` extracts, its returns are fresh by this rule (`new Date(date)`, `fromISO`'s local `d`).
  - `pnpm vitest run packages/translate/test/call-result-provenance*.test.ts` → `npx vitest run packages/translate/test/call-result-provenance.test.ts` exit 0, 4/4: 178 Node-vs-Lean `#guard` rows through the real compiler (tempo's two shapes over 8 time values × counts incl. NaN and the range ends, `stepDays` in a loop, `copyKeepsInput`, `addDayOffset` through `fromTime`'s `setTime`, `range` / mutual `evens`/`odds` recursion with `push`/`unshift`, a `Map#set` tally, a lambda's own call-result builder), a dropped-write control rejected, and the alias grid (`onPick`, `onPickSome` one path, `onStash` stored in a parameter's field `TSL-E217`, `onWrap` fresh array holding the argument) each refused with its code, absent from the TSIR, and Node answering the shared write (5) that a copy model (1) would miss. Front refused rows (each with code and witness, none reaching the translator): parameter returned (always / one path / nested block), module constant, captured, aliased, thrown, array holding an argument (two shapes), async callee, local function value, module-array and parameter-field stores (`TSL-E217`, the callees `TSL-E313` / `TSL-E314`), alias of the result, stored result, direct temporary, and a record field write on a call result (`TSL-E314`).
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (5 registries; 288 links; 340 registered, 340 cited).
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0, no regeneration needed (no generality declaration changes outcome: the corpus' call-result builders are refused earlier, see tempo above).
  - `pnpm check` exits 0: deferred to §9 step 5 (or the merge train).
- Pre-review gate (tree 26444824f+, base main 2e5e33f30, load 9-17): `npx vitest run packages/front` 182 files 9010/9010 exit 0; `npx vitest run packages/translate` 206 files 3323/3323 exit 0; `npx vitest run packages/translate/test/date-setters-local.test.ts tests/vitest-projects.test.ts` 11/11. Check-steps, one per command (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`): 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 83-builtin-ids, 88-census-generality-fresh: each exit 0 (no TSIR golden, Lean corpus or census change). 76 not run (no Lean change).
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0 (759 tasks, 19 warnings: other tasks, stale tracker by design); `node scripts/check-plan.mjs --touches-diff T-P6-75` → 23 paths, all inside touches on main.
- Mutations (hand-applied, D-21; each restored; killing test `packages/front/test/call-result-provenance.test.ts` unless named): M1 fresh `call` branch removed; M2 `new Date` holds its operands; M3 least fixpoint (start empty); M4 `ownReturns` skips nested blocks; M5 `ownReturns` descends into lambdas; M6 `return;` refused; M7 escape check dropped; M8 contents check dropped; M9 allocation check dropped; M10 async callees admitted; M11 `let` allocation ignores the fact; M12 analysis facts collected without it; M13 `contentsOf` ignores it; M14 `refineMutationEffects` keeps the spurious parameter; M15 `paramMutationFacts` flow ignores it; M16 the extract re-judgement removed; M17 its `keepReceiverMutation` guard inverted; M18 the provisional filter dropped (survived the first run; killed by the added unit row `onParam`); M19 builder rule ignores the fact; M20 provisional reading reads nothing fresh; M21 refusal count off by one; M22 `findReceiverMutations` passes no fact. All 22 killed. Removed instead of mutated (unreachable, no equivalent mutant left): a primitive-result and a generator-block candidate filter (a generator block is only ever a lambda's body, `lower/gen.ts`, which `ownReturns` never reads), the `continue` over dropped functions (monotone), and redundant `params` / `selfStored` checks (a parameter is never locally allocated; a self store makes the contents unknown).
- Hubs: none held (`packages/front/src/lower/expr.ts`, `packages/translate/src/expr.ts` not edited).
- Baseline-only: n/a (no full check by the implementer, §7).
- Flakes: none.
- Deviations: (1) fresh claim (the prompt's "reviewer requested changes" did not match the `todo` task file). (2) two touches amendments (above). (3) `effects.ts` and the `new Date(x)` holds-nothing rule go beyond the Instructions' file list; both are needed for tempo's shape (`const d = date(inputDate)` with a `Date` argument) and are spec'd in 007 §1. (4) `ownership/params.ts` (R-UniqueParam's `argumentOwnershipOracle`) still collects without the fact: conservative, unchanged behaviour. (5) Lowering is optimistic for user-call builders and the whole-program re-judgement is the gate: `scripts/check-determinism.mjs` imports `lower/module.ts` directly (no annotate step) and so sees provisional admissions; it only checks determinism, never emits.
- Open: none. Next: T-P6-03b / T-P6-EXIT can count on `const d = date(x)` once T-P6-54/55/56/57/60 let tempo's `date()` extract.


### 2026-12-18T21:45Z · wf114-rev-T-P6-75 · review → review (approved (train))
- Reviewed branch `tsl/T-P6-75-call-result-provenance` at 938bea4e4 on main 2e5e33f30 (main unmoved; no rebase needed). §9 step 1: diff read against Goal / Instructions / Pitfalls / Out of scope; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; `node scripts/check-plan.mjs --touches-diff T-P6-75` → 24 paths, all inside touches on main (the `vitest.config.ts` hunk is `SPAWNING_TESTS` membership only). Deviations judged: (1) fresh claim, consistent with main; (2) the two `plan(amend)` commits are on main under the lock; (3) `effects.ts` and the `new Date(x)` holds-nothing rule are needed (without them the tempo shape is `TSL-E301`) and are spec'd in 007 §1; checked that `refineMutationEffects` only drops a parameter the conservative facts mark and the fresh facts do not, and every reason the lowering's `effectSummary` has (a depth ≥ 1 assignment rooted at a parameter) is also in the fresh facts' `direct`, so no real mutation is dropped; (4)/(5) accepted (conservative / determinism-only; `scripts/check-extract-callers.mjs` keeps every other consumer behind `extract.ts`); (6) accepted. "Never across a method": method calls lower to no `call` (probe: `c.fresh()` is `TSL-E213`), so a method in the set is unreachable.
- Acceptance re-run (clean branch checkout, load 6-12): `npx vitest run packages/front/test/call-result-provenance.test.ts` → 6/6 exit 0; `npx vitest run packages/translate/test/call-result-provenance.test.ts` → 4/4 exit 0; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (5 registries, 288 links, 340/340); `node scripts/tsl-census.mjs --corpus generality --check` → exit 0.
- Independent probes (throwaway fixtures under `.tmp/`, `extractProgram` + `programFreshResults`): a fresh local stored into a record pushed into a parameter (`f1`) → callee refused `TSL-E313`, caller `TSL-E217`; a local also held by another local (`[d]`) → not fresh; a local passed to a storing helper → `TSL-E217`; a local reassigned to a parameter on one path → not fresh, caller `TSL-E313`; `new Map()` + `set(k, p)` returned → not fresh, caller `TSL-E313`; a spread copy of a parameter array → not fresh. No unsound admission found. Pre-existing (not this task's, same on main by code reading: `Object.freeze` is a returns-operand `libCall`, unchanged here): `const xs = Object.freeze([1, 2]) as number[]; xs.push(3)` is admitted as a local builder although Node throws `TypeError`; this task lets the same value arrive through a fresh-result call (`f11`). Worth a follow-up task on `isFreshStorage` vs writability for builders (R-InteriorAssignment already guards it with `isPlainRecordAllocation`).
- Reviewer mutations (hand-applied, restored with `git checkout`; killing test `packages/front/test/call-result-provenance.test.ts` unless named): R1 fixpoint uses `isFreshStorage` instead of `isUniquelyOwned` → killed; R3 `spurious` always empty → killed; R5 a fresh call's result holds its arguments → killed; R9 extract re-judgement under no fresh results → killed; R16 escape check dropped from `ownedOnlyReturned` → killed; R18 `isDateConstructor` ignores the owner (every constructor holds nothing) → survived the two T-P6-75/T-P6-53 files, killed by `npx vitest run packages/front`. Survivors: R2 (drop the `l:` prefix test in `ownedOnlyReturned`) equivalent: a non-local `var` is never in `facts.allocated`; R17 (drop `placement === "constructor"`) equivalent: no other `Date` row has member `constructor`; R15 (`for…of` element sources ignore the fact) precision only, conservative; R14 (drop `!held.unknown` in `ownedOnlyReturned`) defensive: an unknown-origin content without a local root needs module state (`TSL-E244`/`TSL-E217` first, probe `hold()`), a function-value call or a `fill`, and the caller can only reach the contents through element writes the builder rule refuses; no reachable unsound input found, a test row for it would be welcome (non-blocking).
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0 (759 tasks, 20 warnings: stale tracker by design and other tasks).
- Pre-merge gate (§9 step 5, tree 938bea4e4 = main 2e5e33f30 + branch, load 10-12): `npx vitest run packages/front` 182 files 9010/9010 exit 0; `npx vitest run packages/translate` 206 files 3323/3323 exit 0; `npx vitest run tests/vitest-projects.test.ts packages/translate/test/date-setters-local.test.ts` 11/11 exit 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` one per command for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 83-builtin-ids, 88-census-generality-fresh: each exit 0.
- R4: the only listed regenerated artifact is `.reports/tsl/census/generality/**`; its `--check` (and step 88) pass on the tree, nothing to regenerate. No TSIR golden, Lean corpus or digest listed or changed.
- Hubs: none held. Flakes: none.
- Full gate: not run by the reviewer (merge train §9.1; not a solo exception: the `vitest.config.ts` change is `SPAWNING_TESTS` membership only, priority normal, not an exit task). baseline-only: n/a until the train's run.
- Verdict: approved (train)
train: ready

### 2026-12-18T21:15Z · wf114-train-3 · review → done
- Train wf114-train-3 (§9.1) carried T-P6-75 alone at cace2a569 (stack = fast-forward of main 2e5e33f30, no rebase needed; main unmoved during the gate). R4: the only listed regenerated artifact is `.reports/tsl/census/generality/**`; `node scripts/tsl-census.mjs --corpus generality --check` exit 0 on the stack top, nothing to regenerate, no regeneration commit. No TSIR golden, Lean corpus or digest listed.
- full gate: train wf114-train-3, `pnpm check` exit 0 ("run-check: all steps passed"; Test Files 1 failed | 594 passed, Tests 3 failed | 17480 passed: the 3 failures are the baseline KNOWN-FAILURE evaluate-decision.differential tests, baseline-only; load 4-18 during the run). Ticks "`pnpm check` exits 0".
- Flakes: none.
