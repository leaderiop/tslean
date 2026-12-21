# RUN exit report

> **Task:** T-RUN-EXIT · **Measured:** 2026-12-21 on branch `tsl/T-RUN-EXIT-run-exit`, cut from `main` `2f82b02a8` (code identical to `main`: this branch changes only this report, `.plan/GLOSSARY.md` and the task file; the commits `main` gained during the measurement touch `.plan` and `.tasks` only) · **Author:** wf121-impl-T-RUN-EXIT, continuing wf120-impl-T-RUN-EXIT
> **Verdict:** the measured exit gate holds, with two reading notes: the literal `WORKER_SOURCE` pattern matches a second file that is not a second worker (section 2), and the "smt test time drops" expectation of D-06 is not shown by measurement (section 8). The audit's negative control found one gap in the report's self-check, filed as T-PS-26 (section 4). The full `pnpm check` is the reviewer's (PROTOCOL §9 step 5, solo: an epic exit).

All commands ran from the worktree `../tsl-T-RUN-EXIT` with `TMPDIR=$PWD/.tmp`, ripgrep 15.2.0, node 26.13.0, lean 4.34.0 and unpiped exit codes. Nothing was fixed here.

## 0. Every RUN task is done; B1 and C06.* closed

`node scripts/check-plan.mjs` → exit 0. T-RUN-01 to T-RUN-14, T-BUG-01 and T-P4-07 are `done`. `.tasks/TRACKER.md` §5 shows B1 and C06.1 to C06.14 all `closed`. `node .tasks/tracker.mjs` exits 1 on this branch with one error, `.tasks/TRACKER.md is stale`: the branch flips its own status and PROTOCOL §5 forbids a tracker edit there. The merge snippet regenerates it.

## 1. The bigint reproduction (B1)

`pnpm vitest run packages/cli/test/analyze-bigint.test.ts` → exit 0, 1 passed: `f` is REFUTED, `defaulted: ["u"]`, and `lean` is `skipped`. The reason in a report written by hand from the same fixture is ``argument u ($): `bigint` has no tsl-value/0 encoding (EL-COMP-009 §1)``. Since T-BUG-01 (883600a07) the test file changed once, in T-RUN-03 (a11492146), which only added the `lean` field and its assertions. PASS.

## 2. Deletion check

| Command | Result | |
|---|---|---|
| `rg -n 'runTs\|tslToJs\|decodeArgs\|TsRunOutcome\|TsRunRequest\|ModuleWorker\|runSingle' packages` | exit 1, no match | PASS |
| `rg -c 'WORKER_SOURCE' packages/drt/src` | `tsrunner.ts:4`, `effect.ts:1` | PASS with the note below |
| `rg -n '@ts-lean/drt' packages/smt` | exit 1, no match; `package.json` dependencies are `@ts-lean/tsir`, `z3-solver` | PASS |
| `rg -n 'RESULT_BINDINGS\|"__result"' packages/*/src --glob '!packages/tsir/src/ids.ts'` | exit 1, no match | PASS |
| `rg -n 'answers no post-state' packages/*/src` | exit 1, no match | PASS |

**`WORKER_SOURCE` note.** The criterion expects one file and the literal pattern finds two. The second hit is `EFFECT_WORKER_SOURCE` (`effect.ts:175`, T-P5-03c, efa422883, added after the criterion was written). It is not a second worker: it is a text fragment that `tsrunner.ts:247` splices into its own source, and it uses that worker's helpers. `rg -c '\bWORKER_SOURCE\b' packages/drt/src` gives `tsrunner.ts` only, and `rg -n 'new Worker\(' packages/*/src packages/*/test` gives one line, `tsrunner.ts:435`. The property the criterion protects, one module that executes the user's TypeScript, holds. The literal criterion does not, so the reviewer should accept or reject this reading explicitly.

**The "declared-mutated → harness failure" rule** is gone: such declarations run and are compared (section 5). What remains in `compare.ts:441-445` is the opposite guard: an oracle that answers no post-state, or one of the wrong size, is a harness failure and never agreement.

## 3. The runner property test

`pnpm vitest run packages/drt/test/tsrunner.property.test.ts` → exit 0: "resolves every call of a random pipelined sequence, in order, with no uncaught exception (1000 sequences)", 21.3 s (four streams of 250, D-06 Amendment A1). PASS.

## 4. ADR-EL-015 audit

REFUTED and unconfirmed rows by `lean.k`, counted with jq over every object that carries a `verdict` (function rows and bench entries):

| Report | Rows | agree | diverge | outside | harness | skipped | No `lean` | Skipped, no reason | `claimInvariants` |
|---|---|---|---|---|---|---|---|---|---|
| corpus (`analyze`) | 1 REFUTED | 1 | 0 | 0 | 0 | 0 | **0** | 0 | `[]` |
| `--bench` | 5 REFUTED (1 function row, 4 bench entries) | 5 | 0 | 0 | 0 | 0 | **0** | 0 | `[]` |
| `--project` `analyze-lean-replay` | 2 REFUTED | 2 | 0 | 0 | 0 | 0 | **0** | 0 | `[]` |
| `--project` `analyze-bigint` (extra) | 2 REFUTED | 0 | 0 | 0 | 0 | 2 | **0** | 0 | `[]` |

No report has an unconfirmed row, and every `summary.translationDivergences` is 0. So these runs exercise `agree` and `skipped` only. The other sides are covered by tests, not by this audit: `replay-rules.test.ts`, `replay-target.test.ts` and `analyze-lean-replay.test.ts` (section 7). PASS.

**Control, and a gap it found.** With `lean` deleted from every REFUTED row of the bench report, the jq count reports 5 missing, so the count can fail. `claimInvariants` still answers `[]` on that document (likewise for the corpus and `--project` reports, and for `lean: {"k": "nonsense"}`, tried on the `--project` report), although spec 010 §7 puts `lean` on every such row. The `[]` column above is therefore no evidence about the Lean side: the jq count is. Filed as **T-PS-26**; T-PS-EXIT, which accepts ADR-EL-015, depends on it.

## 5. Post-state

`pnpm vitest run packages/cli/test/drt-post-state.test.ts` → exit 0, 8 passed: agreement with 0 divergences and 0 harness failures; the throw-path seeded bug is a confirmed `post/throw` divergence and the return-path one a confirmed `post/ok` divergence, both shrunk. These run on the synthetic backward program: the corpus has no backward function, because the front end admits no mutated parameter yet (T-P3-10). PASS.

## 6. T-P4-07's seeded-bug harness against the unified runner

`node scripts/drt-mutation.mjs --jobs 6 --out .tmp/mut-exit.json` → exit 0, one full run, 21:17 to 23:31 local time, 1-minute load between 4 and 55:

```text
drt-mutation: 600 mutants: killed 413 (4 by the nightly profile), survived 0, equivalent 9, uncompared 171, outside-only 5, unreachable 2, stillborn 0, errors 0; score 100 %, kill rate 70.12 %
```

`cmp .tmp/mut-exit.json .reports/tsl/drt/mutation.json` → identical (corpus `27d3bc9b48cbc03a`), so there is no difference to explain. `wrongEquivalenceClaims` and `staleEquivalenceClaims` are 0. All 15 `post-*` mutants are killed, on the synthetic program. PASS.

**What "100 %" means.** The score is killed / (killed + non-equivalent survivors). It leaves out the 171 mutants no compared case reaches, the 5 seen only as an outside count, the 2 with no corpus target and the 9 registered equivalents. Over all 600 mutants the kill rate is 70.12 %.

## 7. Test-replacement ledger

From each task's "Tests replaced", checked against the tree: every file named below exists.

| Task | New at the interface | Deleted | Kept |
|---|---|---|---|
| T-BUG-01 | `cli/test/analyze-bigint.test.ts` | none (its `runTs` block went with `runTs` in T-RUN-01) | the file, plus the `lean` assertions of T-RUN-03 |
| T-RUN-01 | `drt/test/tsrunner.test.ts` outcome table, `tsrunner.property.test.ts` | every `runTs`, `decodeArgs` and `ModuleWorker` test | DRT reports, `smt-differential.test.ts` |
| T-RUN-02 | `smt/test/replay-rules.test.ts`, `cli/test/replay-target.test.ts` | the worker-spawning variants of the smt replay tests (`rg worker_threads packages/smt/test` → no match) | the smt assertions, over an in-process target |
| T-RUN-03 | `drt/test/probe.test.ts`, `cli/test/analyze-lean-replay.test.ts`, fault rows in `drt-gate.test.ts` | the `runSingle` tests | DRT reports |
| T-RUN-04 | `cli/test/oracle-build.test.ts`, project and bench rows of `analyze-lean-replay.test.ts` | the placeholder-skip row | rows (a) to (d) |
| T-RUN-05 | `smt/test/bindings.test.ts` | none | `names.test.ts`, bench report |
| T-RUN-06 | `translate/test/oracle-post-state.test.ts`, `cli/test/drt-post-state.test.ts`, post rows of `compare.test.ts`, `observeBackward` guards in `lean/TsLean/Tests/Oracle.lean` | the "declared-mutated is not run" test; the "answers no post-state" expectation (now asserted absent, `backward-mode.test.ts:148`) | the shape violation for undeclared mutations |
| T-RUN-07 | `tests/drt-mutation-fresh.test.ts` | none | all |
| T-RUN-08 | late-fault rows, exact property expectation | the "returned or runner" allowance | the T-RUN-01 table |
| T-RUN-09, 13, 14 | bound, interrupt and clamp rows in `cli/test/oracle-build.test.ts` and the command tests | none | all |
| T-RUN-10 | `smt/test/string-bound.test.ts` | none | all |
| T-RUN-11, 12 | `tests/drt-mutation-post-state.test.ts`, `cli/test/support/drt-post-state-program.ts` (moved out of `drt-post-state.test.ts`) | none | the old mutant classes |

`pnpm vitest run` over `analyze-lean-replay`, `replay-target`, `probe`, `tsrunner`, `oracle-post-state`, `replay-rules` and `drt-mutation-post-state` → exit 0, 7 files, 331 passed.

## 8. DRT reports and smt test time

- **DRT.** `pnpm ts-lean drt --profile pr --jobs 4` → exit 0, PASS, 27604 cases; `pr.json` is byte-identical to the committed one. That T-RUN-01 and T-RUN-03 themselves left the `pr` and nightly reports unchanged is taken from their handoffs (implementer and reviewer `cmp` runs). The nightly profile was not re-run here.
- **smt wall time: the "drops" expectation is not shown by measurement.** T-RUN-02 recorded 7.4 s for 168 tests before and 7.7 s for 189 after; its reviewer recorded 9.4 and 8.1 s for 168 tests before, 8.3 and 7.8 s for 195 after. Those differences are within noise. Today `pnpm vitest run packages/smt` → exit 0, 19 files, 271 passed, 8.6 s. The structural part holds: no smt test spawns a worker. This is not a T-RUN-EXIT acceptance criterion.

## 9. Glossary

`.plan/GLOSSARY.md` gains **Differential probe**, **Post-state channel**, **ReplayTarget**, **Translation divergence** and **TS runner (`openTsRunner`)**, each in alphabetical position.

## 10. Residual risks and open items

- **T-PS-26** (section 4): the report's self-check does not require the Lean side.
- **T-TRK-44** (filed by wf120-impl-T-RUN-EXIT, carried from T-RUN-07): the DRT mutation report is outside the D-11 regenerated class, although check-step 86 fails on any corpus-text change until it is regenerated.
- The audit covers 10 REFUTED rows with no `diverge`, `outside` or `harness` among them. The corpus has one refutation, by design.
- Backward functions have no corpus coverage until T-P3-10.
