# REF exit report

> **Task:** T-REF-EXIT · **Measured:** 2026-10-04 on a worktree of `main` at `f577afca` (the claim commit; T-REF-01 merged as `13648b29`, T-P2-34 `done`) · **Author:** claude-impl-refexit
> **Verdict:** the REF exit gate holds. All seven gate rows pass, every deletion check returns the expected output, the `expect(` count rose from 891 to 953, the three regression-guard files have no commit since the pre-REF base, and T-P2-34 is `done`. C02.1 to C02.4 are `closed` in the tracker. C02.5 and C10.3 stay `open` on T-OUT-01 (section 4). One piece of work no task owned is now filed as T-OUT-04 (section 6). A caveat on gate row 6: C02.2 was never red on the code REF started from (section 1).

Pre-REF base: `74c640d0` (the T-REF-01 claim-time `main`, where T-REF-01 recorded its baseline). All commands ran in `../tsl-T-REF-EXIT` (a worktree of `main` plus the exit's own files; `packages/translate` and `packages/cli/src/corpus.ts` are identical to `main`).

## 1. Gate table (D-05 Verification, REF half)

| # | Check | Target | Measured | Command | Result |
|---|---|---|---|---|---|
| 1 | Soundness regressions | B4 probes and T-P2-55 cross-module tests, unchanged and passing | 3 files, 26 passed | `pnpm vitest run packages/translate/test/name-collision.test.ts packages/translate/test/cross-module-ref.test.ts packages/cli/test/cross-module-ref.test.ts` | pass |
| 2a | Behaviour preserved: corpus | byte-identical | `129 corpus files byte-identical`, exit 0 | `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` | pass |
| 2b | Behaviour preserved: order independence | byte-identical across two processes, reversed module order | `129 generated files (47 source maps) byte-identical across two processes (second pass: other TZ/locale/TMPDIR, reversed module order)` | `node --experimental-strip-types scripts/check-determinism.mjs --lean` | pass |
| 2c | Behaviour preserved: Lean builds | corpus compiles | `Build completed successfully (69 jobs)` | `~/.elan/bin/lake build TsLeanCorpus` | pass |
| 3 | One enumeration | JSON walks over TSIR only in `program.ts` | one hit, `packages/translate/src/program.ts:162` | `rg -n "Object\.values\((view\|value)\|JSON\.stringify\([a-zA-Z]+, \(_?k" packages/translate/src` | pass |
| 4 | Walkers deleted | 0 hits | no output, `rg` exit 1 (command in section 2) | the deletion-check `rg` (section 2, row 1) | pass |
| 5 | Single emission | one emitter entry per declaration per translation | 2 passed, 32 skipped | `pnpm vitest run packages/translate/test/program.test.ts -t "one emission per declaration"` | pass |
| 6 | C02.2 and C02.4 cases | pass | `program.test.ts` 34 tests; with the 3 guard files: 4 files, 60 passed | `pnpm vitest run packages/translate/test/program.test.ts packages/translate/test/name-collision.test.ts packages/translate/test/cross-module-ref.test.ts packages/cli/test/cross-module-ref.test.ts` | pass (see caveat) |
| 7 | T-P2-34 | `done`, with the paired handoff | `status: done` | `grep '^status: done$' .plan/phases/P2-translator/tasks/T-P2-34-*.md` | pass |
| 7b | T-P2-34 acceptance | the two-module test | 1 passed | `pnpm vitest run packages/translate/test/program.test.ts -t "T-P2-34"` | pass |
| 8 | Full gate | exit 0 except the baseline | see section 7 | `pnpm check` and `scripts/check-steps/*` | see section 7 |

**Caveat on row 6 (red to green).** Only C02.4 was red before REF. T-REF-01's handoff records a scratch probe on `74c640d0` where `externalReach` returned false for a function that passes `g` (which calls an external) to a higher-order callee; `program.test.ts` "C02.4" asserts true. C02.2 (`moduleDependencies` ignoring `var` references) had already been fixed on `main` by T-P2-55 (CCR-EL-179): the probe printed `["a.ts"]` before REF. Its `program.test.ts` case is a regression guard, not a red-to-green case. That matches the REF README ("the read-only-import ... cases pass (and failed before)") only for C02.4; the README sentence overstates C02.2. The claim that the Lean-compiling "read only through a `var`" module is imported was true before REF and is still true.

## 2. Deletion check

Run in the worktree; `rg` exit 1 means no match.

```text
$ rg -n "collectCallees|collectCalleeIds|declUses|bodyCallsSelf|scanBody|collectExtCalls|translatorRefusals|function externalReach|function cyclicComponents|function declarationReferences|function typeReferences" packages/translate/src
(no output)   exit=1
$ rg -n "Object\.values\((view|value)|JSON\.stringify\([a-zA-Z]+, \(_?k" packages/translate/src
packages/translate/src/program.ts:162:  JSON.stringify(value, (_key, v: unknown) => {
exit=0        (program.ts only, as expected)
$ rg -n "program === undefined|program\?\." packages/translate/src/funs.ts packages/translate/src/emit.ts packages/translate/src/oracle.ts
(no output)   exit=1
$ rg -n "translate/src/oracle" packages/cli/src/corpus.ts
(no output)   exit=1
```

## 3. Test replacement

`expect(` count over `packages/translate/test`, same command at both points (`rg -c "expect\(" packages/translate/test | awk -F: '{s+=$2} END {print s}'`; the base measured with `git grep -c` on `74c640d0`):

| Point | Count |
|---|---|
| `74c640d0` (pre-REF) | 891 |
| this tree | 953 (+62) |

New at the interface: `packages/translate/test/program.test.ts`, 34 tests (edge kinds, bare and `l:` callees, emit order, throwers and `reachesExternal` across modules and through value edges, `externalUses`, `link` for TSL-E507 and TSL-E511, imports for every edge kind, the schema guard over the AST and the golden corpus, one emission per declaration, the T-P2-34 source-map row).

Moved or deleted (all assertions that read a deleted walker; the emitted-text assertions stayed):

| File | Removed assertion | Replaced by |
|---|---|---|
| `funs.test.ts` | the two `mutualGroups` assertions of "groups a mutually recursive pair..." and "keeps non-recursive functions out of mutual blocks" | `emitOrder` tests in `program.test.ts` |
| `wellformed.test.ts` | "orders definitions callee-first" (`mutualGroups`) | `emitOrder` tests |
| `wellformed.test.ts` | the `throwingFunctions` assertion of "closes the throw effect over the call graph..." | `throws` tests |
| `wellformed.test.ts` | the `moduleDependencies` assertion of "qualifies cross-module callees..." | `linked.imports` tests |

Regression guards unchanged: `git log --oneline 74c640d0..main -- packages/translate/test/name-collision.test.ts packages/translate/test/cross-module-ref.test.ts packages/cli/test/cross-module-ref.test.ts` → no output.

D-10 §6 window check: `git log --oneline 74c640d0..main -- packages/translate/src` → only `4608b315 T-REF-01: the program reference graph ...`. No other epic's translator task landed between T-REF-01's claim and now, and T-NAME-01 has not yet been claimed.

## 4. Findings closure

| Finding | Closing task | Tracker | Evidence |
|---|---|---|---|
| C02.1 | T-REF-01 | `closed` | section 2 rows 1 and 2: walkers gone, one JSON walk (`program.ts:162`); schema guard in `program.test.ts` |
| C02.2 | T-REF-01 (T-P2-55 had fixed the symptom) | `closed` | `program.test.ts` imports for every edge kind; regression guard only (section 1 caveat) |
| C02.3 | T-REF-01, fulfils T-P2-34 | `closed` | `cross-module-ref.test.ts` (translate and cli), `program.test.ts -t "T-P2-34"`, `program.test.ts` throwers across modules |
| C02.4 | T-REF-01 | `closed` | `program.test.ts` "C02.4" (value-edge external reach); red on `74c640d0` per T-REF-01's probe |
| C02.5 | T-REF-01 (per-translation half) + T-OUT-01 | `open` until T-OUT-01 | REF delivered: `translateModules` emits once and the oracle reuses the emission (`-t "one emission per declaration"`, 2 passed). T-OUT-01 delivers the structural half: `translate()` as the only emitting entry |
| C10.3 | T-REF-01 + T-OUT-01 | `open` until T-OUT-01 | REF delivered: `translatorRefusals` and the oracle's `programFacts` re-emission are deleted (section 2 row 1). T-OUT-01 delivers the `Translation`-carried oracle table |

C02.5 and C10.3 are `open` because the tracker computes closure from both tasks, not because REF left them half-done; the report does not mark them closed.

## 5. T-P2-34 fulfilment

`status: done` on `main` for both. Paired handoff entries: T-REF-01 (`claude-impl-ref01`, `claimed → review`, then `claude-reviewer-ref01`, `review → done`, "paired merge with T-P2-34") and the same two entries (same agents and timestamps) in `.plan/phases/P2-translator/tasks/T-P2-34-cross-module-refusals.md`. Merge commit `13648b29`. The two-module acceptance test passes here (row 7b).

## 6. Honest residuals

**Transitional views T-REF-01 kept.** Each carries `@deprecated transitional (T-REF-01)`. `rg -n "@deprecated" packages/translate/src` lists nine. Ownership verified in the OUT task text, not assumed:

| Export | File | Deleted by | Where the task says so |
|---|---|---|---|
| `throwingFunctions`, `callGraph`, `mutualGroups`, `programFacts`, `moduleRefusals` | `funs.ts` | T-OUT-01 | `T-OUT-01-translate-outcomes.md` Deliverables, "Every other export is deleted": names all five, plus `moduleContext` and `moduleDependencies` |
| `moduleDependencies` | `emit.ts` | T-OUT-01 | same list |
| `oracleFiles` | `oracle.ts` | T-OUT-01 (its `@deprecated` note says T-OUT-02) | same list names `oracleFiles`. The note in `oracle.ts` is inconsistent with the OUT task; either task removes it |
| `renderModuleOracle` | `oracle.ts` | T-OUT-01, as part of "the rest of the `export *` surface" (note says T-OUT-02) | not named individually; T-OUT-01 Acceptance requires every named export to be in D-05's interface or carry a transitional note naming its consumer, so it cannot survive unnoticed |
| `oracleTable` | `oracle.ts` | T-OUT-02 | T-OUT-01 keeps it as a view for `cli/src/commands/drt.ts`; T-OUT-02 Deliverables "Deleted: `oracleTable`, ..." |

Checked end to end by `T-OUT-EXIT`: `rg -n "@deprecated transitional" packages/translate/src` → no match, and `rg ... oracleTable ...` → no match.

**Other things REF left, with owners.**

| Item | Owner |
|---|---|
| `ProgramFacts` (`expr.ts`) and `EmitContext.program`: the hand-built-context fragment path (`indexOfFacts`, `ProgramIndex.link(local, { closed: false })`) | T-OUT-01 (deletes `EmitContext`, `moduleContext`, `ProgramFacts`; tests no longer build contexts). The task text did not name `indexOfFacts` or the `closed` option, and T-OUT-EXIT's `rg` for transitional exports would not catch them; the T-REF-EXIT reviewer added an Acceptance bullet to T-OUT-01 (`rg -n "indexOfFacts|closed:|closed: boolean" packages/translate/src` → no match), so they are owned |
| `emissionLog` / `resetEmissionLog`, an unbounded module-level array in `funs.ts` (reviewer's note) | T-OUT-01 Deliverables: "An internal emission counter, moved from T-REF-01 to `translation.ts`" |
| The transitional `callGraph` omits a function's self edge (unread; `emitOrder.recursive` carries it) | deleted with `callGraph` by T-OUT-01 |
| Spec 008 prose still names `funs.ts`/`programFacts` as the producer of TSL-E507 and TSL-E511 (`spec/components/008-tsl-diagnostics.md:324-326` and `:359`) | **No task owned it.** Filed as `T-OUT-04` (below) |

**New work created (PROTOCOL §6.5).** `.tasks/epics/OUT/tasks/T-OUT-04-spec-008-linking-producers.md` (S, `depends_on: [T-OUT-01]`, reserves a CCR at its claim): reword the two producer sentences in spec 008 so they name `program.ts` `link` and `translate()` rather than the deleted `programFacts`. It is filed under OUT, not REF, because the text can only be written once `translate()` exists and REF's exit must not wait on OUT; the tracker rejects an epic task the epic's exit does not depend on (V5). `T-OUT-EXIT` now lists it in `depends_on` (front matter only), and the OUT README task table has its row. T-REF-01 had recorded "no spec change"; that was accurate for the code-table rows and missed the prose pointers.

**Not done here (out of scope).** The name-environment checks (T-NAME-EXIT) and the whole-programme re-review (T-TRK-EXIT).

## 7. Full gate

`pnpm check` in the worktree (this tree contains T-REF-01 as merged and T-PIPE-02; T-REF-01's reviewer did not run a full chain after its final rebase, so this run is also that verification): exit 1, **only** the known baseline. `Test Files 1 failed | 185 passed (186)`, `Tests 3 failed | 4715 passed (4718)`; the 3 failures are `tests/differential/evaluate-decision.differential.test.ts` (`../qadi` has effect@4.0.0, environment). No other failure, no flake. The chain aborts at vitest, so `scripts/check-steps/49` to `82` were run individually (`import` + `run()` per module): 49, 50, 51, 52, 53, 60, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80-drt-pr, 80-lake-oracle, 82 all OK. `node .tasks/tracker.mjs` → exit 0 (80 tasks, 84 findings, 12 decisions valid). `pnpm check` left no tracked file modified.

## Glossary

Three rows appended to `.plan/GLOSSARY.md` in alphabetical position, no existing row changed: Linking, Program index / reference graph, Single emission.
