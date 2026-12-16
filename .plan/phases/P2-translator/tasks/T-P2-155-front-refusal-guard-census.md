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

### 2026-12-16T05:30Z · wf89-rev-T-P2-155 · review → in-progress (changes requested)
- Reviewed `75cf74178` (merge-base with main `a1a8b00e5`; main +6 plan-only commits). §9.1 step 1: tracker diff empty; `node scripts/check-plan.mjs --touches-diff T-P2-155` → 0 (10 paths inside touches on main); no overlap with an active task's touches. §7 exception (a) applies (scripts/**): this is a solo merge once approved.
- Acceptance re-run: `npx vitest run tests/mutation-guard-census.test.ts` → 18 passed; `npx vitest run tests/mutation-runner.test.ts -t T-P2-155` → 2 passed. Cheap gates: `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0; step `67-mutation-policy` ok; `tests/vitest-projects.test.ts` + census test 25 passed. Full `pnpm check` not run (bounce).
- Sampling (acceptance line 4), reviewer-chosen deterministically (sha256("T-P2-155" + id), first k), each confirmed by reading the source:
  - 5 sites (`--sites --json` at the branch head): `lower/receiver-mutation.ts:284:28 TSL-E314` (early exit `first === undefined`, body); `adapters/effect.ts:878:28 TSL-E401` (if 877 incl. `&&`, predicate `stringLiteral` returns 134/135/137, early exits 871/874, body); `adapters/async.ts:297:28 TSL-E406` (if 296 + block, early exit 293 without block since its branch is a bare return, body); `types.ts:1853:9 TSL-E123` (if 1850 + block, early exit 1842 + predicate `isDiagnostic` 850, if 1840 + block, early exits 1821/1828 + blocks, body); `lower/default-params.ts:53:28 TSL-E230` (if 52 + block, early exits 49/51, body). All 5 correct.
  - 20 selected mutants: no front enumeration exists on the ledger (only T-P2-151's trust.ts + visited-set.ts, which hold no site), so the reviewer built a pseudo-enumeration of the 5 sampled files with Stryker's instrumenter in-process (parse only, no dry run, no test run; 8,935 mutants, R 1,728, 0 zero-mutant sites in those files) and picked 20 of R: types.ts 1981:9 CE true, 1576:9 CE true, 1850:55 EqOp, 3358:27 Block, 3012:131 Block (fn body), 2480:9 CE true, 3682:9 LogOp, 1111:7 CE true, 4251:7 CE true; effect.ts 883:9 CE false, 1010:50 EqOp, 584:34 EqOp (early exit), 793:125 Block, 909:11 EqOp, 971:9 CE false, 1019:9 EqOp; async.ts 204:10 LogOp (predicate return of `isModuleMutableBinding`, site 276), 431:29 LogOp, 154:10 EqOp (predicate `isEsPromise`, site 345), 414:9 CE false. All 20 are guard mutants of the named sites per the selector's definition. This is not a runner enumeration: re-confirm on the census record's evidence when it exists.
- Reviewer mutations (23 applied, 9 killed, 14 survived the three whole files `tests/mutation-guard-census.test.ts tests/mutation-runner.test.ts tests/mutation-gate.test.ts`, 224 tests). Killed: R2 `within` end check, R6 index.ts import, R10 if branch block, R11 evidence commit, R12 any-record accepted, R18 verdict polarity, R19 seed validation, R20 not-re-run check, R24 try block. Survivors, with their effect on the real front sites (`--sites` diff):
  - R1 EXIT_KINDS = return only (throw/break/continue early exits ignored) → **53 real sites lose guard regions**; R7 `if (statement === child) break` → `continue` (exiting ifs AFTER the site counted) → **240 real sites gain regions**; R15 `break` → `continue` at the innermost function (outer functions' guards added) → **24 real sites change**; R14 predicates followed inside callbacks of a condition → 7 real sites change; R5 `default:` clause dropped → 2 real sites (expr.ts:196, stmt.ts:201) lose their case region; R3 `logical` region without ConditionalExpression, R9 `do` dropped, R8 SITE_CODE loosened to /^TSL-E/ → no real-front change today, untested logic.
  - R13 an invalid register still applies its entries (`validateRegister` guard removed); R23 the census-set check compares only lengths (a same-size, different set passes); R16 `--json` without `commit`; R17 CLI exits 0 with zero-mutant sites.
  - Equivalent (no action): R4 non-published records read (they fail on missing blobs, so only the message changes); R21 policy passes no hash (the reader computes the same input hash).
- Probe defect: `node scripts/mutation-guard-census.mjs --sites --json | wc -c` → 65536 (the file form gives 1,308,764 bytes). `process.exit(main(...))` exits before an async pipe write drains, so the JSON is cut at 64 KiB whenever stdout is a pipe. That includes the `--sites --json` command this handoff tells the reviewer to use.
- Deviations: (1) is real. Main's runner cannot take an unselected census job, and agents may not enumerate (§14), so acceptance line 3 and deliverable 4 cannot happen before the merge. The task cannot reach `done` with them unticked (§7). Before re-review, the orchestrator should split them into a follow-up task by plan commit: amend T-P2-155's acceptance, file the census-record and kills task, and make T-P2-64 / T-P2-EXIT depend on it. Alternatively mark this task blocked per §10. (2) The cost note is accepted: the first job will stop at its projection and go to a panel. (3) The sampling is done above.
- Findings (checklist):
  - [ ] F1 Add selector fixture tests that kill R1 (a `throw`, a `break` and a `continue` early exit), R7 (an exiting `if` after the site is not a guard), R15 (a site in a nested arrow or function is not guarded by the outer function's conditions), R5 (a `default:` clause emission), R14 (state and test whether a call inside a callback in a condition is followed), R3 (a site in the right operand of `a && …` outside any condition: the ConditionalExpression mutant at the `&&` is selected), R9 (`do … while`) and R8 (`"TSL-E1234"` / `"TSL-E12"` are not sites).
  - [ ] F2 Reader tests: a same-size, different census set is refused (R23), and an invalid register applies no equivalent (R13).
  - [ ] F3 CLI: replace `process.exit(main(...))` with `process.exitCode = main(...)`, or drain stdout first, so piped output is complete. Add a spawned test that pipes `--sites --json` (over 64 KiB) and parses it. Also test the exit code 1 on zero-mutant sites (R17) and the `commit` field of `--plan --json` (R16).
  - [ ] F4 Settle the acceptance line 3 / deliverable 4 split by plan commit (orchestrator) before re-review (see Deviations).
- baseline-only: n/a (no full gate run; bounce before §9 step 5).

### 2026-12-16 · wf89-impl-T-P2-155 · plan amendment on main (status unchanged)
- Reviewer F4 split: acceptance line 3 and deliverable 4 moved to [T-P2-162](T-P2-162-front-guard-census-record.md) (filed in this plan commit); T-P2-64 and T-P2-EXIT depend on T-P2-162.

### 2026-12-16T05:30Z · wf89-impl-T-P2-155 · in-progress → review (answers to F1-F4)
- Did (branch rebased onto main `72023989a`; commits `eb4315615`, `992a2271f`):
  - [x] F1 `tests/mutation-guard-census.test.ts` gets a new fixture test, "early exits by throw, continue and break guard what follows them; …". It covers a `throw` early exit (R1), `continue` and `break` early exits in a `for…of` (R1), an exiting `if` AFTER the site, which must not count (R7), a site in a nested arrow guarded by that arrow only (R15), a predicate called inside a callback in a condition, which is not followed (R14), a `default:` emission with its case region (R5), `do … while` (R9), and `"TSL-E1234"`, `"TSL-E12"`, `"TSL-W123"` and `"xTSL-E128"`, which are not sites (R8). A second new test, "a short-circuit region is selected by its LogicalOperator and its ConditionalExpression mutants …", checks a site in the right operand of `ok && …` outside any condition (R3); the `selects` unit test also gains the `logical` + ConditionalExpression and EqualityOperator rows. The rule that a callback's callee is not followed is now in the script header.
  - [x] F2 R23: `tests/mutation-runner.test.ts` (the T-P2-155 reader case) refuses a census set of the same size with other content. R13: a new describe, "the equivalence register the census applies", shows that a valid register applies its entry, and that an invalid register (empty `reviewedBy`, or an extra top-level field), a null register or a void entry applies none. **This test found a real bug.** `equivalentKeys` called `.map` on the `{ applicable, void }` object that `applicableEntries` returns, so any valid non-empty register would have thrown, both in step 67's reader and in the runner's census verdict. Fixed to `.applicable.map(entryKey)`. The committed register is empty today, so nothing on main hit it.
  - [x] F3 `scripts/mutation-guard-census.mjs` now ends with `process.exitCode = main(...)`, so a piped write drains before exit. `node scripts/mutation-guard-census.mjs --sites --json | wc -c` → 1308764, the same as the file form. New tests: "a piped stdout gets the whole output: …" spawns the CLI with a pipe over the real front sources (more than 256 KiB) and parses the output. "--plan: exit 0 with every site measured, exit 1 naming a site with no selected guard mutant; --json carries the commit" runs `main` over a throwaway git repo of the fixtures and covers R16 and R17. Not changed, out of the finding: `scripts/mutation-runner.mjs` still ends in `process.exit(status)` after an async main; its output is short status lines.
  - [x] F4 Plan commit `72023989a` (§5 lock, both trackers, `--check-trackers` → 0). It files [T-P2-162](T-P2-162-front-guard-census-record.md) (the census record at a main commit after this merge, the re-confirmation of the line-4 sample against its evidence, and the kills), moves this task's acceptance line 3 and deliverable 4 there, and adds T-P2-162 to the `depends_on` of T-P2-64 and T-P2-EXIT (both `todo`). I made this commit as the implementer, following the reviewer's recommended option (my prompt said "fix every finding"). Rebase conflicts in this file (acceptance ticks, handoff order) were resolved by keeping both sides.
- Acceptance:
  - `npx vitest run tests/mutation-guard-census.test.ts` → 23 passed
  - planted test deletion: unchanged; `npx vitest run tests/mutation-runner.test.ts -t T-P2-155` → 2 passed
  - census record: moved to T-P2-162 (F4)
  - reviewer sample: done by the reviewer (2026-12-16T05:30Z entry)
  - `pnpm check`: deferred to §9 step 5 (solo, §7 exception (a)). My one full run was green at `73caae601` (baseline-only: yes). §7 allows a second run only to confirm a fix of a failure the first run found, and it found none.
- Cheap gates (after the rebase, load 9.88): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (733 tasks valid); `node scripts/check-plan.mjs --touches-diff T-P2-155` → 0 (10 paths, all inside touches on main); tracker diff vs main empty; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 67-mutation-policy` → all steps passed; `npx vitest run tests/mutation-guard-census.test.ts tests/mutation-runner.test.ts tests/mutation-gate.test.ts tests/mutation-runner-calibration.test.ts tests/mutation-scope.test.ts tests/vitest-projects.test.ts` → 6 files, 256 passed. No `packages/*` path in the diff, so there is no package suite.
- Implementer mutations on the fix (14/14 killed; each applied alone, the three files `tests/mutation-guard-census.test.ts tests/mutation-runner.test.ts tests/mutation-gate.test.ts` run, the file restored with `git checkout`):
  - R1 EXIT_KINDS = return only, R5 `default:` dropped, R7 `break`→`continue` at the site's statement, R8 SITE_CODE `/^TSL-E/`, R9 `do` dropped, R14 predicates followed inside callbacks, R15 `break`→`continue` at the innermost function → "early exits by throw, continue and break guard what follows them; …"
  - R3 logical without ConditionalExpression → "selects: …" and "a short-circuit region is selected by …"
  - R13 validateRegister guard removed, and `.applicable` replaced by the void entries → "a valid register applies its entries …"
  - R16 `--plan --json` without `commit`, R17 exit 0 despite failures → "--plan: exit 0 with every site measured, …"
  - R23 census set compared by length only → runner "T-P2-155: a census naming no mutants and no seed …"
  - F3 `process.exit(main(...))` restored → "a piped stdout gets the whole output: …"
- No Stryker-class process started (§14, D-16). Hubs: none. Spec: none changed.
- Open: none. Next: §9 re-review (solo, §7 exception (a)).

### 2026-12-16T06:20Z · wf89-rev-T-P2-155 · review → in-progress (changes requested, round 2)
- Reviewed `c4eb0ee47` (rebased on main `72023989a`). §9 step 1: tracker diff vs main empty; `node scripts/check-plan.mjs --touches-diff T-P2-155` → 0 (10 paths inside touches on main). The fix diff since `038bf7a24` is `scripts/mutation-guard-census.mjs` (header note, `equivalentKeys` → `.applicable.map`, `process.exitCode`), two test files and this file. `vitest.config.ts` hunk is SPAWNING_TESTS membership only. §7 exception (a) still applies (scripts/**): solo merge once approved.
- Deviations judged: (1) the implementer's F4 plan commit `72023989a` is acceptable: §6 step 5 lets any agent file missing work, it follows the round-1 recommendation, T-P2-162 exists with `depends_on: [T-P2-155]`, and T-P2-64 / T-P2-EXIT now depend on it; `check-plan` → 0 (733 tasks valid). (2) rebase resolution: the file reads correctly. (3) the shared `packages/front/test/mutation-guard-*.test.ts` touch is safe (T-P2-162 depends on T-P2-155). (4) `mutation-runner.mjs` `process.exit` after short status lines: accepted, out of scope. (5) noted, no Stryker used here either.
- Acceptance re-run: `npx vitest run tests/mutation-guard-census.test.ts tests/mutation-runner.test.ts tests/mutation-gate.test.ts` → 3 files, 229 passed; `npx vitest run tests/mutation-runner.test.ts -t T-P2-155` → 2 passed; `node scripts/mutation-guard-census.mjs --sites --json | wc -c` → 1308764 (F3 fixed). Line 4 (sample) stands from the round-1 entry; T-P2-162 re-confirms it on real evidence.
- Cheap gates (load 14.92): `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0; step `67-mutation-policy` all steps passed; `tests/vitest-projects.test.ts tests/mutation-runner-calibration.test.ts tests/mutation-scope.test.ts` 27 passed.
- Reviewer mutations (28 applied one at a time, the three files run, file restored; `git status` clean after). Killed 21: V1 throw not an exit, V2 break not an exit, V3 exits after the site counted, V4 walk past the innermost function, V5 `default:` dropped, V6 `do` dropped, V7/V8 SITE_CODE anchors, V9 logical without ConditionalExpression, V10 invalid register applied, V11 void entries applied, V12 `--plan --json` without commit, V13 `--plan` exit always 0, V14 `process.exit` restored, V15 census set compared by count, V16 callbacks followed for predicates, V17 `do` block not a region, V18 `--sites --json` without commit, V19 exits in nested functions counted, V31 module-level literal a site, V32 for-of block dropped. All round-1 findings F1-F3 are answered.
- Survivors, with their effect on the real front sites (`--sites --json` diff against the unmutated selector, 405 sites):
  - **V20** `[statement.thenStatement, statement.elseStatement]` → `[statement.thenStatement]` (an `if` whose **else** branch exits is not an early exit) → **10 real sites lose guard regions** (e.g. `lower/expr.ts:1456:28 TSL-E205`, `:1462:30 TSL-E209`, `:1502:82 TSL-E205`): R would silently omit those guards' mutants.
  - **V22** ConditionalExpression `if (child !== parent.condition)` removed (a site inside a ternary's own condition counted as guarded by it) → **2 real sites change** (`lower/expr.ts:2879:63 TSL-E100`, `lower/module.ts:1643:33 TSL-E122`). The `if` analogue (M4) is tested; the ternary one is not.
  - **V25** short-circuit `&& child === parent.right` removed (a site in the LEFT operand counted as guarded by its own `&&`) → **1 real site changes** (`lower/module.ts:1014:78 TSL-E218`).
  - V24 early exits in a `case`/`default` clause's statement list ignored, V28 an `export { X }` specifier counted as a site, V29 a class property declaration name counted as a site → no real-front change today, untested logic.
  - V23 CatchClause `child === parent.block` removed: equivalent (a catch binding cannot hold a site expression).
- Findings (checklist):
  - [ ] F5 Add selector fixture tests that kill V20 (an `if (c) { … } else { return }` before the site: its condition and the else block are regions), V22 (a site inside a ternary's condition is not guarded by that ternary), V25 (a site in the left operand of `&&`/`||`/`??` is not guarded by that short-circuit), V24 (an early-exit `if` earlier in the same `case` clause guards a later site in it), V28 (`export { CONST }` of a TSL-E constant is not a site) and V29 (a class property declared with a TSL-E name/value is handled as the header says). Record each as `mutation → killing test`.
- baseline-only: n/a (bounce before §9 step 5; no full gate run).

### 2026-12-16T06:55Z · wf89-impl-T-P2-155 · in-progress → review (answers to F5)
- Did (one test added, no selector logic changed):
  - [x] F5 `tests/mutation-guard-census.test.ts` gets a new fixture test, "an `if` whose else branch exits guards what follows; a site in a ternary's own condition or a short-circuit's left operand is not guarded by it; a case clause's early exit guards its later statements; export specifiers and class property names are not sites". Its inline fixture `packages/front/src/census/edges.ts` has: `if (x === 1) { x = 2 } else { return "no" }` before a site, whose regions must be exactly the condition, the else block and the function body, not the then block (V20); a site in a ternary's condition, `s === "TSL-E142" ? 1 : 2`, and one in the left operand of `&&`, `s !== "TSL-E143" && ok`, whose only region is the function body (V22, V25); an exiting `if` earlier in a `case 1:` clause, whose condition and block guard a later statement of that clause (V24); an `export { NAMED }` of a TSL-E constant inside a function body (V28); and a class inside a function with a `"TSL-E145"` property name, a property named after the constant and a `"TSL-E146"` field value (V29). The test checks the exact site list, so neither the specifier nor a property name is a site, and the field value is one. On V28: valid TypeScript never puts an `ExportSpecifier` inside a function, so the specifier check is never reached at a type-checked commit. The parser accepts an export declaration in a function body (only the checker refuses it), and that is how the fixture reaches the check.
- Implementer mutations on F5 (6/6 killed; each applied alone with my script `mutate-f5.py`, which runs `npx vitest run tests/mutation-guard-census.test.ts tests/mutation-runner.test.ts tests/mutation-gate.test.ts` and restores the file; `git status` after it shows only the test file changed):
  - V20 `[statement.thenStatement, statement.elseStatement]` → `[statement.thenStatement]` → "an `if` whose else branch exits guards what follows; …"
  - V22 `if (child !== parent.condition)` removed in the ConditionalExpression case → the same test
  - V24 case/default clause statement lists not scanned for early exits (`: null`) → the same test
  - V25 `&& child === parent.right` removed in the short-circuit case → the same test
  - V28 `&& parent?.kind !== K.ExportSpecifier` removed → the same test
  - V29 `PropertyDeclaration` dropped from the property-name check → the same test
  - V23 (CatchClause `child === parent.block`): equivalent as the reviewer judged (a catch binding holds no site expression); no test.
- Acceptance:
  - `npx vitest run tests/mutation-guard-census.test.ts` → 24 passed
  - planted test deletion: unchanged; it passes in the 6-file run below
  - census record: moved to T-P2-162 (F4)
  - reviewer sample: done by the reviewer (round-1 entry)
  - `pnpm check`: deferred to §9 step 5. I did not run a full check again: this round changes only a test file, and the §7 exception (a) run (green at `73caae601`, baseline-only: yes) found no failure to confirm.
- Cheap gates (load 17.49): `npx vitest run tests/mutation-guard-census.test.ts tests/mutation-runner.test.ts tests/mutation-gate.test.ts tests/mutation-runner-calibration.test.ts tests/mutation-scope.test.ts tests/vitest-projects.test.ts` → 6 files, 257 passed; `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (733 tasks valid; the stale-tracker warning is expected on a branch, §2); `node scripts/check-plan.mjs --touches-diff T-P2-155` → 0 (10 paths, all inside touches on main); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 67-mutation-policy` → all steps passed; tracker diff vs main is empty. No `packages/*` path is in the diff, so there is no package suite to run.
- Branch rebased onto main `d9cbc1d49` (a plan-only amend to T-P0-77).
- No Stryker-class process started (§14). Hubs: none. Spec: none changed.
- Open: none. Next: §9 re-review (solo, §7 exception (a)).

### 2026-12-16T06:15Z · wf89-rev-T-P2-155 · review → in-progress (changes requested, round 3)
- Reviewed `46a00a708` (rebased on main `d9cbc1d49`). §9 step 1: tracker diff vs main empty; `node scripts/check-plan.mjs --touches-diff T-P2-155` → 0 (10 paths inside touches on main). The round-3 diff since `bbf14dfff` is one new test in `tests/mutation-guard-census.test.ts` and this file; no selector logic changed. §7 exception (a) still applies (scripts/**): solo merge once approved. The V28 deviation (an `ExportSpecifier` inside a function is reachable only through parser-accepted, checker-refused syntax) is accepted: the fixture reaches the check and the test pins the behaviour.
- Acceptance re-run: `npx vitest run tests/mutation-guard-census.test.ts tests/mutation-runner.test.ts tests/mutation-gate.test.ts` → 3 files, 230 passed; `npx vitest run tests/mutation-runner.test.ts -t T-P2-155` → 2 passed. F5 answered: the new test kills V20, V22, V25 (independently re-probed below as W1, W2, W4).
- Cheap gates (load 17.80): `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0 (733 tasks valid, stale-tracker warning expected on a branch); step `67-mutation-policy` all steps passed.
- Reviewer mutations (14 applied one at a time to `scripts/mutation-guard-census.mjs`, the three files run, file restored; `git status` clean after), with the effect of each survivor on the real front sites (`--sites --json` diff against the unmutated selector, 405 sites). Killed 7: W1 ternary `child !== parent.condition` inverted; W2 short-circuit `child === parent.right` inverted; W3 non-exiting `if` branches counted as early exits; W4 exiting blocks of an early exit not added; W6 `PropertyAssignment` dropped from the property-name check; W8 `PropertyAccessExpression` dropped from the declaring check; W16 arrow region at `FunctionExpression` instead of `ArrowFunction`.
- Survivors:
  - **W9** early-exit scan `if (statement.kind !== K.IfStatement) continue` → `break` (the scan stops at the first non-`if` statement, so an exiting `if` separated from the site by any other statement is no longer a guard) → **263 of 405 real sites lose guard regions** (e.g. `adapters/async.ts:242:51 TSL-E406`, `:276:26 TSL-E308`, `:297:28 TSL-E406`; this is the round-1 sampled site whose early exit 293 is not adjacent). R would silently omit those guards' mutants and no test notices: every early-exit fixture puts the exiting `if` directly before the site's statement.
  - W5 `DefaultClause` statement list not scanned for early exits (only `CaseClause`); W10 a site in a `case` label's own expression gets its `case` region; W13 `ForStatement` region given to a site in the initializer/condition/incrementor (`child !== parent.initializer`); W14 a `finally` block not a region (`TryStatement` block only for `tryBlock`); W15 the function-body region added for a site outside the body (a parameter default) → no real-front change today, untested logic.
  - W7 `PropertySignature` dropped from the property-name check: equivalent (a `PropertySignature` sits only in an interface or type literal, which `inType` already excludes).
- Findings (checklist):
  - [ ] F6 Add a selector fixture test that kills W9: an exiting `if` followed by at least one non-`if` statement (e.g. `if (!ok) return null; const y = f(x); out.push("TSL-E…")`), whose condition and exiting block must be regions of the later site. Required: 263 real sites depend on this branch.
  - [ ] F7 Add fixture assertions that kill W5 (an early-exit `if` earlier in a `default:` clause guards a later statement of it), W10 (a site in a `case "TSL-E…":` label is not guarded by that `case`), W13 (a site in a `for` statement's initializer or incrementor gets no `for` condition/block region), W14 (a site in a `finally` block has that block as a region) and W15 (a site in a parameter default value does not get the function-body region). Record each as `mutation → killing test`.
- baseline-only: n/a (bounce before §9 step 5; no full gate run).

### 2026-12-16T07:18Z · wf91-impl-T-P2-155 (continuing for owner wf89-impl-T-P2-155) · in-progress → review (answers to F6, F7)
- Did: branch rebased onto main `4689cafe3` (clean). One new fixture test in `tests/mutation-guard-census.test.ts`, "an early exit guards a later site across other statements; a default clause's early exit …; a finally block guards what it holds" (inline fixture `packages/front/src/census/scan.ts`, exact region lists per site), and two selector corrections in `scripts/mutation-guard-census.mjs` that the new fixture exposed (header comment updated to match):
  - [x] F6 `separated`: `if (!ok) { return out }`, then `const y = x + 1` and `out.push(String(y))`, then `out.push("TSL-E150")`: regions exactly `!ok`, its exiting block and the function body.
  - [x] F7 W5 `defaultExit`: an exiting `if` earlier in a `default:` clause guards a later statement of it (case region, condition, block, body). W10 `inLabel`: a site in `case "TSL-E152":` has only the function body. W13 `forParts`: sites in a `for` initializer and condition have only the function body. W14 `withFinally`: the `finally` block is a region. W15 `paramDefault(code = "TSL-E157")`: no region (an arrow's default, `arrowDefault`, has its arrow only).
  - Selector fix 1 (case label): the early-exit scan ran over every statement of a `case` clause when the site was in the clause's label (the `statement === child` stop never matched), so an exiting `if` inside the clause became a guard of its label. Now the scan runs only when the child is one of the list's statements (`statements.includes(child)`).
  - Selector fix 2 (for incrementor, deviation from F7's wording, which asked for no `for` region for an incrementor site): the incrementor runs only after the condition held, so mutating the condition to `false` makes an incrementor site unreachable; by the guard definition the condition is its guard. The `for` case now adds the condition for a site in the body or the incrementor (`child === parent.statement || child === parent.incrementor`); initializer and condition sites get none, as F7 asks. The body block does not hold the incrementor, so no block region is added for it.
  - Real front effect: `node scripts/mutation-guard-census.mjs --sites --json` before (branch head `ecde06eaf` selector) and after, on the rebased tree: 406 sites each, 0 sites with changed regions (no real front site is in a case label, a for incrementor or a parameter default).
- Implementer mutations (8/8 killed; each applied alone by my script `mutate-r3.py`, which runs `npx vitest run tests/mutation-guard-census.test.ts` and restores the file; `git status` afterwards shows only my two edited files):
  - W9 early-exit scan `continue` → `break` → the new test (TSL-E150)
  - W5 `DefaultClause` dropped from the scanned statement lists → the new test (TSL-E151)
  - W10 `if (child !== parent.expression)` → `if (true)` before the case region → the new test (TSL-E152)
  - W10b `statements.includes(child)` dropped (selector fix 1 removed) → the new test (TSL-E152)
  - W13 `for` case condition → `child !== parent.initializer` → the new test (TSL-E154)
  - W13b `|| child === parent.incrementor` dropped (selector fix 2 removed) → the new test (TSL-E155)
  - W14 `try` block region only for `parent.tryBlock` → the new test (TSL-E156)
  - W15 `&& child === parent.body` dropped from the function-body region → the new test (TSL-E157)
  - W7 (`PropertySignature` in the property-name check): equivalent, as the reviewer judged; no test.
- Acceptance:
  - `npx vitest run tests/mutation-guard-census.test.ts` → 25 passed
  - planted test deletion: unchanged; passes in the 6-file run below
  - census record: moved to T-P2-162 (F4)
  - reviewer sample: the reviewer's (round-1 entry)
  - `pnpm check`: deferred to §9 step 5 (solo, §7 exception (a)). The implementer's one §7 (a) run was green at `73caae601` (baseline-only: yes); this round found no full-check failure to confirm, so no second run.
- Cheap gates (load 33.00 at the vitest start, 1-minute; no full check or Stryker started): `npx vitest run tests/mutation-guard-census.test.ts tests/mutation-runner.test.ts tests/mutation-gate.test.ts tests/mutation-runner-calibration.test.ts tests/mutation-scope.test.ts tests/vitest-projects.test.ts` → 6 files, 258 passed; `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (735 tasks valid; stale-tracker warning expected on a branch, §2); `node scripts/check-plan.mjs --touches-diff T-P2-155` → 0 (10 paths inside touches on main); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 67-mutation-policy` → all steps passed; tracker diff vs main empty. No `packages/*` path in the diff.
- No Stryker-class process started (§14). Hubs: none. Spec: none changed. Owner and claimed_at unchanged.
- Open: none. Next: §9 re-review (solo, §7 exception (a)).

### 2026-12-16T08:40Z · wf91-rev-T-P2-155 · review → in-progress (changes requested, round 4)
- Reviewed `6910aac28` (merge-base = main `4689cafe3`). §9 step 1: tracker diff vs main empty; `node scripts/check-plan.mjs --touches-diff T-P2-155` → 0 (10 paths inside touches on main); `vitest.config.ts` hunk is SPAWNING_TESTS membership only. Round-4 diff since `ecde06eaf`: `scripts/mutation-guard-census.mjs` (case-label scan guard `statements.includes(child)`, `for` incrementor guarded by the condition, header) and one new test. §7 exception (a) still applies (solo once approved).
- Deviations judged: (1) the `for` incrementor guarded by the loop condition is accepted: the incrementor runs only after the condition held, so the condition's `false` mutant makes the site unreachable (the guard definition); initializer and condition sites get no loop region, as F7 asked. (2) The case-label fix is correct: a label is evaluated before its clause's statements, so the clause's early exits cannot guard it. Both checked on the new fixture by reading.
- Acceptance re-run (load 37-45): `npx vitest run tests/mutation-guard-census.test.ts tests/mutation-runner.test.ts tests/mutation-gate.test.ts tests/mutation-runner-calibration.test.ts tests/mutation-scope.test.ts tests/vitest-projects.test.ts` → 6 files, 258 passed; `npx vitest run tests/mutation-runner.test.ts -t T-P2-155` → 2 passed. F6/F7 answered (W9, W5, W10, W13, W14, W15 pinned by the new test; independently re-probed below as X1, X7).
- Cheap gates: `node scripts/check-plan.mjs` → 0 (735 valid; stale-tracker warning expected on a branch); `node scripts/check-front-hygiene.mjs` → 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 67-mutation-policy` → all steps passed. Typecheck not run (bounce).
- Reviewer mutations (15 applied one at a time to `scripts/mutation-guard-census.mjs`, `tests/mutation-guard-census.test.ts` run, file restored; `git status` clean after). Killed 9: X1 incrementor → initializer guarded; X2 `for` body block dropped; X3 `for(;;)` undefined-condition check dropped; X7 arrow region only for the body; X8 ternary `whenFalse` arm unguarded; X9 `if` branch block dropped; X12 exits inside nested functions counted; X14 arrow expression body not a predicate return; X15 imported predicates not followed.
- Survivors, with their effect on the real front sites (`--sites --json` diff against the unmutated selector, 406 sites):
  - **X6** `BarBarToken` removed from SHORT_CIRCUIT (`||` no longer a short-circuit guard) → **2 real sites lose regions** (`lower/expr.ts:1312:55 TSL-E100`, `:1325:55 TSL-E100`).
  - **X5** `QuestionQuestionToken` removed from SHORT_CIRCUIT (`??` no guard) → **1 real site loses regions** (`lower/expr.ts:1899:72 TSL-E201`). Every short-circuit fixture uses `&&`.
  - X4 `while`/`do` region given to a site in the loop's own condition (`child !== parent.expression` → `true`); X10 `for…of`/`for…in` body block given to a site in the iterated expression → no real-front change today, untested.
  - X11 SourceFile statement list dropped from the early-exit scan; X13 `Block` stop removed from `inType`: equivalent (the walk stops at the innermost function before any SourceFile; no type node holds a Block without a function between).
- Probe at the public interface (new finding): the early-exit rule only looks at `if` statements that are direct siblings in an enclosing list. An exiting `if` nested in a preceding loop, block, `try` or `switch` is not a guard, although it controls reaching the site exactly like a sibling early exit. My probe (`rev-gap.mjs`, my private dir: a site literal, walk to the function, any preceding sibling that is not an `if` and holds a `return`/`throw` outside nested functions) finds **24 real front sites**, e.g. `lower/expr.ts:1683 TSL-E214` after the `for…of` at 1669 holding `if (isDiagnostic(lowered)) return lowered`; `lower/stmt.ts:879 TSL-E235` after the loop at 847 (`return lowered` at 853/871); `types.ts:1958/1965/1968/1972` after the loop at 1905; `lower/module.ts:1347/1357/1404` after the loop at 1308 (`return defaulted`, `return mapped`); `types.ts` returns at 2004, 2148-2274, 2352, 3111. Inverting such an `isDiagnostic(lowered)` check returns a non-refusal before the later refusal (a silent acceptance), the case D-16 decision 2(b) targets, and the selector already counts the same check when it is a sibling `if`. Because step 67 compares the census set with the selection recomputed at HEAD, a selector change after T-P2-162's census run invalidates that record, so it must be settled before the merge.
- Findings (checklist):
  - [ ] F8 Add fixture assertions that kill X6 and X5: a site in the right operand of `a || "TSL-E…"` and of `a ?? "TSL-E…"` has the left operand as a condition and the `logical` region (3 real sites depend on them). Also pin X4 (a site in a `while`/`do` condition is not guarded by that loop) and X10 (a site in a `for…of` iterated expression gets no body block). Record each as `mutation → killing test`.
  - [ ] F9 Extend the early-exit rule to exits nested in a preceding sibling statement of any kind (loop, block, `try`, `switch`, labelled statement): every `if` inside it, outside nested functions, whose branch holds a `return` or `throw` (and a `break`/`continue` only if its target encloses the site; or justify an over-approximation), adds its condition and its exiting block as guards. Add a fixture (a `for…of` holding `if (isDiagnostic(x)) return x` before a site; a nested `break` that only leaves the inner loop is not a guard), update the header, report the `--sites` diff on real front (expected ≈ 24 sites gain regions) and the new static R estimate for the cost note. If you judge the rule should stay as is, record that with evidence per §10 instead; do not leave it silent.
- baseline-only: n/a (bounce before §9 step 5; no full gate run).

### 2026-12-16T07:35Z · wf91-impl-T-P2-155 (continuing for owner wf89-impl-T-P2-155) · in-progress → review (answers to F8, F9)
- Did: no rebase needed (merge-base = main `4689cafe3`). Two new fixture tests in `tests/mutation-guard-census.test.ts` and the extended early-exit rule in `scripts/mutation-guard-census.mjs` (header comment rewritten for it):
  - [x] F8 test "`||` and `??` guard their right operand; a site in a loop's own condition or iterated expression is not guarded by that loop" (inline fixture `census/operands.ts`, exact region lists): `a || "TSL-E170"` and `b ?? "TSL-E171"` have exactly the left operand (condition), the `logical` region and the function body; sites in a `while` condition, a `do` condition, a `for…of` and a `for…in` iterated expression have only the function body.
  - [x] F9 rule (taken, not recorded as §10): for every statement S before the site's statement in an enclosing block or `case`/`default` list, every `if` in S (S itself or nested at any depth, outside nested functions) whose branch holds an exit leaving S past its end adds its condition and exiting branch block. "Leaves S": a `return` always; a `throw` unless a `try` block with a `catch` inside S (or S itself) holds it (a throw from a `catch` block or through a `finally`-only `try` leaves); a `break`/`continue` when its target (its label, else the innermost loop, or `switch` for `break`) is outside S, hence encloses the site. This is precise, not an over-approximation: every ancestor of S below the list is the list itself, so a target or handler outside S also encloses the site. It also tightens the round-4 sibling rule: a sibling `if` whose only exit is a `break` of a loop nested in its branch is no longer a guard (no real site changed by that: 0 regions lost). Known under-approximation, stated in the header: a rethrow from the `catch` of a try that caught the throw is not followed; exits not under an `if` (a `switch` case's return, a loop condition) stay out, as in the sibling rule.
  - [x] F9 test "an early exit nested in a preceding statement (…) guards the site when it leaves that statement past its end; a break that leaves only a nested loop or switch, and a throw its own try catches, do not" (inline fixture `census/nested.ts`): a `for…of` holding `if (isBad(x)) return x` (condition, the predicate's return one level deep, the exiting block); an inner-loop `break` and a `switch` `break` are not guards, a `continue` inside the `switch` is; `continue outer` from a labelled inner loop is; a bare block's return, a nested `if`'s throw with its enclosing `if`, a throw from a `catch`, a throw through a `finally`-only `try` are; a throw its own `try` catches and a callback's return are not.
  - Real front `--sites --json` diff (round-4 selector at `aed5968b6` vs this one, my `diff-sites.mjs`): 406 sites both, **125 sites gain regions (+1,217 region entries), 0 lose any**. Split: 24 sites gain from `if`s nested in a non-`if` preceding statement (the reviewer's 24 exactly: a variant that only adds those gives 24 sites, +175, incl. `lower/expr.ts:1683:80 TSL-E214` +`isDiagnostic(lowered)` at 1672 and the spread check at 1670, `lower/stmt.ts:879:28 TSL-E235`, `types.ts:1958/1965/1968/1972`, `lower/module.ts:1347/1357/1404`); the other 101 gain from `if`s nested inside a preceding sibling `if` (`if (a) { …; if (isDiagnostic(x)) return x }`), which the old rule saw only through the outer condition.
  - R estimate (cost note): a parse-only pseudo-enumeration of all 44 front files with Stryker's instrumenter in-process (no dry run, no test run, no Stryker process: my `pseudo-enum.mjs`; 32,767 mutants, every mutant `tests: 1`) and `--plan` over it: **R 3,739 (round-4 selector) → 4,083 (this one), +344 (+9.2 %)**, 0 zero-mutant sites either way. At the round-1 note's rate (~620 s netTime × k 0.27 per mutant) R alone is ~174 → ~190 worker-h, still above the 150 machine-h stop line; the first census job's projection decides per D-16 (unchanged plan, T-P2-162).
- Implementer mutations (20/20 killed; each applied alone to `scripts/mutation-guard-census.mjs` by my `mutate-r4.py`, which runs `npx vitest run tests/mutation-guard-census.test.ts` and restores the file; `cmp` with the saved copy and `git status` afterwards show only my two edited files):
  - X6 `BarBarToken` dropped from SHORT_CIRCUIT → F8 test (TSL-E170)
  - X5 `QuestionQuestionToken` dropped → F8 test (TSL-E171)
  - X4 `while`/`do` `child !== parent.expression` → `true` → F8 test (TSL-E172/E173)
  - X10 `for…of`/`for…in` `if (child === parent.statement) block(child)` → `block(parent.statement)` → F8 test (TSL-E174)
  - N1 only a sibling `if` scanned (the round-4 rule) → F9 test (TSL-E180)
  - N2 no `if` nested in a sibling `if` → F9 test (TSL-E183)
  - N3 every exit leaves (no target or catch check) → F9 test (TSL-E181)
  - N4 no `try`/`catch` catches a throw → F9 test (TSL-E183, x === 3)
  - N5 a throw in a `catch` block counted as caught → F9 test (TSL-E183, x === 5)
  - N6 a `finally`-only `try` catches → F9 test (TSL-E183, x === 4)
  - N7 labels ignored → F9 test (TSL-E182)
  - N8 any label matches (`node.label.text === exit.label.text` → `true`) → F9 test (TSL-E182, the labelled inner loop)
  - N9 `continue` targets a `switch` → F9 test (TSL-E181, row[0] === 2)
  - N10 `break` never targets a `switch` → F9 test (TSL-E181)
  - N11 `ForOfStatement` dropped from ITERATION_KINDS → F9 test (TSL-E181)
  - N12 `if`s inside nested functions collected → F9 test (TSL-E183, the callback)
  - N13 the `at === scope` stop removed → the three earlier early-exit tests and the F9 test
  - N14 `exitsPast` ignores `leaves` → F9 test
  - N15 `exitsPast` scoped to the branch instead of S → F9 test
  - N16 only the first `if` of a preceding statement → F9 test
- Acceptance:
  - `npx vitest run tests/mutation-guard-census.test.ts` → 27 passed
  - planted test deletion: unchanged; passes in the 6-file run below
  - census record: moved to T-P2-162 (F4); the selection change lands before it, as F9 asked
  - reviewer sample: the reviewer's (round-1 entry)
  - `pnpm check`: deferred to §9 step 5 (solo, §7 exception (a)). The implementer's one §7 (a) run was green at `73caae601` (baseline-only: yes); no second run (no full-check failure to confirm).
- Cheap gates (load 30-33, 1-minute; no full check or Stryker started): `npx vitest run tests/mutation-guard-census.test.ts tests/mutation-runner.test.ts tests/mutation-gate.test.ts tests/mutation-runner-calibration.test.ts tests/mutation-scope.test.ts tests/vitest-projects.test.ts` → 6 files, 260 passed; `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (735 tasks valid; stale-tracker warning expected on a branch, §2); `node scripts/check-plan.mjs --touches-diff T-P2-155` → 0 (10 paths inside touches on main); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 67-mutation-policy` → all steps passed; tracker diff vs main empty. No `packages/*` path in the diff.
- No Stryker-class process started (§14; the instrumenter was imported in-process for parsing only). Hubs: none. Spec: none changed. Owner and claimed_at unchanged.
- Open: none. Next: §9 re-review (solo, §7 exception (a)).
