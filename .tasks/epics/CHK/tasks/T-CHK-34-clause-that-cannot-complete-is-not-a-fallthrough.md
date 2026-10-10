---
id: T-CHK-34
title: "A switch clause whose every path leaves (a `try` that returns in both arms, a nested `switch` whose clauses all jump) is not refused as a fall-through"
phase: CHK
lane: front
status: done
owner: claude-chk34-implementer
claimed_at: 2026-10-08T13:35:18Z
size: S
priority: normal
depends_on: [T-CHK-33]
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/switch-clause-exits.test.ts"
  - "packages/front/test/fixtures/switch-clause-exits/**"
  - "packages/translate/test/switch-default-only.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-226
decision: [D-05]
findings: [C09.34]
fulfils: []
relates: [T-CHK-32, T-CHK-33]
---

# T-CHK-34 — A clause that cannot reach its end is not a fall-through

> **Filed 2026-10-08 under PROTOCOL §6.5** (`[claude-chk32-implementer]`), found while pinning the controls of T-CHK-32. **Checked first:** `rg completesNormally .tasks .plan` hits only FINDINGS and T-CHK-32; no open task refines it. `depends_on` T-CHK-33 orders the edits of `lowerSwitchCases`/`stmt.ts` (V8; T-CHK-33 itself depends on T-CHK-32).

## Goal
`completesNormally` (`packages/front/src/lower/stmt.ts`) answers "can control reach the end of this list" for the three callers that refuse a fall-through with `TSL-E235` (a non-empty case, since T-P0-52; a non-last default, since T-CHK-32). It knows only a trailing jump (`break`/`continue`/`return`/`throw`) and an `if` whose two branches both cannot complete. Every other statement kind is "completes", so a clause that provably cannot reach its end is refused: sound, but a located false positive on ordinary code. Make the answer exact for the statement kinds whose exits are decidable from the lowered list, and never less conservative than JavaScript.

## Why
**Completeness (sound refusal).** Probed 2026-10-08 on main + T-CHK-32 (`extractProgram`, one function each, `default` last so only the clause's own body is judged):

| clause body | outcome |
|---|---|
| `try { return 1 } catch (e) { return 2 }` | refused `TSL-E235` |
| `switch (y) { case 1: return 1; default: return 2 }` (nested, every clause leaves) | refused `TSL-E235` |
| `while (true) { return 1 }` | refused `TSL-E235` |
| `{ return 1 }` (a block) | extracted |

A `try`/`catch` that returns on every path is common in error handling inside a `switch`, and the refusal message ("this case falls through") is false for it. Since T-CHK-32 the same predicate also judges a middle `default`, so the false positive now also blocks a `default: try { … return } catch { … return }` in the middle.

## Findings addressed
- C09.34: closed.

## Decision
- D-05 (a shape the model cannot represent is refused with a located code; a shape it can represent is not). The refinement must stay conservative: when the predicate cannot prove that every path leaves, it answers "completes" (as today).

## Read first
- `packages/front/src/lower/stmt.ts` `completesNormally` and its three callers in `lowerSwitchCases` (the case branch, the `DefaultClause` branch added by T-CHK-32, the `pending` checks).
- ECMAScript completion records: a `try` statement completes abruptly only when its block and its handler both do (or its finalizer does); a `switch` completes abruptly only when it has a default and every clause leaves WITHOUT a `break` that targets that `switch` (a `break` leaves the inner `switch` and continues after it, so it COMPLETES the outer clause); a loop whose condition is not the literal `true`, or that contains a `break` targeting it, completes.

## Deliverables
- `completesNormally`: handle `try` (body, handler and finalizer: the `try` cannot complete when the finalizer cannot, or when the body cannot AND the handler cannot (or there is no handler and the body cannot)), and a nested `switch` that has a default, whose every case body and default cannot complete and contain no `break` of that `switch` (a `break` with `label: null` directly under it); leave loops as "completes" unless `while (true)`/`for (;;)` with no `break` targeting it is straightforward (decide in step 1 and say which).
- `packages/front/test/switch-clause-exits.test.ts` + `fixtures/switch-clause-exits/`: extracted: a case and a middle default ending in `try`/`catch` that both return, a `try`/`finally` whose finalizer returns, a nested switch with default whose clauses all `return`; refused (controls): a `try` whose catch falls out, a `try` without a catch whose body falls out, a nested switch WITHOUT a default, a nested switch with a `break` clause, a nested switch whose last clause falls out. Node-vs-Lean rows for the newly extracted shapes in an existing spawning translate test with a free touches slot (check V8; `loops.test.ts` is owned by T-CHK-32 then T-PIPE-07).
- `spec/components/008-tsl-diagnostics.md`: the `TSL-E235` row names a default clause and "a clause that can reach its end" (it says "a non-empty case body" today and `empty cases may group`; a default above a case is refused although neither wording says so), and the label rule the same code has always refused with (T-CHK-33 narrowed it): a `case` label must be a string, boolean, null or integer literal, an integer possibly with a leading `-`; anything else (`NaN`, `Infinity`, `undefined`, a constant, `+1`, a cast) is refused; mirror the wording of `caseLabel` in `packages/front/src/lower/stmt.ts` in the row and its hint, with a CCR-EL row (reserve the number in the claim commit); `spec/README.md` Change History. The title mirrored in `packages/front/src/diagnostics.ts` is left to the task that next edits that file (T-BUG-05 owns it).

## Acceptance criteria
- [x] The shapes above extract (or are refused, for the controls) with the stated codes; the Node-vs-Lean rows agree.
- [x] Mutation: `try` handled as "never completes", a handler ignored, the finalizer ignored, a nested switch without default accepted, a `break` clause of the nested switch ignored: each fails a named test.
- [x] Corpus, goldens, census unchanged or each change justified (R3); five generators `--check` exit 0; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0; `node scripts/check-plan.mjs` exits 0.

## Out of scope
- Real fall-through support (reordering the arm chain); loops with computed conditions.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-08T14:35Z · claude-chk34-implementer · in-progress → review
- Did: `completesNormally` (packages/front/src/lower/stmt.ts) is now `!stmts.some(cannotComplete)`: a statement after one that cannot complete is dead. `cannotComplete` (memoized per statement object in a WeakMap) decides `break`/`continue`/`return`/`throw` (true), `if` (both lists), `try` (a `finally` that cannot complete wins; otherwise the block cannot complete AND, with a handler, the handler cannot either), a nested `switch` (needs a `default`; every clause cannot complete AND holds no `break` that targets the switch), and `loop` (decided in step 1: `while (true)`, `for (;;)`/`for (; true;)` and `do … while (true)` are decided, with no `break` that targets the loop; any other test, `for…of` and `genBlock` complete). `breaksOut` finds a `break` that targets the statement asked about: an unlabelled one that no inner loop/switch captures, or `break L` of the loop's own label; it skips dead code and a try block/handler whose `finally` cannot complete. Everything the predicate does not decide stays "completes". Spec 008 `TSL-E235` row (default clause, clause that can reach its end, the label rule of T-CHK-33) + Change History rev 1.39, spec/README.md rev 1.226, CCR-EL-226 (reserved at claim; rebased over CCR-EL-225, entries kept in merge order and revisions re-bumped).
- Tests: packages/front/test/switch-clause-exits.test.ts (9 tests, non-spawning) + fixtures/switch-clause-exits/input.ts (29 extracted, 19 refused named shapes, one documented conservative refusal `refusedDoWhileFalse`) + sweep-generator.ts. The sweep (generated in memory and written to a tmp dir, never the repo tree): 1188 functions = 792 clauses in the `case` template + 396 in the `default`-above-`case` template; exhaustive over lists of up to two atoms and every compound over atoms (if/else, try with catch/finally/both, nested switch with default last/first/none, five loop kinds), plus seeded-random (seed 34034) depth-three clauses; atoms include `return`, `throw`, `break`, `continue` and labelled `break`/`continue` of the enclosing loop. Two oracles: Node (an extracted function never reaches the `case 2` marker >= 7000 for any of the 8 flag combinations; 858 extracted, 330 refused, 0 unsound) and an outcome-set model of the grammar written without the TSIR (`canFallOut`): extracted <=> the model says the clause cannot complete, 0 disagreements. 49 refusals are clauses Node never falls through; each one the MODEL says can complete (it reads every condition as either: `for…of` over a literal array, the same flag tested twice), so the predicate lacks no rule. A deep-nesting test (40 nested loops/tries/switches) pins the memoization (without it the run is exponential: it did not finish in 4 minutes). Node-vs-real-Lean rows in packages/translate/test/switch-default-only.test.ts (existing SPAWNING_TESTS entry, so vitest.config.ts is untouched; the file was free: T-CHK-22/31 are done): the hand fixture (26 emitted functions x 9 inputs = 234 `#guard`s) and the sweep (336 emitted clauses that elaborate x 10 rows = 3360 `#guard`s in 9 Lean runs; value, thrown and the `case 2` marker are all among the Node outcomes), a control that rejects the answers a fall-through would give (7020 for `nestedAllReturn(1,1)`, 7004 for `whileTrueReturn(1,0)`), and a test that pins the translator gap below.
- Acceptance:
  - front test: `pnpm vitest run packages/front/test/switch-clause-exits.test.ts` -> exit 0, 9 passed; translate half `-t "every path leaves" packages/translate/test/switch-default-only.test.ts` -> exit 0, 5 passed (69 s)
  - CONTROL (tests fail without the change): `git show main:packages/front/src/lower/stmt.ts` restored over stmt.ts: front 4 of 9 fail; translate 4 of 5 fail (the extracted hand shapes, the control, the sweep, the gap test); restored afterwards
  - `pnpm typecheck:packages` -> exit 0; `node scripts/check-front-hygiene.mjs` -> exit 0; `node scripts/check-plan.mjs` -> exit 0 (488 tasks valid; the two tracker warnings are the branch-stale ones)
  - five generators `--check` (gen-tsir-goldens, gen-corpus-lean, gen-loop-examples, gen-lean-grids, gen-lean-tokens) -> exit 0 each; corpus, goldens, digest unchanged
  - `node spec/scripts/check-registries.mjs`, `check-links.mjs`, `check-ccr.mjs` -> exit 0 each (222 CCRs registered and cited)
  - census: `node --experimental-strip-types scripts/tsl-census.mjs` on the branch vs a clean detached worktree of main (07316a36, removed afterwards): `cmp` of `.reports/tsl/census/qadi.json` exit 0 (identical; no qadi switch changes outcome). It wrote under `../qadi/node_modules/.cache/tsl-census/*.json` only (T-TRK-16); the committed qadi.json was restored on the branch (`git checkout`), not regenerated.
  - ONE full `pnpm check` on the rebased code tree (43c0f5c8 on main 73cad51f; load 8 to 12, ~12 min) -> exit 0, "run-check: all steps passed", Tests 9050 passed / 3 failed with exactly the 3 KNOWN-FAILURE lines (the evaluate-decision differential), no timeout, no flake (no load-only timeout occurred). `baseline-only: yes`.
- Tree: 43c0f5c8 (code), base main 73cad51f.
- Baseline-only: yes
- Probes: front mutations (each applied to stmt.ts, `switch-clause-exits.test.ts` re-run, file restored): M1 `try` never completes, M2 handler ignored, M3 finalizer ignored, M4 nested switch without default accepted, M5 nested `break` clause ignored, M6 loop `break` ignored, M7 every loop infinite, M8 inner-switch `break` counted for the outer, M9 inner-loop `break` counted for the outer, M10 labelled `break` ignored, M11 dead code not skipped by `breaksOut`, M12 finalizer override of a block `break` dropped, M13 `if` cannot complete when either branch cannot, M14 only the last statement judged, M15 default clause body ignored, M16 absent `for` test not infinite, M17 `for…of` cannot complete, M18 handler `break`s not scanned, M19 handler check `|| true`, M20 else branch of an `if` not scanned for `break`: 20 of 20 KILLED (M11, M12, M18, M20 first only by the sweep; the named shapes `whileTrueDeadBreak`, `whileTrueFinallyOverridesBreak`, `refusedWhileTrueBreakInCatch` and `refusedNestedBreakInElse` were then added and kill them too). M21 memo removed: the deep-nesting test does not finish (CPU-bound, killed after 4 min: exponential), so the test run hangs rather than fails (a synchronous loop cannot be preempted by the test timeout). Lean level (sweep rows alone, real Lean, mutated stmt.ts): L1 `if` either-branch, L2 nested switch without default accepted, L3 handler ignored, L4 loop `break` ignored, L5 nested `break` clause ignored: all KILLED by `#guard`s (an unsoundly accepted clause lowers without its fall-through, so Node and Lean disagree). Survivors: none.
- Regenerated artifacts: unchanged
- Flakes: none (test-tree-purity, vitest-projects, check-fixture-types passed in the full run)
- Evidence: commit 43c0f5c8 on tsl/T-CHK-34-clause-exits
- Deviations: (1) `touches` gained `packages/translate/test/switch-default-only.test.ts` (the Node-vs-Lean rows: a free spawning test; `loops.test.ts` is T-PIPE-07's and a new file would need `vitest.config.ts`, which several open tasks list). T-CHK-36 (below) depends_on T-CHK-34, so the V8 order on that file is explicit. (2) The sweep is generated in the test (tmp dir) from `fixtures/switch-clause-exits/sweep-generator.ts` instead of being committed (42k lines); `node --experimental-strip-types packages/front/test/fixtures/switch-clause-exits/sweep-generator.ts` prints it. (3) The `diagnostics.ts` title of TSL-E235 is untouched (the task leaves it to T-BUG-05). (4) No fixtures/README.md provenance row: the fixture lives under packages/front/test/fixtures like T-CHK-32/33's (no row there either). (5) Three extracted shapes cannot reach Lean because the translator refuses them by name (`tryBreakBoth` TSL-E506, `tryFinallyReturns` and `whileTrueFinallyOverridesBreak` TSL-E504): the test pins exactly those, so a translator that starts accepting them shows up.
- Open: filed T-CHK-36 / C09.36 (plan commit b3af7b74 on main): `emitTry` writes the result type of a `try` term only in the closing `pure (Ctl.normal : Ctl <ret>)` of a block that completes normally, so a `try` whose block and handler leave ONLY by `break`/`continue` of a loop (no `return`) emits `let try_N ← TsLean.tryFinally …` + `match try_N with | .brk 1 => …` that Lean rejects (`This pattern contains metavariables: Loop.Ctl.brk 1`); reproduced with no `switch` (`while (true) { try { guard(y); break } finally { guard(1) } }`); 62 sweep clauses hit it and the Lean probe leaves them out via `hasTryLeavingOnlyByLoopJump`. T-CHK-36 removes the exclusion. Observed, not filed (honest, named translator refusals that keep 451 of the 858 extracted sweep clauses out of Lean: TSL-E506 `break` out of a `try` in a case (199), TSL-E504 jump/return out of a `finally` (136), TSL-E505 a `try` that assigns an outer variable (116)); the front end now extracts shapes the translator refuses more often than before, which is the existing `try` limit, not a new one.
- Next: reviewer. Branch rebased on main 73cad51f; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing. Soundness is the review focus: `cannotComplete`/`breaksOut` answer "cannot complete" only on the rules above; try your own shapes with `extractProgram` (a clause that falls through must stay refused) and compare with `canFallOut` in sweep-generator.ts. The sweep takes ~7 s (front) and ~70 s (Lean).

### 2026-10-10T12:30Z · claude-chk34-reviewer · review → done
- Verdict: approved after one in-task fix (test gap, not a code defect).
- Independent oracle: own generator and model (not the implementer's): nondeterministic conditions as bit streams, every switch at any depth instrumented with a fall marker, Node run over 256 bit vectors per function, plus an ECMAScript completion-set model. 21100 generated functions (seeds 11, 12, 9101-9106, 9201; labelled break/continue to outer loops and switches, break in try/catch/finally, finally overriding with return/break/throw, nested switch with default and a break to the outer label, for(;;) with conditional break, while(true) with a closure holding its own loop break, do..while(true), while(false)/do..while(false), `die()` calls (calls complete), duplicate and empty clauses, if(true)/if(false) read as either, dead code with breaks). Result: 0 accepted clauses that fall through in Node, 0 accepted where the model says it can fall, 0 refused where the model says it cannot: the predicate equals the model. 152 hand-written probes (72 accepted, 0 fell in Node; labelled blocks, labelled switch, double labels, labelled if/try all TSL-E236; label reuse; closure label shadowing): 0 mismatches against the expected outcome.
- Refused-but-not-falling (sound false positives): a call that never returns, `if (true/false)` and constant loop conditions, `do..while(false)`, a last non-empty `case` that completes; none is an acceptance.
- Mutations (20, each on stmt.ts, run against the implementer's test and against the reviewer sweep): 20/20 killed in total. Two mutants (forOf not scanned for a labelled break; finalizer that can complete not scanned for a break) survived BOTH; fixed in-task by two named refused shapes (`refusedBreakOwnLabelInForOf`, `refusedWhileTrueBreakInFinallyIf`), both now killed. Reviewer sweep alone did not kill 4 of 20 (killed by the named tests).
- Rebase: onto main eb959cf7 (T-CHK-35 landed first): spec 008 revision 1.40, spec/README.md 1.227, CCR-EL-226 kept (check-ccr 223/223), T-CHK-35's entries kept below.
- T-CHK-36 filing checked against the implementer's note: reproduction and scope as stated; no tracker edit on the branch.
