---
id: T-P2-155
title: "Front refusal-guard mutation census: every mutant that removes, inverts or empties a TSL-E emission guard in front is detected or registered equivalent (100 %, KPI-GATES P2 row 11, D-16)"
phase: P2
lane: front
status: review
owner: wf89-impl-T-P2-155
claimed_at: "2026-12-16T02:45Z"
size: M
priority: critical-path
depends_on: [T-P2-94, T-P2-96, T-P2-109, T-P2-154, T-P2-156]
human_gate: null
touches:
  - "scripts/mutation-guard-census.mjs"
  - "scripts/mutation-runner.mjs"
  - "scripts/mutation-policy.mjs"
  - "tests/mutation-guard-census.test.ts"
  - "tests/mutation-gate.test.ts"
  - "tests/mutation-runner.test.ts"
  - "tests/fixtures/mutation-guard-census/**"
  - "packages/front/test/mutation-guard-*.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P2-155 — Front refusal-guard mutation census

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Decision:** [D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md) decision 2(b); [KPI-GATES](../../../KPI-GATES.md) P2 row 11 (hard, at P2 exit and every later exit and release). **§7 exception (a):** the diff touches `scripts/**`, so this is a solo merge with the implementer's one full check.

## Goal

A committed AST selector picks, from the T-P2-94 enumeration of **every** `packages/front/src` file, each mutant that removes, inverts or empties a condition or block controlling a TSL-E diagnostic emission (following a called predicate's returns one level deep). A runner **guard-census** job (T-P2-156) executes that set R through the seeded re-run primitive at full scope at a commit and publishes a census record on `mutation-ledger`; step 67 reads the record at the exit commit and requires 100 % of R detected or listed in `.plan/mutation-equivalents.json`.

## Why

D-16 makes front-rest (lowering, types, tsapi and the rest) advisory. Its one place where a silent acceptance could hide is an admission guard: a mutant that drops a refusal makes the translator accept code it should refuse. The census covers those guards in every front file at 100 %, which is stronger for them than an aggregate ≥ 80 that tolerates 20 % survivors. The census does not cover analysis-internal mutants; those stay under the front-core attestation (D-16, the T-P2-132 fixpoint survivors).

## Read first

- D-16 decision 2 and Dissent (the census cost estimate and its 150 machine-h panel trigger).
- `scripts/mutation-enumerate.mjs` (T-P2-94: mutant keys, locations, mutators); `scripts/mutation-ledger.mjs` (the seeded primitive, D-15 decision 4); the runner job spool (T-P2-156); `scripts/mutation-policy.mjs` (the census hook T-P2-154 left).
- `packages/front/src/diagnostics.ts` and the TSL-E emission sites (`grep -rn "TSL-E" packages/front/src`); spec 008 (TSL diagnostics).

## Deliverables

1. `scripts/mutation-guard-census.mjs`: the selector over an enumeration (TypeScript AST at the enumerated commit): a TSL-E emission site is a call that emits a TSL-E diagnostic; its guards are the enclosing conditions and blocks that control reaching it, plus the return expressions of a predicate it calls, one level deep. Selected mutants: those that remove, invert or empty such a condition or block. Output: the set R (mutant keys) and, per TSL-E site, its selected mutants; a site with zero selected mutants is a census failure.
2. The runner `guard-census` job kind (on T-P2-156's spool), publishing a census record (commit, input hash, |R|, detected, registered equivalents, survivors by key, per-site table, report sha256).
3. Step 67 reads the census record at the exit commit (the hook from T-P2-154): 100 % or fail.
4. Moved to [T-P2-162](T-P2-162-front-guard-census-record.md) (reviewer F4, 2026-12-16): the kills of the first census's survivors (they need main's runner to carry this task's selector).

## Instructions

1. Tests of the selector first, on small fixture sources (`tests/fixtures/mutation-guard-census/`): a guarded emission, an `else` emission, an early-return guard, a predicate called one level deep, a site with no guard (failure). Never run Stryker in tests or in this session.
2. Before the first full census, have the runner project its cost (survey projection); if it projects above about **150 machine-h**, stop and report (§10): it returns to a panel rather than being sampled (D-16 Dissent).
3. The census runs only on the runner (D-16 decision 3; PROTOCOL §14).

## Acceptance criteria

- [x] selector tests pass on the fixtures above — `npx vitest run tests/mutation-guard-census.test.ts`
- [x] a planted test deletion that leaves a guard untested makes the census fail (fixture-level test, no Stryker)
- Moved to [T-P2-162](T-P2-162-front-guard-census-record.md) (reviewer F4, 2026-12-16): a runner census record at a `main` commit after the merge showing 100 %, and the re-confirmation of the line-4 sample against its evidence.
- [ ] the §9 reviewer samples 20 selected mutants and 5 TSL-E sites and confirms each selection by reading the source (cite them)
- [ ] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's, or the merge train §9.1)

## Pitfalls

- A registered equivalent needs §9 review and counts toward front's 2 % stop (D-15 decision 10).
- Do not sample R and do not use `ignoreStatic` for the census score.
- `// Stryker disable` stays forbidden.

## Out of scope

- front-core's ≥ 80 attestation (T-P2-64); the job spool itself (T-P2-156); the scope file (T-P2-154).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-14 · orchestrator · created
- 2026-12-14 orchestrator: filed (D-16).

### 2026-12-16 · orchestrator (plan-editor-d20) · note (D-20; no change to scope or acceptance)
- [D-20](../../../../.tasks/decisions/D-20-front-core-cost-calibration.md) (owner-delegated agent panel, 2026-12-16) rejected panelist 3's census-only binding at exits. Its **polarity-register** idea (registering, per guard mutant, which polarity of the guarded condition the census must see detected) is recorded here as a **possible later extension only, not adopted**: this task's selection, its 100 % bar and its acceptance are unchanged.

### 2026-12-16T05:50Z · wf89-impl-T-P2-155 · claimed → in-progress → review
- Did: claim `3a6c87b90`; §6.3 amendment `78f14b2c8` (touches + `tests/mutation-gate.test.ts`, `tests/mutation-runner.test.ts`, checked free under the lock); branch `tsl/T-P2-155-front-refusal-guard-census` (`5adc989e9`, `73caae601`). No Stryker-class process started (§14, D-16).
  - `scripts/mutation-guard-census.mjs` (new): the AST selector (TypeScript 7 API, one parse of every `packages/front/src` file at the commit). Site = a `TSL-E###` literal in a value position inside a function (not a type, not a property name), or a reference inside a function to a module-level `const X = "TSL-E…"` (same file, or a named relative import). Guards, walking from the site to its function: `if`/`?:`/`while`/`do`/`for` conditions and branch blocks, the left operand and the expression of an enclosing `&&`/`||`/`??`, `for…of`/`for…in`/`try`/`catch` blocks, the enclosing `case`, the function body block, the enclosing arrow, and every early exit (a preceding `if` whose branch returns/throws/breaks/continues outside nested functions: its condition and exiting block). Predicates one level: identifier calls in a guard condition resolving to a same-file function or a named import from a front file add their return expressions. Selected: ConditionalExpression/EqualityOperator/LogicalOperator/BooleanLiteral mutants inside a condition; BlockStatement / case ConditionalExpression / LogicalOperator / ArrowFunction mutants exactly at a block / case / short-circuit / arrow. `censusVerdict` (100 % detected — Killed not by flaky tests only, or Hit-limit Timeout — or registered equivalent applicable at the commit; any site with no selected mutant fails), `censusProblem` (step 67 reader: newest published guard-census job record of front at HEAD's front input hash; report/evidence sha256 re-checked; evidence kind/commit/package; census set == selection recomputed at HEAD over the evidence enumeration; verdict re-derived from the report and HEAD's register). CLI `--sites` / `--plan <enumeration>`.
  - `scripts/mutation-runner.mjs`: a census job may omit `mutants` (the runner selects R at the job commit; front only; empty R refused) and `seed` (no seed). Fixed a cost undercount: the projection now counts every mutant the seeded run executes (R plus every enumerated mutant the seed does not hold), and records R's own share as `targetsProjection`. Records carry `mutants` (R), `selection` (per-site table, failures) and `verdict` (complete, detected, equivalents, survivors by key, per-site counts).
  - `scripts/mutation-policy.mjs`: the `censusProblem` stub ("has not landed") is replaced by the reader; `evaluate` passes HEAD's front input hash and versions.
  - Tests: `tests/mutation-guard-census.test.ts` (18; fixtures `tests/fixtures/mutation-guard-census/{guarded,predicates}.ts`: guarded emission, else emission, early-return guard, predicate one level deep (same file + imported, not two levels, not a nested function's return), site with no guard mutant = failure, switch/loops/short-circuit/try/catch/for, literal in a condition, every real front site has ≥ 1 guard region, planted test deletion → survivor named, equivalents, detection rule, CLI). `tests/mutation-runner.test.ts` +2 (selector-chosen unseeded census end to end with fake stages, projection-above-stop-line, refusals; the step-67 reader on the runner-published record: complete → null, planted deletion → not complete, tampered sha/evidence/set refused, a later front commit → missing). `tests/mutation-gate.test.ts` exit-census test now expects the reader's "no published guard-census record … at the input hash" message. `vitest.config.ts`: SPAWNING_TESTS + `tests/mutation-guard-census.test.ts` (membership only).
- Acceptance:
  - `npx vitest run tests/mutation-guard-census.test.ts` → exit 0, 18 passed
  - planted test deletion: `censusVerdict` test "a planted test deletion …" and the runner end-to-end case (`npx vitest run tests/mutation-runner.test.ts -t T-P2-155` → 2 passed) — the deleted killer leaves the if-block mutant Survived; verdict and step-67 reader fail naming it
  - runner census record at a `main` commit after the merge: NOT MET, cannot precede the merge — see Deviation 1
  - reviewer sampling of 20 mutants / 5 sites: reviewer's (needs a real enumeration: the census record's evidence); sites can be sampled now with `node scripts/mutation-guard-census.mjs --sites --json` (405 sites)
  - `pnpm check` (§7 exception (a), implementer's one run, at `73caae601`, load 23.91 at start) → exit 0, `run-check: all steps passed`; vitest 3 failed | 16783 passed — the 3 known `evaluate-decision.differential` KNOWN-FAILUREs only. baseline-only: yes
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0; `node scripts/check-plan.mjs --touches-diff T-P2-155` → 0 (10 paths, all inside touches on main); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 67-mutation-policy` → ok; `npx vitest run tests/mutation-guard-census.test.ts tests/mutation-runner.test.ts tests/mutation-gate.test.ts tests/mutation-runner-calibration.test.ts tests/mutation-scope.test.ts tests/vitest-projects.test.ts` → 6 files, 251 passed.
- Implementer mutations (36/36 killed; each applied alone, targeted file run, restored):
  - M1 type-position literal kept as site, M2 property-name literal kept, M3 constant-name declarations/property accesses kept → "finds the TSL-E emission sites …"
  - M4 site inside an `if` condition guarded by that `if` → "a literal inside an `if` condition …"; M5 ternary condition dropped → "a conditional expression guards its arms …"
  - M6 short-circuit, M7 while block, M8 for condition, M9 for-of block, M10 try block, M11 catch block, M12 case clause dropped → "switch cases, loops, short-circuits and try blocks …"
  - M13 non-exiting ifs counted as early exits, M14 exits inside nested functions counted → "an early-return guard …"
  - M15 nested-function returns counted as predicate returns, M16 predicates not followed, M17 imported predicates not followed → "a predicate called in a guard …"
  - M18 function body block dropped, M20 condition containment ignored, M21 block exactness ignored → "a guarded emission …"; M19 arrow region dropped → "every TSL-E site of the real front sources …"; M22 zero-mutant site not a failure → "a site with no selected guard mutant …"
  - M23 equivalents ignored → "a planted test deletion …"; M24 flaky-only kill counted, M25 Hit-limit Timeout not detected → "detected: …"
  - M26 report sha, M27 evidence sha, M28 evidence identity, M29 census-set comparison, M30 incomplete verdict accepted, M31 input-hash filter, M32 projection of targets only, M35 absent seed refused → runner "T-P2-155: a census naming no mutants and no seed …"; M33 selector package check, M34 empty selection accepted → "T-P2-155: a census naming no mutants refuses …"; M36 policy census always complete → gate "exit-census: …"
- Deviation 1 (§10 finding, for the orchestrator): acceptance line 3 and deliverable 4 cannot be done before this merge: the spool is executed by main's `scripts/mutation-runner.mjs` (the jobs unit runs from the primary checkout), whose census contract before this branch needs pre-computed `mutants` and a same-commit `seed`, and no front enumeration or report at a common commit exists on the ledger to compute them. After the merge the census is one spool job: `{ "id": "T-P2-155-census-1", "kind": "guard-census", "package": "front", "commit": "<merge commit>", "requester": "T-P2-155", "stopLine": 150 }` (no mutants, no seed). Proposal: the reviewer merges the code (solo, §7 exception (a)); the orchestrator files that job and a follow-up task (census record, kills in `packages/front/test/mutation-guard-*.test.ts`), or keeps T-P2-64 / T-P2-EXIT as the binding consumers (step 67 already fails every exit without a complete record).
- Deviation 2 (cost, D-16 Dissent, instruction 2): static estimate only (no runner projection possible yet): 405 sites, 1,439 distinct guard regions (806 conditions, 589 blocks, 20 cases, 19 arrows, 5 short-circuits), roughly 4,500 guard mutants. Unseeded at full scope the census runs all of front (far above 150 machine-h); even R alone at T-P2-124's covering time (~620 s netTime per mutant) × k 0.27 is ~200 worker-h. The first job's `projection-above-stop-line` record (stop line 150) will carry both figures (`projection`, `targetsProjection`); if above 150 it returns to a panel per D-16 (options: seed from the front-core attestation at the exit commit, a narrowed census run mutating only R's ranges, or the polarity register of D-20). The selector deliberately does not sample.
- Open: hubs none. Spec: none changed. Next: §9 review (solo).

### 2026-12-16 · wf89-impl-T-P2-155 · plan amendment on main (status unchanged)
- Reviewer F4 split: acceptance line 3 and deliverable 4 moved to [T-P2-162](T-P2-162-front-guard-census-record.md) (filed in this plan commit); T-P2-64 and T-P2-EXIT depend on T-P2-162.
