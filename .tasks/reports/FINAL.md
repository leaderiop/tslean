# Programme exit report

> **Task:** T-TRK-EXIT · **Measured:** 2026-12-25 on `main` `5ac3d2a69` · **Author:** wf160-impl-T-TRK-EXIT, from the drafts of wf130, wf137 and wf154
>
> **Verdict: the programme can close.** All 274 findings are closed, each with a proof below that was run again today. All eight `fulfils` targets are done. No finding is left partly closed (§6(a)).
>
> Ten findings had come back after they were closed, and eleven tasks closed them again (T-TRK-47 to T-TRK-49, T-TRK-51 to T-TRK-58, listed in §6(a)). The last two rules, C02.1 and C03.1 with C03.4, were checked by reading the code as well as by searching it, because their searches had passed while the rules were broken.
>
> One acceptance line is left to the reviewer: the full `pnpm check` on the final tree (PROTOCOL §9.2 rule 6).

Commands ran from the worktree `../tsl-T-TRK-EXIT` with `TMPDIR=$PWD/.tmp`, `TSL_CHECK_PROFILE=ci`, node 26.13.0 and Lean 4.34.0, three at a time, at a 1-minute load of 36 to 104. No command failed and passed on a second try.

## 1. Status

| Command | Result |
|---|---|
| `node scripts/check-plan.mjs --check-trackers`, on `main` | exit 0, 885 tasks valid |
| `.tasks` tasks not `done` or `dropped` | T-TRK-EXIT only |
| findings `open` in `.tasks/TRACKER.md` §5 | none |

## 2. Findings

`FINDINGS.md` holds 274 ids, not the 83 the task text names. Each has one entry below: its state, the tasks that closed it with the commit that set each one `done`, and a proof with its output. For a test, the output is vitest's own count. No proof fails.

### Tracking

- **T1** · closed · T-TRK-01 (710d223ec)
  - `test ! -e .tasks/tracker.mjs` → exit 0
  - `npx vitest run tests/check-plan.test.ts -t 'loads both roots into one valid graph|resolves a .plan task depending on a .tasks task|reports a cycle that runs through a .plan task'` → 3 passed | 252 skipped
- **T2** · closed · T-TRK-01 (710d223ec)
  - `npx vitest run tests/check-plan.test.ts -t 'orders the .plan phase exits after the epics that restore their ADRs'` → 1 passed | 254 skipped
- **T3** · closed · T-TRK-02 (1a75954ef)
  - `npx vitest run tests/run-check-known-failures.test.ts -t 'KNOWN-FAILURE|fails on an unlisted failing test|fails when a listed test now passes'` → 5 passed | 26 skipped
- **T4** · closed · T-TRK-02 (1a75954ef), T-TRK-03 (2732be34c)
  - `npx vitest run tests/check-slots.test.ts` → 14 passed
  - `rg -n 'fileParallelism|maxWorkers: ' vitest.config.ts` → 445:        fileParallelism: !serial && definition.name !== "gherkin", / 446:        maxWorkers: serial ? 1 : workersOf[definition.name],
  - `rg -n 'check-lean-axioms.mjs", "TsLean"\]' scripts/check-steps` → 1 line: scripts/check-steps/51-lake-tslean-tests.mjs:20
  - `npx vitest run packages/translate/test/oracle-native.test.ts -t 'within the old 20 s window'` → 1 passed | 8 skipped
- **T5** · closed · T-TRK-04 (3a294a87b)
  - `npx vitest run tests/test-tree-purity.test.ts` → 36 passed
  - `npx vitest run packages/front/test/front-hygiene.test.ts -t 'the committed tree passes'` → 1 passed | 624 skipped
- **T6** · closed · T-TRK-05 (c8c2c383b)
  - `npx vitest run tests/vitest-projects.test.ts -t 'outside the list must not reach a child-process API|every file in the spawning list exists'` → 2 passed | 5 skipped
- **T7** · closed · T-TRK-06 (55eaa1088)
  - `npx vitest run tests/vitest-projects.test.ts -t 'every project of the resolved config has an explicit testTimeout'` → 1 passed | 6 skipped
  - `rg -n 'gherkin: \{' vitest.config.ts` → 422:  gherkin: { testTimeout: 30_000, hookTimeout: 30_000 },
- **T8** · closed · T-TRK-07 (e155092b3)
  - `npx vitest run tests/test-tree-purity.test.ts -t 'the mutated file lives outside the repository|the scratch copy is removed'` → 2 passed | 34 skipped
  - `rg -n 'writeFileSync|copyFileSync|cpSync|renameSync|rmSync' features` → 23 lines: features/step-definitions/VerifySteps.ts:13, features/step-definitions/VerifySteps.ts:95, features/step-definitions/VerifySteps.ts:101, features/step-definitions/VerifySteps.ts:102, features/step-definitions/VerifySteps.ts:146, features/step-definitions/VerifySteps.ts:179, features/step-definitions/VerifySteps.ts:236, features/step-definitions/PaymentFixture.ts:8, and 15 more
  - Every write goes to a temporary directory (the purity test walks `features/`).
- **T9** · closed · T-TRK-08 (6023d1a8a)
  - `npx vitest run tests/test-tree-purity.test.ts -t 'no script writes a repository-relative path'` → 10 passed | 26 skipped
  - `rg -n 'writeFileSync|copyFileSync|cpSync|renameSync|rmSync' scripts/mutation-demo.mjs` → 139:fs.writeFileSync(path.join(OUT, "mutation-demo.json"), JSON.stringify(result, null, 2) + "\n")
- **T10** · closed · T-TRK-09 (524728a81)
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 87-mutation-demo-copy` → exit 0
  - `jq -e '.fixtureSha256.before == .fixtureSha256.after' .reports/pilot/mutation-demo.json` → exit 0
- **T11** · closed · T-TRK-10 (05d712a22)
  - `test ! -e .tasks/tracker.mjs` → exit 0
  - `npx vitest run tests/check-plan.test.ts -t 'the shim is gone and no live text cites it'` → 1 passed | 254 skipped
- **T12** · closed · T-TRK-11 (0470f4d93)
  - `npx vitest run tests/check-step-10-plan-lint.test.ts` → 38 passed
- **T13** · closed · T-TRK-12 (92676c772)
  - `rg -n 'regenerate TRACKER|regenerate the tracker|add it to TRACKER' .plan/PROTOCOL.md .tasks/README.md` → no match, exit 1
  - `rg -c 'TSL_CHECK_TRACKERS=1' .plan/PROTOCOL.md` → 6
  - `rg -n 'Every plan commit on .main. regenerates both trackers' .plan/PROTOCOL.md` → 1 line: 112:- **Every plan commit on `main` regenerates both trackers.** A claim, a filing (§6 step 5), a merge (§9), a status change and a stale-claim reclaim each run `node scripts/check-plan.mjs --write` and commit **both** `.plan/TRACKER.md` and `.tasks/TRACKER.md` by explicit path (`git commit -m "..." -- <the files you edited> .plan/TRACKER.md .tasks/TRACKER.md`); `node scripts/check-plan.mjs --check-trackers` must exit 0 afterwards. A plan commit that skips it leaves `main` stale, and the next `pnpm check` on `main` fails in check-step 10 (§2).
- **T14** · closed · T-TRK-13 (b64c98777)
  - `npx vitest run tests/check-step-10-plan-lint.test.ts -t 'exactly one call'` → 5 passed | 33 skipped
- **T15** · closed · T-TRK-14 (ae44ebc34)
  - `npx vitest run tests/check-step-10-adapter.test.ts` → 11 passed
- **T16** · closed · T-TRK-15 (04bb17dcb)
  - `npx vitest run packages/front/test/specs-scratch.test.ts -t 'the spec pass writes under os.tmpdir'` → 1 passed | 6 skipped
  - `rg -n 'ts-lean-specs' tests/test-tree-purity.test.ts` → no match, exit 1
- **T17** · closed · T-TRK-16 (880396cbf)
  - `npx vitest run tests/tsl-census-readonly.test.ts` → 4 passed
  - `rg -n 'node_modules.*tsl-census' scripts/` → no match, exit 1
- **T18** · closed · T-TRK-17 (77dd11e39), T-TRK-18 (37de3fd25), T-TRK-21 (efd163be8)
  - `npx vitest run tests/check-plan.test.ts -t 'accepts a reservation below the register high-water mark'` → 1 passed | 254 skipped
  - `rg -no 'Reservations are order-free' .plan/PROTOCOL.md` → 208:Reservations are order-free
- **T19** · closed · T-TRK-19 (f4e006731)
  - `npx vitest run packages/cli/test/verify.test.ts -t 'cites a fixture-deviation row by its module id and the file'` → 1 passed | 21 skipped
- **T20** · closed · T-TRK-20 (21c3e4734)
  - `rg -no '^\| .node --experimental-strip-types scripts/gen-[a-z-]+\.mjs --check' .plan/PROTOCOL.md` → 189:| `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check / 190:| `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check / 191:| `node --experimental-strip-types scripts/gen-loop-examples.
  - `bash -c 'for g in $(rg -l -- "--check" scripts/gen-*.mjs); do rg -q "$g --check" .plan/PROTOCOL.md || { echo "missing $g"; exit 1; }; done'` → exit 0
- **T21** · closed · T-TRK-22 (4f657e651)
  - `npx vitest run packages/smt/test/replay-inputs.test.ts -t 'the NaN counterexample is REFUTED'` → 1 passed | 5 skipped
  - `rg -n 'timeoutMs' packages/smt/test/replay-inputs.test.ts` → 80:  const [spec] = await solveQueries(tsir, name, 3, { timeoutMs: SOLVER_TIMEOUT_MS }) / 84:    evidence: await replayCounterexample(path, tsir, name, { model: spec.model, depth: spec.depth, query: "spec", exact: spec.e
- **T22** · closed · T-TRK-20 (21c3e4734)
  - `rg -no 'Ticks cite a run:|the task DELETES or REWIRES code|\*\*Load flakes\.\*\*' .plan/PROTOCOL.md` → 3 lines: 171:Ticks cite a run:, 172:the task DELETES or REWIRES code, 197:**Load flakes.**
- **T23** · closed · T-TRK-23 (5a6907b2a)
  - `npx vitest run packages/drt/test/probe.test.ts -t 'an oracle line with no request pending is counted on the run that read it'` → 1 passed | 25 skipped
- **T24** · closed · T-TRK-24 (abaae2256)
  - `npx vitest run packages/drt/test/tsrunner.test.ts -t 'a leaky call that then exits the process|the settle: what is observable'` → 38 passed | 93 skipped
- **T25** · closed · T-TRK-25 (44c1f2b88)
  - `rg -n 'Date\.now|performance\.now' packages/cli/test/report.test.ts packages/cli/test/report-wide.test.ts` → no match, exit 1
  - `npx vitest run packages/cli/test/report-wide.test.ts -t 'seeded wide sweep|recorded\(\) is bounded'` → 2 passed | 23 skipped
- **T26** · closed · T-TRK-26 (cff23ccc1)
  - `rg -lU 'solveQueries|replayCounterexample|checkSat|runCheck' packages/smt/test packages/cli/test/smt-differential.test.ts | xargs rg -L -l 'imeoutMs|TIMEOUT_MS' --files-without-match || true` → 1 line: smt/test/check-isolation.test.ts
  - `npx vitest run packages/smt/test/review-soundness.test.ts packages/smt/test/plan.test.ts packages/smt/test/early-return.test.ts packages/smt/test/replay-rules.test.ts packages/smt/test/reify.test.ts packages/smt/test/fraction-value.test.ts packages/smt/test/encode-flows.test.ts` → 143 passed
  - The one file without a bound solves trivial scripts; T26 does not list it.
- **T27** · closed · T-TRK-27 (c4ca7782c)
  - `rg -n 'ff-only failed: rebase|except in a plan commit under the §5 lock|must print nothing, and a tracker edit on the branch is a bounce' .plan/PROTOCOL.md` → 264:   1. reads the diff against *Deliverables*, *Out of scope* and *Pitfalls*, and checks §7; `git diff --name-only main...<branch> -- .plan/TRACKER.md .tasks/TRACKER.md` must print nothing, and a tracker edit on the branch is a bounce (restore with `git checkout main -- .plan/TRACKER.md .tasks/TRACKER.md`, commit, and let the merge snippet regenerate them on `main`); and a path outside the task's `touches` on `main` is a bounce, even if the branch's own task file lists it (§6 step 3); / 281:     git merge --ff-only tsl/<task-id>-<slug> || { rm -f .git/tsl-main.lock/owner; rmdir .git/tsl-main.lock; echo "ff-only failed: rebase onto main and redo the §9 step 5 checks"; exit 1; } / 340:9. Never edit a file in the primary checkout except in a plan commit under the §5 lock (claim, filing, merge tracker regeneration, stale-claim release). Task-file, handoff and status edits for your own task happen in its worktree.
- **T28** · closed · T-TRK-28 (85135afdc)
  - `npx vitest run tests/check-plan.test.ts -t 'PROTOCOL.md and .tasks/README.md pass the lint'` → 1 passed | 254 skipped
  - `rg -n '^ *git switch main *$' .plan/PROTOCOL.md .tasks/README.md` → no match, exit 1
  - `rg -n 'ff-only failed: rebase' .tasks/README.md` → 77:git merge --ff-only tsl/<id>-<slug> || { rm -f .git/tsl-main.lock/owner; rmdir .git/tsl-main.lock; echo "ff-only failed: rebase onto main and redo the §9 step 5 checks"; exit 1; }
  - `rg -no 'never pasted into a long-lived interactive shell' .plan/PROTOCOL.md` → 107:never pasted into a long-lived interactive shell
- **T29** · closed · T-TRK-29 (23ee5eeac)
  - `npx vitest run tests/qadi-snapshot.test.ts` → 15 passed
- **T30** · closed · T-TRK-30 (695313cd1)
  - `npx vitest run tests/check-plan.test.ts -t 'PROTOCOL.md and .tasks/README.md pass the lint|the README claim guard prints a message|main exits 1 with one check-plan error line per snippet error'` → 3 passed | 252 skipped
- **T31** · closed · T-TRK-31 (588f50877)
  - `npx vitest run tests/check-dod-table.test.ts` → 8 passed
  - `rg -n 'check-builtin-ids.mjs' scripts/check-steps/83-builtin-ids.mjs` → 1:import { main } from "../check-builtin-ids.mjs"
- **T32** · closed · T-TRK-32 (438ec2fe8)
  - `npx vitest run tests/check-plan.test.ts -t 'quoting and spellings'` → 53 passed | 202 skipped
- **T33** · closed · T-TRK-33 (b07936b3c)
  - `rg -n 'setTimeout\(resolve, (700|50|100)\)|sleep\((700|50|100)\)' packages/drt/test/tsrunner.test.ts` → no match, exit 1
  - `rg -n 'setTimeout\(\(\) => [^)]*\), [0-9]' packages/drt/test/tsrunner.fixtures.ts` → no match, exit 1
  - `npx vitest run packages/drt/test/tsrunner.test.ts packages/drt/test/tsrunner.property.test.ts -t 'a rejection that fires while the NEXT call|random pipelined sequence'` → 2 passed | 130 skipped
- **T34** · closed · T-TRK-34 (d6d59a08b)
  - `rg -n '120_000' packages/cli/test/report.test.ts packages/cli/test/report-wide.test.ts` → no match, exit 1
  - `rg -n 'SPAWN_HANG_MS =' packages/cli/test/report-wide.test.ts` → 47:  const SPAWN_HANG_MS = 900_000
  - `npx vitest run packages/cli/test/report-wide.test.ts -t 'default-stack child'` → 19 passed | 6 skipped
- **T35** · closed · T-TRK-35 (69352d14a)
  - `rg -n 'KILL_ON_HANG' packages` → no match, exit 1
  - `rg -n 'killSignal' packages/cli/src/node-cli.d.ts` → 53:    options: { readonly cwd?: string; readonly encoding: "utf8"; readonly maxBuffer?: number; readonly timeout?: number; readonly killSignal?: string },
  - `rg -n 'CLAIMS_INTERNAL' packages/cli/test/support/wide-child.ts` → 4: * spread among them) into ONE violation that starts with CLAIMS_INTERNAL, so counting violations cannot see it. Every / 8:import { CLAIMS_INTERNAL, claimInvariants, combineClaims, judgeSpec } from "../../src/claims.ts
- **T36** · closed · T-TRK-36 (e49881207)
  - `npx vitest run packages/translate/test/oracle-native.test.ts -t 'a known-divergent partial_fixpoint times out|no request that Node diverged on'` → 2 passed | 7 skipped
- **T37** · closed · T-TRK-37 (1fb12804d)
  - `npx vitest run packages/cli/test/oracle-build.test.ts -t 'until the pipes close, not until lake exits|SIGTERM ignored'` → 9 passed | 21 skipped
  - `rg -n 'child\.on\("close"' packages/cli/src/lean/toolchain.ts` → 210:      child.on("close", (code, exitSignal) => finish(code, exitSignal, null))
  - The `exit` listener is still there, but only `close` settles a normal run.
- **T38** · closed · T-TRK-38 (8684feecd)
  - `npx vitest run packages/translate/test/scale-translate.test.ts` → 5 passed
- **T39** · closed · T-TRK-39 (2d91bf8ea)
  - `npx vitest run tests/run-check-known-failures.test.ts -t 'runs only the named check-step modules'` → 6 passed | 25 skipped
- **T40** · closed · T-TRK-40 (91f49dadf)
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 88-census-generality-fresh` → exit 0
  - `npx vitest run tests/census-generality-fresh.test.ts` → 4 passed
  - `npx vitest run tests/check-plan.test.ts -t 'exempts the generality census'` → 1 passed | 254 skipped
- **T41** · closed · T-TRK-41 (9667f0f6f)
  - `test "$(jq -r .qadi.sha .reports/tsl/census/qadi-e2e.json)" = "$(jq -r .sha scripts/qadi-pin.json)"` → exit 0
- **T42** · closed · T-TRK-42 (10506d898)
  - `npx vitest run tests/check-plan.test.ts -t 'D-19'` → 24 passed | 231 skipped
- **T43** · closed · T-TRK-43 (c3484f6e7)
  - `npx vitest run tests/check-plan.test.ts -t 'T-TRK-43'` → 6 passed | 249 skipped
  - `rg -n 'front/src/types\.ts' scripts/check-plan.mjs` → no match, exit 1
- **T44** · closed · T-TRK-44 (84af7170b)
  - `npx vitest run tests/check-plan.test.ts -t 'names the DRT mutation report in|does not exempt the DRT mutation report|the DRT mutation report is not in the class'` → 3 passed | 252 skipped
  - `node scripts/drt-mutation.mjs --check-fresh` → exit 0
- **T45** · closed · T-TRK-45 (a1274ba44)
  - `npx vitest run tests/drt-mutation-fresh.test.ts` → 35 passed
- **T46** · closed · T-TRK-46 (aefdc5b60)
  - `npx vitest run tests/run-check.test.ts -t 'deferred today|deferred profile skips the same step|the default while mutation is deferred'` → 3 passed | 24 skipped
  - `env -u TSL_CHECK_PROFILE TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 68-test-time-budget` → exit 0
- **T47** · closed · T-TRK-50 (2182864eb)
  - `npx vitest run tests/tsl-census-readonly.test.ts` → 4 passed
  - `rg -n 'TMPDIR|SCRATCH_BASE' tests/tsl-census-readonly.test.ts` → 8 lines: 25: * The children's TMPDIR (T-TRK-50): the census's `tsl-census-run-*` directories land here, not in the shared, 28:const SCRATCH_BASE = path.join(scratch, "tmp"), 29:mkdirSync(SCRATCH_BASE), 90:    env: { ...process.env, TMPDIR: SCRATCH_BASE, QADI_SRC: path.join(qadiRoot, "packages", "core", "src") },, 97:  return readdirSync(SCRATCH_BASE).filter((e) => e.startsWith(RUN_PREFIX)), 139:    const dead = mkdtempSync(path.join(SCRATCH_BASE, RUN_PREFIX)), 141:    const live = mkdtempSync(path.join(SCRATCH_BASE, RUN_PREFIX)), 143:    const fresh = mkdtempSync(path.join(SCRATCH_BASE, RUN_PREFIX))

### Confirmed bugs

- **B1** · closed · T-BUG-01 (e9928d881)
  - `npx vitest run packages/cli/test/analyze-bigint.test.ts` → 1 passed
- **B2** · closed · T-BUG-02 (0ff9656ac)
  - `npx vitest run packages/cli/test/analyze-type-valid.test.ts` → 4 passed
- **B3** · closed · T-BUG-03 (192cb3b0c)
  - `npx vitest run packages/tsir/test/value.test.ts -t 'round-trips strings spelled like the number sentinels|committed golden file current'` → 2 passed | 17 skipped
  - `npx vitest run packages/drt/test/compare.test.ts -t 'the canonical wire'` → 5 passed | 38 skipped
- **B4** · closed · T-BUG-04 (3cef91f29)
  - `npx vitest run packages/translate/test/name-collision.test.ts` → 7 passed

### C01 flow positions

- **C01.1** · closed · T-FLOW-03 (b48ea5d52), T-FLOW-04 (9e6ed830d), T-FLOW-05 (70ada310b), T-FLOW-09 (dfff255b5), T-FLOW-12 (457bd2bd5), T-FLOW-13 (854e71df3), T-FLOW-14 (67afabd39)
  - `rg -n 'wideningFlows|structuralFlows|libraryFlows' packages/front/src` → no match, exit 1
  - `rg -n '\bconversion\(|\bapplyConversion\(' packages/translate/src -g '!convert.ts'` → 2 lines: translate/src/expr.ts:617, translate/src/expr.ts:619
  - `rg -ln 'programFlows|functionFlows' packages/*/src` → 6 lines: tsir/src/flows.ts, smt/src/encode.ts, front/src/ownership/exact.ts, front/src/lower/call-flows.ts, translate/src/convert.ts, translate/src/scope.ts
  - `npx vitest run packages/tsir/test/flows.test.ts` → 1129 passed
  - The task's second example, `rg -n 'coerceTo\(' packages/translate/src`, prints nothing: T-FLOW-05 replaced `coerceTo` by `conversion`, whose only caller outside `convert.ts` is `emitExpr`.
- **C01.2** · closed · T-FLOW-03 (b48ea5d52), T-FLOW-04 (9e6ed830d)
  - `rg -n 'lambdaResults|wideningFlows' packages/*/src` → no match, exit 1
  - `npx vitest run packages/tsir/test/flows.test.ts -t 'context inheritance'` → 4 passed | 1125 skipped
- **C01.3** · closed · T-FLOW-01 (647c0ac3b), T-FLOW-02 (bebb3ac1b)
  - `test ! -e packages/front/src/tsir-walk.ts` → exit 0
  - `npx vitest run packages/tsir/test/flows-roles.test.ts` → 8 passed
- **C01.4** · closed · T-FLOW-04 (9e6ed830d), T-FLOW-06 (2742bf4b0)
  - `npx vitest run packages/front/test/ownership-exact.test.ts -t 'the catalogue rows as the parameter types library arguments are called at'` → 20 passed | 551 skipped
  - `npx vitest run packages/translate/test/library-callback-flows.test.ts` → 5 passed
- **C01.5** · closed · T-FLOW-07 (0929d1c4f), T-FLOW-19 (eea2ffcd3), T-FLOW-20 (0991b79c1)
  - `test ! -e packages/translate/test/widening-flows.test.ts` → exit 0
  - `npx vitest run packages/translate/test/conversion-point-guard.test.ts` → 8 passed
- **C01.6** · closed · T-FLOW-05 (70ada310b), T-FLOW-06 (2742bf4b0)
  - `npx vitest run packages/translate/test/flow-conversions.test.ts packages/translate/test/library-callback-flows.test.ts` → 32 passed
- **C01.7** · closed · T-FLOW-11 (3553afc40)
  - `npx vitest run packages/front/test/call-flows.test.ts -t 'relateArgument: the rule table'` → 64 passed | 288 skipped
  - `rg -n '\b(elementFlow|indexFlow|signatureFlow|flowInto)\b' packages/front/src` → no match, exit 1
  - `suppliedElements` survives as a helper of the rule table.
- **C01.8** · closed · T-FLOW-08 (9ea526718)
  - `npx vitest run packages/front/test/opaque-call-guard.test.ts -t 'one constructor of opaque call nodes|every construction path runs the relation'` → 13 passed | 18 skipped
- **C01.9** · closed · T-FLOW-04 (9e6ed830d)
  - `npx vitest run packages/front/test/ownership-exact.test.ts -t 'C01.9'` → 19 passed | 552 skipped
- **C01.10** · closed · T-FLOW-05 (70ada310b)
  - `npx vitest run packages/translate/test/convert.test.ts -t 'binds the payload through getDM'` → 2 passed | 120 skipped
  - `npx vitest run packages/translate/test/index-semantics.test.ts` → 3 passed
- **C01.11** · closed · T-FLOW-15 (8e2099399)
  - `npx vitest run packages/front/test/internal-error-sweep.test.ts` → 136 passed
  - `npx vitest run packages/tsir/test/flows-call-sites.test.ts -t 'whose declared type wraps a function'` → 22 passed | 8 skipped
- **C01.12** · closed · T-FLOW-16 (afe3856ea)
  - `npx vitest run packages/translate/test/cast-option-unwrap.test.ts` → 6 passed
- **C01.13** · closed · T-FLOW-17 (e7087ea44)
  - `npx vitest run packages/translate/test/callee-option-unwrap.test.ts packages/translate/test/call-callee-guard.test.ts` → 20 passed
  - `npx vitest run packages/front/test/optional-call-lowering.test.ts -t 'a built-in instance method read as a value'` → 2 passed | 8 skipped
- **C01.14** · closed · T-FLOW-18 (f5c3055b2)
  - `npx vitest run packages/front/test/gen-type-arguments.test.ts packages/translate/test/gen-type-arguments.test.ts` → 38 passed
- **C01.15** · closed · T-FLOW-21 (4daf70abc)
  - `npx vitest run packages/front/test/ownership-exact.test.ts -t 'T-FLOW-21'` → 42 passed | 529 skipped
- **C01.16** · closed · T-FLOW-22 (91f421e3d)
  - `npx vitest run packages/front/test/call-flows.test.ts -t 'T-FLOW-22, C01.16'` → 48 passed | 304 skipped
- **C01.17** · closed · T-FLOW-23 (1b58f1900)
  - `npx vitest run packages/front/test/type-assertion-lowering.test.ts` → 5 passed
- **C01.18** · closed · T-FLOW-24 (862165077)
  - `npx vitest run packages/translate/test/variant-cast.test.ts` → 5 passed
- **C01.19** · closed · T-FLOW-25 (54d38b79b)
  - `npx vitest run packages/translate/test/nullish-non-option-left.test.ts` → 5 passed
- **C01.20** · closed · T-FLOW-26 (66de963f7)
  - `npx vitest run packages/translate/test/flow-conversions.test.ts -t 'the C01.20 repro'` → 1 passed | 26 skipped
  - `npx vitest run packages/translate/test/convert.test.ts -t 'T-FLOW-26'` → 6 passed | 116 skipped
- **C01.21** · closed · T-FLOW-27 (4f151a1ed)
  - `npx vitest run packages/translate/test/omitted-optional-argument.test.ts` → 5 passed
- **C01.22** · closed · T-FLOW-28 (328f188fb)
  - `npx vitest run packages/translate/test/void-discards-option-void.test.ts` → 4 passed
- **C01.23** · closed · T-FLOW-29 (c7cfa05a6)
  - `npx vitest run packages/front/test/call-flows.test.ts -t 'C01.23'` → 61 passed | 291 skipped
- **C01.24** · closed · T-FLOW-30 (90234b0c2)
  - `npx vitest run packages/front/test/ownership-exact.test.ts -t 'T-FLOW-30'` → 17 passed | 554 skipped
- **C01.25** · closed · T-FLOW-31 (ffcffc06c)
  - `npx vitest run packages/translate/test/lambda-result-exactness.test.ts -t 'T-FLOW-31'` → 9 passed
- **C01.26** · closed · T-FLOW-32 (a0f5a3c59)
  - `npx vitest run packages/tsir/test/flows.test.ts -t 'C01.26'` → 1 passed | 1128 skipped
  - `npx vitest run packages/translate/test/truthiness.test.ts` → 6 passed
- **C01.27** · closed · T-FLOW-33 (c7af7304b)
  - `npx vitest run packages/front/test/call-flows.test.ts -t 'C01.27'` → 25 passed | 327 skipped
- **C01.28** · closed · T-FLOW-34 (f1f7df262)
  - `npx vitest run packages/front/test/call-flows.test.ts -t 'ecursive constraint'` → 3 passed | 349 skipped
- **C01.29** · closed · T-FLOW-35 (b1341655b)
  - `npx vitest run packages/translate/test/empty-array-local.test.ts -t 'C01.29'` → 5 passed | 4 skipped
- **C01.30** · closed · T-FLOW-36 (12d2cd8c8)
  - `npx vitest run packages/front/test/call-flows.test.ts -t 'T-FLOW-36'` → 8 passed | 344 skipped

### C02 reference graph

- **C02.1** · closed · T-REF-01 (13648b299), T-TRK-57 (03d7d2c2b)
  - `rg -n 'collectCallees|collectCalleeIds|declUses|bodyCallsSelf|scanBody|collectExtCalls|translatorRefusals|function externalReach|function cyclicComponents' packages/translate/src` → no match, exit 1
  - `rg -ln 'Object\.values\((view|value)|JSON\.stringify\([a-zA-Z]+, \(_?k' packages/translate/src` → 1 line: translate/src/program.ts
  - `npx vitest run packages/translate/test/program.test.ts -t 'lists every edge kind'` → 1 passed | 33 skipped
  - `rg -n 'Object\.(keys|values|entries)\((node|o|value|view)\b' packages/translate/src -g '!program.ts'` → 1 line: translate/src/facade.ts:458
  - `npx vitest run packages/tsir/test/walk-guard.test.ts packages/translate/test/typed-walks.test.ts` → 129 passed
  - Read as well as searched: every `Object.keys`, `values` and `entries` left in the translator is over one of its own tables or files, or in `program.ts`; the line in `facade.ts` is a comment. `mentionsLocal`, `assignsLocal` and `readsNarrowed` use the typed walkers of `tsir/src/walk.ts`. `typeKey` (`convert.ts:128`) serializes one type to compare it, and finds no reference. The walk guard now refuses the spelling the closing search missed.
- **C02.2** · closed · T-REF-01 (13648b299)
  - `npx vitest run packages/translate/test/program.test.ts -t 'C02.2'` → 1 passed | 33 skipped
- **C02.3** · closed · T-REF-01 (13648b299)
  - `npx vitest run packages/translate/test/program.test.ts -t 'T-P2-34|across modules'` → 7 passed | 27 skipped
  - `npx vitest run packages/translate/test/cross-module-ref.test.ts` → 13 passed
- **C02.4** · closed · T-REF-01 (13648b299)
  - `npx vitest run packages/translate/test/program.test.ts -t 'C02.4'` → 1 passed | 33 skipped
- **C02.5** · closed · T-OUT-01 (9a168b0b2), T-REF-01 (13648b299)
  - `npx vitest run packages/translate/test/translation.test.ts -t 'emits each declaration exactly once'` → 1 passed | 20 skipped

### C03 built-in rows

- **C03.1** · closed · T-BLT-01 (2bb987873), T-BLT-02 (bd025f465), T-BLT-03 (2146f25a6), T-BLT-04 (5d1f4e264), T-BLT-07 (933ad0204), T-BLT-11 (13f39c932), T-FLOW-11 (3553afc40), T-TRK-51 (734f81b84), T-TRK-52 (6b3b46dd3), T-TRK-53 (49ce49e8c), T-TRK-54 (781121d25), T-TRK-58 (d1085a4cd)
  - `rg -n 'LIB_CALL_TABLE|INDEX_CALLBACK_ROWS|LIB_CALL_FACADE_NAMES|DEFAULT_SORT_ROWS|SLOT_DUPLICATING|LIVE_VIEW_|NON_RETAINING_|THROWING_READS|NEEDS_INITIAL|ELEMENT_TO_STRING|OWN_KEY_READERS|ELEMENT_CALLBACKS|FOLD_CALLBACKS|MEMBERSHIP|ELEMENT_CONTAINERS|MUTATING_MEMBERS' packages -g '!packages/tsir/src/builtins/**'` → no match, exit 1
  - `npx vitest run packages/front/test/builtins-lib.test.ts -t 'has a catalogue row for every member'` → 1 passed | 35 skipped
  - `npx vitest run packages/translate/test/facade.test.ts -t 'exactly the keys|FORM_IDS|one row'` → 1 passed | 47 skipped
  - `rg -n 'REGEXP_ARGUMENT_FORMS|RECORD_OBJECT_FORMS|UNKNOWN_OBJECT_FORMS|DATE_HOST_STATICS|INSPECTING_FORMS|PASSTHROUGH_FORMS|LOCAL_TIME_FORMS' packages/*/src` → no match, exit 1
  - `rg -n 'form\.id (===|!==)' packages/*/src -g '!packages/tsir/src/builtins/**'` → no match, exit 1
  - `rg -n 'form (===|!==) "' packages/front/src packages/translate/src -g '!facade.ts' -g '!model-run.ts'` → 4 lines: front/src/lower/receiver-mutation.ts:645, front/src/lower/visited-set.ts:136, front/src/adapters/effect.ts:637, front/src/adapters/effect.ts:953
  - `rg -n 'switch \(form\)' packages/translate/src/model-run.ts` → no match, exit 1
  - `npx vitest run tests/builtin-facts-guard.test.ts tests/translate-form-guard.test.ts packages/tsir/test/forms-site-facts.test.ts packages/translate/test/model-run-forms.test.ts packages/smt/test/encode-rounding.test.ts` → 275 passed
  - `rg -n '(KEY_PRESENCE_(STATIC|INSTANCE)|ELEMENT_READS|CONTAINER_READS|STATIC_OWNERS|REBINDABLE_MEMBERS|TAKING_MEMBERS|HOLDER_LIST_MEMBERS|DATE_LOCAL_TIME_MEMBERS)\b.* = ' packages/front/src` → 5 lines: front/src/lower/receiver-mutation.ts:345, front/src/lower/receiver-mutation.ts:381, front/src/lower/module-init.ts:113, front/src/lower/module-init.ts:126, front/src/lower/module-init.ts:131
  - `rg -n 'LOCAL_BUILDER_MEMBERS|LOCAL_TIME_MEMBERS' packages/*/src` → 9 lines: front/src/lower/receiver-mutation.ts:342, tsir/src/builtins/catalogue.ts:48, tsir/src/builtins/catalogue.ts:51, tsir/src/builtins/catalogue.ts:302, tsir/src/builtins/catalogue.ts:313, tsir/src/builtins/catalogue.ts:319, tsir/src/builtins/catalogue.ts:534, translate/src/builders.ts:2, and 1 more
  - `npx vitest run packages/tsir/test/member-facts.test.ts packages/front/test/member-facts-lowering.test.ts packages/translate/test/container-reads.test.ts packages/translate/test/local-builder-rebinding.test.ts` → 24 passed
  - Read as well as searched: the names that are left in the front end are computed from `catalogueRows()`, and the guard test now refuses a list of members or owners. The four lines of `form (===|!==) "` are the exemptions T-TRK-52 names. The four `DATE_*` tables in `facade.ts` hold Lean terms, which D-03 leaves to the translator. Single comparisons with a member name are not tables and stay; §6(b)8 lists the one group that repeats a catalogue fact.
- **C03.2** · closed · T-BLT-01 (2bb987873), T-BLT-05 (17cf1295d), T-BLT-07 (933ad0204), T-BLT-09 (f75b50aa8), T-BLT-17 (13641b33d)
  - `node scripts/check-builtin-ids.mjs` → exit 0
  - `npx vitest run packages/tsir/test/builtins-ref.test.ts` → 8 passed
- **C03.3** · closed · T-BLT-01 (2bb987873), T-TRK-49 (41fc0119b)
  - `rg -n '"Readonly(Array|Set|Map)#|owner [!=]== "Readonly' packages/*/src -g '!packages/tsir/src/builtins/**'` → no match, exit 1
  - `npx vitest run packages/tsir/test/builtins-ref.test.ts -t 'alias|canonical'` → 8 passed
  - `npx vitest run tests/check-builtin-ids.test.ts -t 'rule \(d\)'` → 4 passed | 32 skipped
  - Rule (d) of `check-builtin-ids.mjs` (check-step 83) now refuses a new copy.
- **C03.4** · closed · T-BLT-02 (bd025f465), T-TRK-58 (d1085a4cd)
  - `npx vitest run packages/front/test/library-callback-facts.test.ts` → 6 passed
  - `rg -n 'const (ELEMENT_READS|CONTAINER_READS)' packages/front/src` → 2 lines: front/src/lower/module-init.ts:113, front/src/lower/module-init.ts:126
  - `rg -n 'CONTAINER_READS\.has|ELEMENT_READS\.has' packages/front/src` → 2 lines: front/src/lower/module-init.ts:579, front/src/lower/module-init.ts:662
  - Both sets are computed from the rows. They still hold names, because this scan judges syntax before a call has an origin, so each use also asks `isBuiltin`; and only a literal or `new` of a built-in constructor is a fresh container.
- **C03.5** · closed · T-BLT-08 (26ea01ab9)
  - `npx vitest run packages/translate/test/collection-constructors.test.ts` → 6 passed
  - `npx vitest run packages/front/test/collection-constructors.test.ts -t 'the modelled forms lower to a libCall carrying their form'` → 9 passed | 17 skipped
- **C03.6** · closed · T-BLT-03 (2146f25a6), T-BLT-06 (99e147691), T-BLT-07 (933ad0204), T-BLT-18 (f2bbeba27), T-BLT-19 (06bc6b3a6), T-RUN-05 (d7477983f), T-TRK-54 (781121d25)
  - `rg -n 'unmodelledCallShape|typedShapeRejection|libRow\b|libCallForm\b' packages` → no match, exit 1
  - `npx vitest run packages/tsir/test/form-migration.test.ts` → 29 passed
  - `npx vitest run tests/translate-form-guard.test.ts packages/translate/test/facade.test.ts` → 64 passed
- **C03.7** · closed · T-BLT-09 (f75b50aa8)
  - `rg -n '"lib:es/' packages/translate/src packages/smt/src packages/front/src/lower packages/front/src/ownership` → no match, exit 1
  - `npx vitest run tests/check-builtin-ids.test.ts -t 'EL-COMP-006|exits 1 naming forms.ts and the id'` → 2 passed | 34 skipped
- **C03.8** · closed · T-BLT-03 (2146f25a6)
  - `test ! -e packages/front/src/registry/es.ts` → exit 0
  - `rg -n 'readonly arity' packages/front/src/registry packages/front/src/origin.ts` → no match, exit 1
  - `npx vitest run packages/front/test/lower-expr.test.ts -t 'is the library call of the canonicalised row'` → 1 passed | 79 skipped
- **C03.9** · closed · T-BLT-05 (17cf1295d), T-BUG-05 (34143427c)
  - `npx vitest run packages/front/test/reflective-reads.test.ts` → 3 passed
- **C03.10** · closed · T-BLT-05 (17cf1295d), T-BUG-05 (34143427c)
  - `npx vitest run packages/front/test/ownership-realm.test.ts -t 'realm refusals at the extraction interface'` → 4 passed | 23 skipped
  - `rg -n 'reflectedOperationRefusal|REFLECTED_OPERATIONS' packages` → no match, exit 1
- **C03.11** · closed · T-BLT-08 (26ea01ab9)
  - `npx vitest run packages/front/test/collection-constructors.test.ts -t 'every other argument is refused TSL-E205'` → 17 passed | 9 skipped
  - `npx vitest run packages/translate/test/collection-constructors.test.ts` → 6 passed
- **C03.12** · closed · T-BUG-06 (df0b14412)
  - `npx vitest run packages/front/test/externals-register.test.ts` → 2 passed
- **C03.13** · closed · T-BLT-10 (9a73df177)
  - `npx vitest run packages/translate/test/optional-length.test.ts` → 3 passed
- **C03.14** · closed · T-BLT-12 (1058df50c)
  - `npx vitest run packages/translate/test/optional-chain-calls.test.ts` → 12 passed
- **C03.15** · closed · T-BLT-13 (01284e76f), T-BLT-14 (09c484243)
  - `npx vitest run packages/translate/test/index-semantics.test.ts packages/translate/test/at-call.test.ts` → 11 passed
  - `rg -n 'atIndex|atIdx' packages/translate/src` → 4 lines: translate/src/facade.ts:218, translate/src/facade.ts:220, translate/src/facade.ts:251, translate/src/facade.ts:252
  - The two `.at()` rows are the only users of the `.at()` models.
- **C03.16** · closed · T-BLT-15 (bcb81faa0)
  - `npx vitest run packages/translate/test/nested-option.test.ts -t 'an array of optionals never reaches Lean as a nested option'` → 5 passed | 9 skipped
- **C03.17** · closed · T-BLT-16 (ddee816af)
  - `npx vitest run packages/translate/test/index-eval-order.test.ts` → 2 passed
- **C03.18** · closed · T-BLT-20 (29019f8c9)
  - `rg -n 'REFLECTIVE_READERS|REALM_REFUSED' packages/front/test` → no match, exit 1
- **C03.19** · closed · T-BLT-21 (05750e04d)
  - `npx vitest run packages/translate/test/opaque-entries.test.ts` → 29 passed
- **C03.20** · closed · T-BLT-22 (b4b7f20aa)
  - `npx vitest run packages/front/test/effect-adapter-golden.test.ts` → 2 passed
  - `npx vitest run packages/tsir/test/form-migration.test.ts -t 'pkg'` → 6 passed | 23 skipped
- **C03.21** · closed · T-BLT-23 (d711d1bdd)
  - `npx vitest run packages/front/test/spec-libcall-guard.test.ts` → 46 passed
- **C03.22** · closed · T-BLT-24 (0115fa24e)
  - `npx vitest run packages/tsir/test/builtins-forms-constructors.test.ts -t 'C03.22'` → 3 passed | 28 skipped
  - `npx vitest run packages/front/test/collection-constructor-refusals.test.ts -t 'C03.22'` → 1 passed | 13 skipped
- **C03.23** · closed · T-BLT-24 (0115fa24e)
  - `npx vitest run packages/tsir/test/builtins-forms-constructors.test.ts -t 'C03.23'` → 4 passed | 27 skipped
- **C03.24** · closed · T-BLT-25 (1dac777d8)
  - `npx vitest run packages/translate/test/collection-constructors-annotated.test.ts -t 'C03.24'` → 3 passed | 4 skipped
- **C03.25** · closed · T-BLT-25 (1dac777d8)
  - `npx vitest run packages/translate/test/collection-constructors-annotated.test.ts -t 'C03.25'` → 4 passed | 3 skipped
- **C03.26** · closed · T-BLT-24 (0115fa24e)
  - `npx vitest run packages/front/test/collection-constructor-refusals.test.ts -t 'C03.26'` → 1 passed | 13 skipped
  - `npx vitest run packages/tsir/test/builtins-forms-constructors.test.ts -t 'C03.26'` → 3 passed | 28 skipped
- **C03.27** · closed · T-BLT-26 (c2c54d151)
  - `npx vitest run packages/tsir/test/expr-codec-forms.test.ts` → 6 passed
- **C03.28** · closed · T-BLT-27 (839081f34)
  - `npx vitest run tests/check-builtin-ids.test.ts -t 'a regular expression literal after|an id split across string pieces is read as assembled'` → 2 passed | 34 skipped
- **C03.29** · closed · T-BLT-27 (839081f34)
  - `npx vitest run tests/check-builtin-ids.test.ts -t 'an @effect/ import inside the catalogue|a failing self-test exits 1|check step 83'` → 36 passed
  - `npx vitest run tests/check-plan.test.ts -t 'the catalogue index is an APPEND_ONLY entry|every concrete append-only path'` → 2 passed | 253 skipped
- **C03.30** · closed · T-BLT-28 (16f07bdff)
  - `npx vitest run tests/check-builtin-ids.test.ts -t 'a slash after a postfix'` → 1 passed | 35 skipped
- **C03.31** · closed · T-BLT-28 (16f07bdff)
  - `npx vitest run tests/check-builtin-ids.test.ts -t 'a literal inside a group, an indexed array or a template substitution'` → 1 passed | 35 skipped
- **C03.32** · closed · T-BLT-29 (c84f45e69)
  - `npx vitest run packages/tsir/test/builtins-catalogue.test.ts -t 'constructor rows'` → 2 passed | 16 skipped
- **C03.33** · closed · T-BLT-30 (944e7d47b)
  - `npx vitest run tests/check-builtin-ids.test.ts -t 'a long run of independent conditional or logical values'` → 1 passed | 35 skipped
- **C03.34** · closed · T-BLT-30 (944e7d47b)
  - `npx vitest run tests/check-builtin-ids.test.ts -t 'the cost is linear in the nesting'` → 1 passed | 35 skipped
- **C03.35** · closed · T-BLT-30 (944e7d47b)
  - `npx vitest run tests/check-builtin-ids.test.ts -t 'a unary, postfix, typeof, void, await, new or optional-chain operand'` → 1 passed | 35 skipped
- **C03.36** · closed · T-BLT-30 (944e7d47b)
  - `npx vitest run tests/check-builtin-ids.test.ts -t 'a word after a dot is a property name'` → 1 passed | 35 skipped
- **C03.37** · closed · T-BLT-30 (944e7d47b)
  - `npx vitest run tests/check-builtin-ids.test.ts -t 'the lexer misreads that remain are fixed or listed'` → 1 passed | 35 skipped
- **C03.38** · closed · T-BLT-31 (34495b0ea)
  - `npx vitest run packages/front/test/optional-chain-forms.test.ts packages/tsir/test/option-receiver-forms.test.ts` → 27 passed
  - `rg -n 'optionalResult' packages` → no match, exit 1
- **C03.39** · closed · T-BLT-32 (10ff80c19)
  - `npx vitest run packages/translate/test/truthiness.test.ts -t 'T-BLT-32'` → 3 passed | 3 skipped
- **C03.40** · closed · T-BLT-33 (378a0f050)
  - `npx vitest run packages/translate/test/nonnull-in-chain.test.ts` → 8 passed
  - `rg -no 'Option \(Option|neither an option' spec/components/008-tsl-diagnostics.md` → 79:neither an option / 79:Option (Option / 334:Option (Option / 459:neither an option / 459:Option (Option
- **C03.41** · closed · T-BLT-34 (1abc480a2)
  - `npx vitest run packages/translate/test/nested-option.test.ts -t 'the option shapes Lean rejected translate'` → 4 passed | 10 skipped
- **C03.42** · closed · T-BLT-34 (1abc480a2)
  - `npx vitest run packages/translate/test/facade.test.ts -t 'every option-result row of FACADE decides|the checker rejects an option-result row'` → 2 passed | 46 skipped
- **C03.43** · closed · T-BLT-34 (1abc480a2)
  - `npx vitest run packages/translate/test/nested-option.test.ts -t 'C03.43'` → 1 passed | 13 skipped
- **C03.44** · closed · T-BLT-35 (86bfd0eae)
  - `npx vitest run packages/translate/test/empty-array-local.test.ts` → 9 passed
- **C03.45** · closed · T-BLT-36 (eed899071)
  - `npx vitest run packages/front/test/collection-constructor-refusals.test.ts -t 'an element type with the same Lean carrier'` → 5 passed | 9 skipped
- **C03.46** · closed · T-BLT-37 (c42307172)
  - `npx vitest run packages/translate/test/nullish-non-option-left.test.ts` → 5 passed

### C04 value codec

- **C04.1** · closed · T-BUG-03 (192cb3b0c), T-VAL-01 (6e1872f90)
  - `rg -n 'unambiguousJson|\bunambiguous\b|\bretype\b|ambiguous' packages/drt/src packages/cli/src/commands/analyze.ts` → no match, exit 1
  - `npx vitest run packages/drt/test/compare.test.ts -t 'the canonical wire'` → 5 passed | 38 skipped
- **C04.2** · closed · T-VAL-03 (bffc633b5), T-VAL-04 (80f3b7844), T-VAL-05 (7d955d4ba), T-VAL-06 (b499ec8df), T-TRK-55 (3af19e3da)
  - `rg -n 'tslValueEncoder|encodingInhabits|function codec\(|function tupleCodec|function keyKind' packages/*/src` → no match, exit 1
  - `npx vitest run packages/drt/test/arbitrary.test.ts -t 'refusal parity with the codec over the corpus'` → 1 passed | 54 skipped
  - `npx vitest run packages/translate/test/codec-block.test.ts` → 9 passed
  - `rg -n 'mentions(RegExp|Date|Effect|Unknown)\(' packages/translate/src -g '!types.ts' -g '!regex-term.ts'` → 10 lines: translate/src/oracle.ts:199, translate/src/codec.ts:468, translate/src/codec.ts:469, translate/src/codec.ts:470, translate/src/codec.ts:471, translate/src/codec.ts:478, translate/src/codec.ts:484, translate/src/codec.ts:488, and 2 more
  - `npx vitest run packages/translate/test/no-codec-agreement.test.ts` → 75 passed
- **C04.3** · closed · T-SRC-01 (2bb987873), T-VAL-04 (80f3b7844)
  - `rg -n 'function (unaliased|resolveDecl|resolveAlias|resolveType)\b' packages/*/src` → 2 lines: tsir/src/decls.ts:91, tsir/src/decls.ts:98
  - `npx vitest run packages/tsir/test/value.codec.test.ts -t 'an alias-typed record keeps declaration order'` → 1 passed | 117 skipped
- **C04.4** · closed · T-VAL-02 (206503fe2)
  - `rg -n 'unitsOf|UNITS_CACHE|stringUnits|charCodeAt\(i\)\)' packages/drt/src packages/cli/src packages/smt/src` → no match, exit 1
- **C04.5** · closed · T-VAL-05 (7d955d4ba)
  - `rg -n 'function numLiteral\b|function leanStr\b' packages/translate/src` → no match, exit 1
  - `npx vitest run packages/translate/test/codec-block.test.ts -t 'the one writer of each Lean literal'` → 1 passed | 8 skipped
- **C04.6** · closed · T-VAL-02 (206503fe2), T-VAL-05 (7d955d4ba)
  - `npx vitest run packages/translate/test/oracle.test.ts -t 'T-P4-11, T-VAL-05'` → 1 passed | 6 skipped
  - `npx vitest run packages/translate/test/codec-block.test.ts -t 'the oracle file references the codecs and defines none'` → 1 passed | 8 skipped
- **C04.7** · closed · T-VAL-03 (bffc633b5)
  - `npx vitest run packages/tsir/test/value.codec.test.ts -t 'probe regressions'` → 4 passed | 114 skipped
- **C04.8** · closed · T-VAL-07 (cbcd1d771)
  - `rg -n 'until T-CHK-06' packages fixtures` → no match, exit 1
  - `npx vitest run packages/translate/test/throw-values.test.ts` → 5 passed
- **C04.9** · closed · T-VAL-08 (1c6795bef)
  - `rg -n 'decl\??\.k === "alias"|\bk === "alias"' packages/drt/src packages/smt/src packages/cli/src packages/translate/src` → 2 lines: translate/src/type-decls.ts:138, translate/src/program.ts:293
  - `npx vitest run packages/translate/test/alias-lens.test.ts` → 204 passed
  - These two are kind dispatches, the allowlist T-VAL-08 recorded.
- **C04.10** · closed · T-VAL-09 (468b9b0fb)
  - `rg -n 'SENTINEL_SPELLINGS|unambiguous|\bretype\b|encodingInhabits|tslValueEncoder|ValueTypeContext|stringTyped|sentinelText|UNITS_CACHE' packages/*/src` → no match, exit 1
  - The pattern `encodeValue|decodeValue` of T-VAL-09 now matches a parameter name in `drt/src/run.ts:661` (T-P5-11), not the deleted exports; it is left out here.

### C05 Lean names

- **C05.1** · closed · T-NAME-01 (c49ef9254)
  - `npx vitest run packages/translate/test/cross-module-ref.test.ts packages/cli/test/cross-module-ref.test.ts` → 19 passed
- **C05.2** · closed · T-NAME-01 (c49ef9254)
  - `rg -n 'let leanRoot|currentLeanRoot|withLeanRoot' packages scripts` → no match, exit 1
  - `npx vitest run packages/translate/test/lean-names.test.ts -t 'is independent of the root'` → 1 passed | 16 skipped
- **C05.3** · closed · T-NAME-01 (c49ef9254), T-OUT-02 (055d397d4), T-OUT-05 (a1d51d8f9), T-OUT-09 (8fd55cf9b), T-OUT-10 (ad75e63fe), T-TRK-47 (0fb6d3fbf)
  - `rg -n 'leanBase|leanModuleSuffix|moduleIdentity|namespacePrefix' packages/cli/src scripts` → no match, exit 1
  - `rg --hidden -n -F -e '.indexOf(":")' -e '.replace(/^.*#/' packages/front/src packages/smt/src packages/translate/src` → 1 line: smt/src/names.ts:152
  - `npx vitest run packages/tsir/test/ids.test.ts packages/smt/test/names.test.ts` → 23 passed
  - `rg -n -F -e 'indexOf("#")' -e 'indexOf("#", ' -e 'split("#")' packages/*/src scripts/lib -g '!packages/tsir/src/ids.ts' -g '!packages/tsir/src/schema.ts'` → no match, exit 1
  - `rg -n -e "indexOf\(['\"]#" -e "split\(['\"]#" -e "\[\^#\]" packages/*/src scripts --glob '!packages/tsir/src/ids.ts' --glob '!packages/tsir/src/schema.ts'` → 2 lines: scripts/check-harness.mjs:56, scripts/mutation-policy.mjs:387
  - `rg -n 'moduleOfId|moduleOfKey' packages/*/src` → no match, exit 1
  - `npx vitest run tests/id-grammar-guard.test.ts tests/id-grammar-callers.test.ts packages/translate/test/id-grammar-names.test.ts` → 25 passed
- **C05.4** · closed · T-NAME-01 (c49ef9254)
  - `npx vitest run packages/translate/test/lean-names.test.ts -t 'LeanNames.forDeclaration'` → 9 passed | 8 skipped
  - `rg -n 'withEmissionNames\(|declarationNames\(|reservingFresh\(' packages/translate/src -g '!lean-names.ts' -g '!scoped-names.ts'` → no match, exit 1
  - `withEmissionNames` is defined in `scoped-names.ts` and called only by `lean-names.ts`.
- **C05.5** · closed · T-NAME-01 (c49ef9254)
  - `rg -n 'function leanName|types\.leanName|function declName' packages/translate/src -g '!lean-names.ts'` → no match, exit 1
  - `npx vitest run packages/translate/test/lean-names.test.ts -t 'spells a type by its kind'` → 1 passed | 16 skipped
- **C05.6** · closed · T-OUT-03 (ebcd9634a)
  - `test ! -e packages/translate/src/backward.ts` → exit 0
  - `npx vitest run packages/translate/test/backward-mode.test.ts` → 32 passed

### C06 runner and replay

- **C06.1** · closed · T-RUN-01 (567338754), T-RUN-07 (7d35e2975)
  - `rg -n 'runTs\b|ModuleWorker|tslToJs|decodeArgs' packages` → no match, exit 1
  - `rg -n 'new Worker\(' packages/*/src` → 1 line: drt/src/tsrunner.ts:469
- **C06.2** · closed · T-RUN-01 (567338754)
  - `rg -n 'tslToJs|decodeArgs' packages` → no match, exit 1
  - `npx vitest run packages/smt/test/reify.test.ts` → 28 passed
- **C06.3** · closed · T-RUN-03 (4f18cc698), T-RUN-04 (7ccbad7b3)
  - `npx vitest run packages/cli/test/analyze-lean-replay.test.ts packages/cli/test/replay-target.test.ts` → 62 passed
- **C06.4** · closed · T-RUN-02 (7a229d6d8)
  - `rg -n '@ts-lean/drt|drt/src' packages/smt` → no match, exit 1
  - `jq -e '(.dependencies|keys) == ["@ts-lean/tsir","z3-solver"]' packages/smt/package.json` → exit 0
- **C06.5** · closed · T-RUN-02 (7a229d6d8)
  - `npx vitest run packages/smt/test/reify.test.ts packages/smt/test/replay-rules.test.ts -t 'C06.5'` → 7 passed | 80 skipped
- **C06.6** · closed · T-RUN-05 (d7477983f)
  - `rg -n '"__result"|l:__result|RESULT_BINDINGS' packages/*/src -g '!packages/tsir/src/ids.ts'` → no match, exit 1
  - `npx vitest run packages/smt/test/bindings.test.ts` → 15 passed
- **C06.7** · closed · T-RUN-06 (8d66bde0b)
  - `npx vitest run packages/cli/test/drt-post-state.test.ts` → 8 passed
  - `rg -n 'answers no post-state' packages/*/src` → no match, exit 1
- **C06.8** · closed · T-RUN-08 (914934dbd)
  - `npx vitest run packages/drt/test/tsrunner.test.ts -t 'C06.8.*count, leaky|a timer that throws after the call returned is a fault'` → 3 passed | 128 skipped
- **C06.9** · closed · T-RUN-09 (01948c61f)
  - `npx vitest run packages/cli/test/analyze-lean-replay.test.ts -t 'T-RUN-09'` → 8 passed | 25 skipped
  - `rg --sort path -no 'oracle build timed out' docs/cli.md spec/components/010-smt-analyzer.md` → 5 lines: docs/cli.md:53, docs/cli.md:127, spec/components/010-smt-analyzer.md:14, spec/components/010-smt-analyzer.md:353, spec/components/010-smt-analyzer.md:354
- **C06.10** · closed · T-RUN-10 (619bb9149)
  - `npx vitest run packages/smt/test/string-bound.test.ts` → 19 passed
- **C06.11** · closed · T-RUN-11 (fd0713a7b)
  - `node scripts/drt-mutation.mjs --list | rg -c 'post-'` → 15
  - `jq -e '[.mutants[]|select(.id|test("post-"))] | length > 0 and all(.status=="killed")' .reports/tsl/drt/mutation.json` → exit 0
  - `tests/drt-mutation-post-state.test.ts` was not run: the deferred profile excludes it (D-21).
- **C06.12** · closed · T-RUN-12 (0f3cd2734)
  - `node scripts/drt-mutation.mjs --list | rg 'post-long'` → post-long:backward.ts#bump  TsLeanProject/Backward/Oracle.lean:13 (synthetic) / post-long:backward.ts#bumpGuarded  TsLeanProject/Backward/Oracle.lean:20 (synthetic) / post-long:backward.ts#drain  TsLeanProject/Backward/O
  - `rg -n '0 targets|post-long|perClass|D-06' tests/drt-mutation-post-state.test.ts` → 65:      "post-long:backward.ts#bump", / 69:      "post-long:backward.ts#bumpGuarded", / 74:      "post-long:backward.ts#drain", / 77:      "post-long:backward.ts#setLevel", / 79:    expect(POST_OPS).toEqual(["post-ok-st
  - Same exclusion as C06.11: the tests are cited by text, not run.
- **C06.13** · closed · T-RUN-13 (93a2fe5b2)
  - `npx vitest run packages/cli/test/drt.test.ts -t 'T-RUN-13'` → 6 passed | 24 skipped
  - `npx vitest run packages/cli/test/verify-interrupt.test.ts -t 'T-RUN-13|lake-timeout|timed out'` → 12 passed
- **C06.14** · closed · T-RUN-14 (e2c970b4f)
  - `npx vitest run packages/cli/test/oracle-build.test.ts -t 'T-RUN-14'` → 2 passed | 28 skipped

### C07 pipeline and toolchain

- **C07.1** · closed · T-PIPE-04 (99823becf)
  - `npx vitest run packages/cli/test/pipeline.test.ts -t 'structure: type-valid extraction'` → 5 passed | 55 skipped
  - `node scripts/check-extract-callers.mjs` → exit 0
- **C07.2** · closed · T-PIPE-01 (eda04fcbd), T-PIPE-03 (5b2d0338a), T-PIPE-06 (95891f44e)
  - `rg -n '\.elan/bin/(lake|lean)' packages scripts spec/scripts tests -g '!packages/cli/src/lean/**'` → no match, exit 1
  - `rg -l --sort path '\.elan/bin/lake' packages scripts spec` → 3 lines: spec/README.md, spec/components/013-tsl-report.md, spec/process/definitions-of-done.md
  - `node scripts/check-lean-seam.mjs` → exit 0
  - The task's literal command also matches three documents (last line). No code outside the toolchain module matches.
- **C07.3** · closed · T-PIPE-02 (92331d484)
  - `rg -n 'check-lean-axioms\.mjs|kernelAuditProgram' packages/cli/src/commands packages/cli/src/pipeline` → no match, exit 1
  - `npx vitest run packages/cli/test/lean-audit.test.ts -t 'auditLibrary with a stub toolchain'` → 9 passed | 45 skipped
- **C07.4** · closed · T-PIPE-02 (92331d484)
  - `rg -n 'lakeSrcDir|repositoryPackage|libraryConfig' packages/cli/src scripts` → no match, exit 1
  - `npx vitest run packages/cli/test/lean-audit.test.ts -t 'the one lakefile.toml reader'` → 3 passed | 51 skipped
- **C07.5** · closed · T-PIPE-04 (99823becf)
  - `npx vitest run packages/cli/test/pipeline.test.ts -t 'written in pipeline/layout.ts only|states the repository corpus once'` → 2 passed | 58 skipped
- **C07.6** · closed · T-PIPE-04 (99823becf)
  - `rg -n 'verifyCorpus|verifyProject' packages scripts` → no match, exit 1
  - `npx vitest run packages/cli/test/pipeline.test.ts -t 'runSteps: the skip rule'` → 9 passed | 51 skipped
- **C07.7** · closed · T-PIPE-05 (de8f8d557)
  - `rg -n 'cli/src' packages/drt packages/front packages/smt packages/tsir -g '*.ts' | rg 'import' | rg -v 'cli/src/lean/index\.ts'` → no match, exit 1
  - `rg -n 'export function corpusFunctions' packages/*/src` → 1 line: cli/src/pipeline/drt-corpus.ts:37
- **C07.8** · closed · T-PIPE-04 (99823becf)
  - `npx vitest run packages/cli/test/pipeline.test.ts -t 'T-P2-58'` → 12 passed | 48 skipped
  - `npx vitest run packages/cli/test/verify-project.test.ts -t 'pins another checkout'` → 1 passed | 7 skipped
- **C07.9** · closed · T-BUG-02 (0ff9656ac)
  - `npx vitest run packages/cli/test/analyze-type-valid.test.ts -t 'not named tsconfig.json'` → 1 passed | 3 skipped
- **C07.10** · closed · T-PIPE-01 (eda04fcbd)
  - `npx vitest run packages/cli/test/lean-toolchain.test.ts -t 'checkToolchainVersion|a lake that reports another Lean version'` → 4 passed | 41 skipped
- **C07.11** · closed · T-PIPE-07 (0aa556b10)
  - `node scripts/check-extract-callers.mjs` → exit 0
  - `npx vitest run tests/check-extract-callers.test.ts` → 9 passed
- **C07.12** · closed · T-PIPE-08 (478d11886)
  - `npx vitest run packages/cli/test/pipeline.test.ts -t 'T-PIPE-08'` → 11 passed | 49 skipped
- **C07.13** · closed · T-PIPE-09 (87c3fa12b)
  - `npx vitest run packages/cli/test/drt.test.ts -t 'T-PIPE-09'` → 11 passed | 19 skipped
  - `npx vitest run packages/cli/test/lean-toolchain.test.ts -t 'T-PI'` → 10 passed | 35 skipped
- **C07.14** · closed · T-PIPE-10 (9f7e9bd55)
  - `rg -n '(const|function) goldenFileName' packages scripts` → 1 line: tsir/src/goldens.ts:73
  - `test ! -e packages/translate/test/support/goldens.ts` → exit 0
- **C07.15** · closed · T-PIPE-11 (ef95384a9)
  - `rg -nP '\b(?:spawn|spawnSync|execSync|execFile|execFileSync|fork)\s*\(\s*(lake\.path|resolveLake\(\)\.path|lakeBin)' scripts spec/scripts tests -g '!scripts/check-lean-seam.mjs'` → no match, exit 1
  - `npx vitest run packages/cli/test/lean-toolchain.test.ts -t 'T-PIPE$|spawning the resolved lake binary by variable'` → 2 passed | 43 skipped
- **C07.16** · closed · T-PIPE-12 (2a845455e)
  - `rg -n 'resolveLake\([^)]*\)\s*\.\s*path|lakeBin' scripts spec/scripts tests -g '!scripts/check-lean-seam.mjs'` → no match, exit 1
  - `npx vitest run packages/cli/test/lean-toolchain.test.ts -t 'T-PIPE-12'` → 2 passed | 43 skipped

### C08 claim levels

- **C08.1** · closed · T-CLAIM-01 (d14b03cc3), T-CLAIM-02 (f472536e8), T-CLAIM-06 (33cfa32ca)
  - `rg -n 'ALLOWED|t\.axioms\.every|kernelChecked &&|PROVEN with a disallowed axiom' packages/cli/src -g '!claims.ts' -g '!**/lean/**'` → no match, exit 1
  - `npx vitest run packages/cli/test/claims.test.ts -t 'judgeTheorem'` → 3 passed | 173 skipped
- **C08.2** · closed · T-CLAIM-02 (f472536e8), T-PIPE-02 (92331d484)
  - `rg -n 'ALLOWED_AXIOMS\s*[:=]' packages` → 1 line: cli/src/lean/kernel-audit.ts:48
- **C08.3** · closed · T-CLAIM-03 (3d2bfedb6)
  - `rg -n 'function aggregateVerdict|type Verdict =|ReplayVerdict' packages/cli/src/commands packages/smt/src` → no match, exit 1
  - `npx vitest run packages/cli/test/claims.test.ts -t 'judgeSpec'` → 13 passed | 163 skipped
- **C08.4** · closed · T-CLAIM-04 (8a2aa170e), T-CLAIM-05 (49c29a8df)
  - `npx vitest run packages/cli/test/claims.test.ts -t 'judgeFidelity'` → 8 passed | 168 skipped
  - `rg -l '"(PROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"' packages/smt/src packages/drt/src` → no match, exit 1
- **C08.5** · closed · T-CLAIM-02 (f472536e8), T-CLAIM-05 (49c29a8df)
  - `npx vitest run packages/cli/test/claims.test.ts -t 'judgeAssumption'` → 1 passed | 175 skipped
- **C08.6** · closed · T-CLAIM-05 (49c29a8df), T-TRK-56 (1af6c9e66)
  - `npx vitest run packages/cli/test/claims.test.ts -t 'every level of every property'` → 9 passed | 167 skipped
  - `npx vitest run packages/cli/test/report.test.ts -t 'every level appears|T-PS-07'` → 2 passed | 42 skipped
  - `rg -n '"(PROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"' packages/smt/src packages/drt/src` → no match, exit 1
  - `rg -n 'describeDischarge|InputDomainDischarge\b' packages/drt/src` → no match, exit 1
  - `npx vitest run tests/claim-level-words-guard.test.ts` → 9 passed
- **C08.7** · closed · T-CLAIM-01 (d14b03cc3), T-CLAIM-02 (f472536e8), T-CLAIM-03 (3d2bfedb6), T-CLAIM-04 (8a2aa170e), T-CLAIM-05 (49c29a8df)
  - `npx vitest run packages/cli/test/claims.test.ts -t 'freshness'` → 14 passed | 162 skipped
  - `npx vitest run packages/cli/test/report.test.ts -t 'a stale smt module|C08.7'` → 7 passed | 37 skipped
- **C08.8** · closed · T-CLAIM-05 (49c29a8df)
  - `npx vitest run packages/cli/test/claims.test.ts -t 'C08.8|are refused by name'` → 3 passed | 173 skipped
- **C08.9** · closed · T-CLAIM-05 (49c29a8df)
  - `npx vitest run packages/cli/test/claims.test.ts -t 'C08.9'` → 2 passed | 174 skipped
  - `npx vitest run packages/cli/test/report.test.ts -t 'C08.9'` → 2 passed | 42 skipped
- **C08.10** · closed · T-CLAIM-08 (22974c8ed)
  - `rg -n 'deps' packages/cli/test/support/wide-child.ts` → 113:  // theoremBoundaries walks `deps` of the declaration a theorem is about (combineClaims, then claimInvariants on the result) / 114:  "verify.declarations.deps": () => { / 116:    w.verify.declarations.find((x: any) 
  - `npx vitest run packages/cli/test/report-wide.test.ts -t 'default-stack child'` → 19 passed | 6 skipped
- **C08.11** · closed · T-CLAIM-09 (cb8ce450a)
  - `npx vitest run packages/cli/test/report.test.ts -t 'T-CLAIM-09: the analyze bench'` → 3 passed | 41 skipped
- **C08.12** · closed · T-CLAIM-07 (5352ed0f1)
  - `rg -n '\bexact\b *[?]?:|\.exact\b' packages/cli/src/claims.ts` → no match, exit 1
  - `npx vitest run packages/cli/test/claims.test.ts -t 'C08.12'` → 3 passed | 173 skipped
- **C08.13** · closed · T-CLAIM-10 (18fecee3f)
  - `npx vitest run packages/cli/test/report.test.ts -t 'C08.13'` → 6 passed | 38 skipped
  - `node scripts/check-report-claims.mjs` → exit 0
- **C08.14** · closed · T-CLAIM-09 (cb8ce450a)
  - `npx vitest run packages/cli/test/report-wide.test.ts -t 'C08.14'` → 1 passed | 24 skipped

### C09 checker adapter

- **C09.1** · closed · T-CHK-01 (ba3e6d9f2), T-CHK-03 (369fa1bf3), T-CHK-04 (2ab5b846f), T-CHK-05 (0c662e852), T-CHK-07 (f5876beda)
  - `rg -n -e 'checker\.[a-zA-Z]+\(' packages/front/src -g '!tsapi.ts' -g '!tsapi/**'` → no match, exit 1
  - `node scripts/check-front-hygiene.mjs` → exit 0
- **C09.2** · closed · T-CHK-03 (369fa1bf3), T-CHK-04 (2ab5b846f), T-CHK-06 (961115388)
  - `rg -nU 'as unknown as \{[^}]*\b(getTarget|getSymbol|getAliasSymbol|elementFlags|objectFlags|hasRestParameter|flags|valueDeclaration|declarations|intrinsicName)\b' packages/front/src -g '!tsapi.ts' -g '!tsapi/**'` → no match, exit 1
  - `npx vitest run packages/front/test/tuple-types.test.ts` → 17 passed
- **C09.3** · closed · T-CHK-02 (86d45f84c)
  - `rg -n 'withScratch|scratchMap|savedIds|savedDeclIds' packages/front/src` → no match, exit 1
  - `npx vitest run packages/front/test/types-detached.test.ts` → 14 passed
- **C09.4** · closed · T-CHK-04 (2ab5b846f)
  - `npx vitest run packages/front/test/call-flows.test.ts` → 352 passed
- **C09.5** · closed · T-CHK-03 (369fa1bf3), T-CHK-04 (2ab5b846f)
  - `rg -n 'try \{' packages/front/src/lower/call-flows.ts packages/front/src/types/map-type.ts` → no match, exit 1
  - `npx vitest run packages/front/test/call-flows.test.ts -t 'checker panics'` → 3 passed | 349 skipped
  - `npx vitest run packages/front/test/tsapi.test.ts -t 'panic'` → 5 passed | 59 skipped
- **C09.6** · closed · T-CHK-08 (91aa545bd)
  - `npx vitest run packages/front/test/externals-params.test.ts -t 'C09.6'` → 2 passed | 12 skipped
- **C09.7** · closed · T-CHK-09 (6a3b0d6c1)
  - `npx vitest run packages/front/test/await-using-refusal.test.ts` → 8 passed
- **C09.8** · closed · T-CHK-10 (233ae44b1)
  - `npx vitest run packages/front/test/for-of-head.test.ts tests/differential/for-of-head.differential.test.ts` → 14 passed
- **C09.9** · closed · T-CHK-11 (fa0e3bb2f)
  - `npx vitest run packages/front/test/record-identity.test.ts packages/translate/test/record-identity.test.ts` → 19 passed
- **C09.10** · closed · T-CHK-12 (e8008b9c6)
  - `npx vitest run packages/front/test/project-outside-root.test.ts packages/cli/test/project-outside-root.test.ts` → 39 passed
- **C09.11** · closed · T-CHK-13 (a73d2f144)
  - `npx vitest run packages/front/test/lower-panic.test.ts -t 'the 17 reached survivors|the set the traced targets reach'` → 12 passed | 141 skipped
  - `npx vitest run packages/front/test/panic-survivors.test.ts` → 34 passed
- **C09.12** · closed · T-CHK-14 (e9d085f06)
  - `npx vitest run packages/front/test/mono-defaults.test.ts packages/translate/test/mono-defaults.test.ts` → 28 passed
- **C09.13** · closed · T-CHK-15 (7ca40cd02)
  - `npx vitest run packages/front/test/front-hygiene.test.ts -t 'every rule the script exports has a planted case|the three brands are closed|test-seam|a rule added to the script'` → 21 passed | 604 skipped
- **C09.14** · closed · T-CHK-16 (b278cfe99)
  - `npx vitest run packages/front/test/scale-sweep.test.ts` → 32 passed
  - `npx vitest run packages/cli/test/scale-bound.test.ts -t 'C09.14'` → 2 passed | 8 skipped
  - `npx vitest run packages/tsir/test/flows-call-sites.test.ts -t 'C09.14'` → 3 passed | 27 skipped
- **C09.15** · closed · T-CHK-17 (b8dad4ebe), T-CHK-18 (d4d84d424)
  - `npx vitest run packages/front/test/externals-params.test.ts -t 'C09.15'` → 4 passed | 10 skipped
- **C09.16** · closed · T-CHK-19 (61dd9c9e9)
  - `npx vitest run packages/front/test/externals-params.test.ts -t 'C09.16'` → 8 passed | 6 skipped
- **C09.17** · closed · T-CHK-19 (61dd9c9e9)
  - `npx vitest run packages/front/test/externals-params.test.ts -t 'a union with a tuple member is one array|a module lists an id once'` → 2 passed | 12 skipped
- **C09.18** · closed · T-CHK-11 (fa0e3bb2f)
  - `npx vitest run packages/front/test/record-identity.test.ts -t 'C09.18'` → 1 passed | 16 skipped
- **C09.19** · closed · T-CHK-20 (e8dee011c)
  - `npx vitest run packages/front/test/empty-tuple.test.ts -t 'empty tuple never loses the program'` → 7 passed
- **C09.20** · closed · T-CHK-21 (f3ded1f9e)
  - `npx vitest run packages/drt/test/rest-params.test.ts packages/translate/test/rest-params.test.ts` → 11 passed
- **C09.21** · closed · T-CHK-22 (9fd66c1a3)
  - `npx vitest run packages/translate/test/switch-default-only.test.ts -t 'a default-only switch from source'` → 4 passed | 14 skipped
- **C09.22** · closed · T-CHK-16 (b278cfe99)
  - `npx vitest run packages/tsir/test/flows-call-sites.test.ts -t 'C09.22'` → 4 passed | 26 skipped
- **C09.23** · closed · T-CHK-23 (c4aa72e98)
  - `npx vitest run packages/front/test/empty-tuple.test.ts -t 'scan-any|scan-only|scan-class'` → 3 passed | 4 skipped
- **C09.24** · closed · T-CHK-25 (244316fbe)
  - `npx vitest run packages/front/test/rest-function-types.test.ts packages/translate/test/rest-params.test.ts packages/tsir/test/rest-migration.test.ts` → 74 passed
  - `rg -n 'refuseArrayRestParameter|refuseArrayRestCall' packages` → no match, exit 1
- **C09.25** · closed · T-CHK-24 (ec33063cb)
  - `npx vitest run packages/front/test/rest-function-types.test.ts -t 'C09.25'` → 18 passed | 8 skipped
- **C09.26** · closed · T-CHK-26 (cca80e84c)
  - `npx vitest run packages/front/test/types-detached.test.ts -t 'T-CHK-26'` → 2 passed | 12 skipped
- **C09.27** · closed · T-CHK-27 (318e5063e)
  - `npx vitest run packages/translate/test/tuples.test.ts -t 'each refused position has its code and message'` → 1 passed | 15 skipped
  - `rg -n 'callRestTuple.*TSL-E217' packages/translate/test` → no match, exit 1
- **C09.28** · closed · T-CHK-28 (a3a85d18d)
  - `rg -n 'Services<Keys>[^-]' spec` → no match, exit 1
- **C09.29** · closed · T-CHK-29 (c31b02d2c)
  - `npx vitest run packages/front/test/callable-object-types.test.ts` → 52 passed
- **C09.30** · closed · T-CHK-30 (4bee73f3a)
  - `npx vitest run packages/front/test/overloaded-function-types.test.ts` → 22 passed
- **C09.31** · closed · T-CHK-31 (ad099bca4)
  - `npx vitest run packages/translate/test/switch-scrutinee-once.test.ts` → 28 passed
- **C09.32** · closed · T-CHK-32 (e6ef53b72)
  - `npx vitest run packages/front/test/switch-default-fallthrough.test.ts` → 6 passed
- **C09.33** · closed · T-CHK-33 (b80ae3009)
  - `npx vitest run packages/front/test/switch-negative-label.test.ts` → 8 passed
- **C09.34** · closed · T-CHK-34 (d39c7c9fa)
  - `npx vitest run packages/front/test/switch-clause-exits.test.ts` → 9 passed
- **C09.35** · closed · T-CHK-35 (2c00c367f)
  - `npx vitest run packages/front/test/numeric-literal-range.test.ts` → 14 passed
- **C09.36** · closed · T-CHK-36 (cd5991ba9)
  - `npx vitest run packages/translate/test/switch-default-only.test.ts packages/translate/test/stmt.test.ts -t 'try|loop jump|clause'` → 12 passed | 30 skipped
- **C09.37** · closed · T-CHK-13 (a73d2f144)
  - `npx vitest run packages/front/test/panic-survivors.test.ts -t 'C09.37'` → 5 passed | 29 skipped
- **C09.38** · closed · T-CHK-37 (90d48110f)
  - `npx vitest run packages/front/test/sibling-declarators.test.ts` → 131 passed
- **C09.39** · closed · T-CHK-38 (9405604ce)
  - `npx vitest run packages/front/test/service-port-infinite-literal.test.ts -t 'C09.39'` → 6 passed
- **C09.40** · closed · T-CHK-39 (b2d0b832c)
  - `npx vitest run packages/front/test/numeric-literal-range.test.ts -t 'Omit|key type|typeOnly'` → 1 passed | 13 skipped
- **C09.41** · closed · T-CHK-39 (b2d0b832c)
  - `npx vitest run packages/front/test/numeric-literal-range.test.ts -t 'older cause'` → 14 passed
- **C09.42** · closed · T-CHK-39 (b2d0b832c)
  - `npx vitest run packages/front/test/numeric-literal-range.test.ts` → 14 passed
  - `rg -n 'except .TSL-E218., which' spec/components/008-tsl-diagnostics.md` → 263:`packages/front/test/lower-expr.test.ts`, except `TSL-E218`, which `packages/front/src/lower/module.ts` and
- **C09.43** · closed · T-CHK-40 (b9409addf)
  - `npx vitest run packages/front/test/lower-panic.test.ts -t 'every census survivor of the four files'` → 66 passed | 87 skipped
- **C09.44** · closed · T-CHK-41 (ebbf9a574)
  - `npx vitest run packages/front/test/empty-tuple.test.ts -t 'the scan catches the contained panic'` → 2 passed | 5 skipped
- **C09.45** · closed · T-CHK-42 (a39cb5452)
  - `npx vitest run packages/front/test/field-callee.test.ts` → 7 passed
- **C09.46** · closed · T-CHK-43 (7f398571f)
  - `npx vitest run packages/front/test/mono-inference.test.ts` → 8 passed
- **C09.47** · closed · T-CHK-16 (b278cfe99)
  - `rg -n '\.push\(\.\.\.' packages/*/src` → 3 lines: tsir/src/bulk.ts:4, tsir/src/bulk.ts:12, cli/src/claims.ts:570
  - `npx vitest run packages/tsir/test/spread-calls.test.ts` → 9 passed
  - The three hits are comments.
- **C09.48** · closed · T-CHK-45 (1dbeef75d)
  - `npx vitest run packages/front/test/type-map-checkpoint.test.ts` → 6 passed
- **C09.49** · closed · T-CHK-46 (3ab160cb1)
  - `npx vitest run packages/front/test/overloaded-declaration.test.ts` → 10 passed
- **C09.50** · closed · T-CHK-47 (74d5b0913)
  - `npx vitest run packages/front/test/lower-panic.test.ts -t 'every census survivor of the four files'` → 66 passed | 87 skipped
  - `npx vitest run packages/front/test/panic-survivors.test.ts -t 'C09.50'` → 2 passed | 32 skipped
- **C09.51** · closed · T-CHK-48 (c33600171)
  - `rg -nU '\} catch \{' packages/front/src/mono.ts packages/front/src/lower/module.ts` → no match, exit 1
  - `npx vitest run packages/front/test/catch-panic-not-defect.test.ts` → 8 passed

### C10 translator outcomes

- **C10.1** · closed · T-OUT-01 (9a168b0b2), T-OUT-02 (055d397d4), T-OUT-06 (6a1b2cd7d), T-OUT-07 (e16f3a5c5)
  - `rg -n 'translateProgram|translateModules|ModuleBlocks|renderExternalTemplate|loadProgram|FunsExternal_Template' packages scripts tests` → no match, exit 1
  - `rg -n 'open TsLean|import TsLean\.Value|contentHash' packages/cli/src/corpus.ts` → no match, exit 1
  - `npx vitest run packages/translate/test/translation.test.ts -t 'translate\(\): files, modules and outcomes'` → 8 passed | 13 skipped
- **C10.2** · closed · T-OUT-02 (055d397d4)
  - `rg -n 'findDeclLine|REFUSAL_COMMENT|leanText' packages/translate/src/sourcemap.ts` → no match, exit 1
  - `node --experimental-strip-types scripts/check-corpus-sourcemaps.mjs` → exit 0
- **C10.3** · closed · T-OUT-01 (9a168b0b2), T-OUT-04 (eb4a86b37), T-REF-01 (13648b299)
  - `rg -n 'translatorRefusals|programFacts' packages/*/src spec/components` → no match, exit 1
  - `npx vitest run packages/translate/test/translation.test.ts -t 'the oracle table'` → 2 passed | 19 skipped
- **C10.4** · closed · T-OUT-01 (9a168b0b2)
  - `rg -n 'EmitContext' packages` → no match, exit 1
  - `npx vitest run packages/translate/test/declaration-scope.test.ts` → 6 passed
- **C10.5** · closed · T-OUT-01 (9a168b0b2)
  - `rg -n 'fresh: \(' packages/translate/test` → no match, exit 1
  - `rg -c 'expect\(' packages/translate/test | awk -F: '{s+=$2} END {print s}'` → 7899
- **C10.6** · closed · T-OUT-02 (055d397d4)
  - `node scripts/check-translate-imports.mjs` → exit 0
  - `npx vitest run tests/check-translate-imports.test.ts` → 6 passed
- **C10.7** · closed · T-OUT-08 (0b76698eb)
  - `npx vitest run packages/translate/test/spread-merge-optional.test.ts packages/translate/test/emission-throw-sweep.test.ts` → 9 passed
- **C10.8** · closed · T-OUT-11 (6dbf5b9a9)
  - `npx vitest run packages/translate/test/record-fn-field-error-type.test.ts` → 7 passed
- **C10.9** · closed · T-OUT-12 (255339876)
  - `npx vitest run packages/translate/test/constant-line-sites.test.ts` → 4 passed
- **C10.10** · closed · T-OUT-13 (7917bf5f9)
  - `npx vitest run packages/translate/test/constant-names-function.test.ts` → 11 passed
- **C10.11** · closed · T-OUT-14 (cd5750ed2)
  - `npx vitest run packages/translate/test/constant-record-lambda-field.test.ts` → 5 passed
- **C10.12** · closed · T-OUT-15 (a318f737c)
  - `npx vitest run packages/translate/test/constant-calls-function.test.ts -t 'T-OUT-15'` → 16 passed | 49 skipped
  - `npx vitest run packages/translate/test/mutation-stmt-constants.test.ts -t 'a call of a pure function declared before it'` → 1 passed | 22 skipped
- **C10.13** · closed · T-OUT-16 (8f5bf62dc)
  - `npx vitest run packages/translate/test/constant-initialiser-16.test.ts` → 25 passed
- **C10.14** · closed · T-OUT-17 (c6216d90a)
  - `npx vitest run packages/translate/test/constant-initialiser-17.test.ts` → 11 passed
- **C10.15** · closed · T-OUT-18 (b10d54857)
  - `npx vitest run packages/translate/test/constant-calls-function.test.ts -t 'C10.15'` → 20 passed | 45 skipped
- **C10.16** · closed · T-OUT-19 (0b514407d)
  - `npx vitest run packages/translate/test/constant-calls-function.test.ts -t 'C10.16'` → 5 passed | 60 skipped
- **C10.17** · closed · T-OUT-20 (3a258d515)
  - `npx vitest run packages/translate/test/constant-calls-function.test.ts -t 'C10.17'` → 11 passed | 54 skipped
- **C10.18** · closed · T-OUT-21 (0bdef6538)
  - `npx vitest run packages/translate/test/long-function-body.test.ts -t 'each row is emitted or refused|the checked module elaborates whole'` → 2 passed | 33 skipped
- **C10.19** · closed · T-OUT-22 (712f0e76f)
  - `npx vitest run packages/translate/test/scale-translate.test.ts` → 5 passed
- **C10.20** · closed · T-OUT-23 (0b36e8704)
  - `npx vitest run packages/translate/test/expression-chain-depth.test.ts -t 'elaborates whole and agrees with Node on every branch|too deep is refused|each row is emitted flat'` → 4 passed | 16 skipped
- **C10.21** · closed · T-OUT-24 (6024edd95)
  - `npx vitest run packages/translate/test/stmt.test.ts -t 'T-OUT-24'` → 1 passed | 23 skipped
  - `npx vitest run packages/translate/test/long-function-body.test.ts -t 'the checked module elaborates whole'` → 1 passed | 34 skipped
- **C10.22** · closed · T-OUT-25 (1f602f3f1)
  - `npx vitest run packages/translate/test/elaboration-depth-spec.test.ts` → 5 passed
- **C10.23** · closed · T-OUT-26 (8e229180d)
  - `npx vitest run packages/translate/test/expression-chain-depth.test.ts -t 'T-OUT-26'` → 4 passed | 16 skipped
- **C10.24** · closed · T-FLOW-37 (ef5aad5aa)
  - `rg -n 'errName:|flows: \{ sites:|fresh: \(' packages/translate/test` → no match, exit 1
  - `rg -n 'moduleFiles|FunsExternal_Template|translateProgram|translateModules|oracleTable|moduleIdentity|withLeanRoot|currentLeanRoot' packages scripts` → no match, exit 1
  - `npx vitest run packages/translate/test/declaration-scope.test.ts` → 6 passed

### C11 value sources

- **C11.1** · closed · T-FLOW-10 (61f52d938), T-SRC-03 (06b1707eb), T-SRC-04 (447b27eeb)
  - `rg -n '\b(valueFlow|liveViewRoot|resultSharesReceiverSlots|isAllocation|isFreshTemporary|isFreshAllocation|holdsSharedValue|chainsFresh)\b|function contentsOf' packages/front/src packages/front/test` → no match, exit 1
  - `npx vitest run packages/front/test/value-sources.test.ts` → 155 passed
  - `ownership/local.ts:518` has a local `contentsOf` that only calls the shared `valueContents`; the deleted function is gone.
- **C11.2** · closed · T-SRC-02 (2e72f4d59)
  - `rg -lU 'new Set(<[^>]*>)?\(\[\s*"num",\s*"bigint",\s*"str",\s*"bool"' packages/*/src` → 1 line: tsir/src/decls.ts
- **C11.3** · closed · T-SRC-01 (2bb987873), T-SRC-02 (2e72f4d59), T-TRK-48 (77396b999)
  - `rg -n '^(export )?(function|const) (unaliased|recordOf|recordsOf|resolveDecl|fieldValue|fieldValueType)\b' packages/front/src packages/translate/src` → no match, exit 1
  - `rg -n '^(export )?(function|const) (unaliased|recordOf|recordsOf|resolveDecl|resolveAlias|resolveType|fieldValueType)\b' packages/*/src` → 5 lines: tsir/src/decls.ts:91, tsir/src/decls.ts:98, tsir/src/decls.ts:103, tsir/src/decls.ts:110, tsir/src/decls.ts:118
  - `rg -n '"resolve" in' packages/*/src` → 1 line: tsir/src/decls.ts:27
  - `npx vitest run packages/tsir/test/decls.test.ts tests/declaration-lens-guard.test.ts` → 34 passed
- **C11.4** · closed · T-SRC-04 (447b27eeb)
  - `npx vitest run packages/front/test/ownership-local.test.ts packages/front/test/ownership-params.test.ts packages/front/test/receiver-mutation.test.ts -t 'admits'` → 24 passed | 2391 skipped
- **C11.5** · closed · T-SRC-05 (7e3b14d37), T-TRK-48 (77396b999)
  - `rg -n 'k === "alias"\) return' packages/front/src/ownership` → no match, exit 1
  - `rg -nU 'while \([^)]*\.k === "ref"' packages/*/src` → no match, exit 1
  - `npx vitest run packages/front/test/alias-chains.test.ts` → 17 passed
  - `npx vitest run packages/front/test/ownership-exact-alias-chain.test.ts` → 4 passed
- **C11.6** · closed · T-SRC-05 (7e3b14d37)
  - `npx vitest run packages/front/test/alias-chains.test.ts -t 'spec wrapper'` → 11 passed | 6 skipped
  - `rg -n 'depth\s*(>|>=)\s*[0-9]+' packages/front/src/specs.ts || true` → no match
- **C11.7** · closed · T-SRC-05 (7e3b14d37)
  - `rg -n '\bvalueFlow\b' packages/front/src packages/front/test` → no match, exit 1
## 3. `fulfils` ledger

- `grep -cE '^status: done$'` over the eight task files (T-P4-12, T-P3-12, T-P2-34, T-P2-57, T-P2-59, T-P2-58, T-P0-67, T-PS-07) → **8**.
- No `.plan` phase exit waits on the epics any more: every `.tasks` task that T-P2-EXIT, T-P3-EXIT, T-P4-EXIT and T-PS-EXIT name is `done`.

## 4. Decision verification

"At `87316129`" is copied from the epic exit reports, or from the decision when it states the number. "Not recorded" means neither has it.

### D-02 flow positions

| Check | At `87316129` | Now | |
|---|---|---|---|
| Hand-kept flow lists / places to register a flow | 5 / 5 | 0 / 1 | pass |
| A new TSIR field fails `tsc` | not recorded | an optional field added to the kind `not` gives one error, at its row in `flows.ts` (tried on `025382c6a`; the schema and `flows.ts` have not changed since) | pass |
| Every flow field reached under every host | not recorded | `flows.test.ts`: 1129 passed | pass |
| One caller of the conversion point | several `coerceTo` sites | `emitExpr` only; the guard test passes | pass |
| Goldens and corpus | — | 53 goldens and 158 corpus files byte-identical | pass |
| `drt --profile pr` | not recorded | 142 functions, 27604 cases, 0 divergences | pass |

Two comments in `ownership/exact.ts` (`:652`, `:806`) still name the deleted function `coerceValue`.

### D-03 built-in rows

| Check | At `87316129` | Now | |
|---|---|---|---|
| Fact tables | 26 | one catalogue, `FACADE` and `EFFECT_ROWS`; the lists of members left in the front end are computed from the catalogue | pass |
| Lists of forms, members or owners outside the catalogue, and branches on a form | not recorded | none but the nine exemptions `builtin-facts-guard.test.ts` names with their reasons; the guard tests pass | pass |
| Places that parse a built-in id | 12 | 1; `check-builtin-ids.mjs` and its self-test exit 0 | pass |
| Places that handle an owner alias | 12 | 1; rule (d) of the same script refuses a new one | pass |
| The decision's probe | accepted, or Lean that did not build | the six test files of C03.5 and C03.9 to C03.12 pass, 100 tests | pass |
| A missing `FACADE` row fails `tsc` | not recorded | renaming the row `Array.some:idx` gives a type error in `facade.ts` | pass |
| Cost of adding a built-in | 12 files in 2 commits (T-P2-30) | T-P6-99 added three string members in 1 commit with 3 source files (row, form, `FACADE`), 7 test files and fixtures, and 2 spec files. Since T-TRK-53 the SMT and reference-run tables must name the form too | pass |

### D-04 value codec

| Check | At `87316129` | Now | |
|---|---|---|---|
| Probes, in TypeScript and Lean | failing (C04.7, B3) | pass; `lake build TsLean.Tests.Value TsLean.Tests.Oracle` exits 0 | pass |
| Deleted names in `packages/*/src` | present | no match | pass |
| Corpus generated twice | not recorded | byte-identical both times | pass |
| `TSL-E509` in the corpus | 0 | 0 | pass |
| Oracle entries | 102 | 198 | pass |
| PROVEN theorems | 586 | 956 of 956; `verify --gate` writes the committed digest byte for byte | pass |
| Nightly DRT, at least 10⁶ cases | 1 000 070 cases, 0 divergences | 142 functions, 1 000 090 cases, 0 divergences, 0 harness failures; run on `025382c6a` and not repeated, because the corpus, its Lean, `drt`, the oracle and the codec have not changed since | pass |

### D-05 translator linking and names

| Check | At `87316129` | Now | |
|---|---|---|---|
| JSON walks over TSIR in the translator | six walkers | `program.ts` only; `walk-guard.test.ts` keeps it so | pass |
| Id parsers outside the owner | about six | none; `id-grammar-guard.test.ts` keeps it so | pass |
| Hand-built scopes in translator tests | 9 places | `rg -n 'fresh: \('` finds none | pass |
| Deep imports of the translator | 4 files | none; `check-translate-imports.mjs` exits 0 | pass |
| Emissions per declaration | up to 3 | 1 | pass |
| Order and environment independence | not recorded | 158 files byte-identical across two processes | pass |

### D-06 runner and replay

| Check | At `87316129` | Now | |
|---|---|---|---|
| The bigint reproduction | crash, no report | REFUTED, report written, exit 0 | pass |
| `runTs`, `tslToJs`, `decodeArgs`, `TsRunOutcome` in `packages` | present | no match | pass |
| `smt` depends on `drt` | yes | no | pass |
| Runner property test | none | passes (1000 sequences) | pass |
| `vitest run packages/smt` | 7.4 s, 168 tests (T-RUN-02) | 16.9 s, 362 tests, with 4 workers at load 42, on `025382c6a`; `packages/smt` has not changed since | the expected drop is not shown; `RUN-exit.md` §8 found the same |
| REFUTED rows without a Lean side | every row | 0 of 1 in the corpus report | pass |

### D-07 and D-12 pipeline and toolchain

| Check | At `87316129` | Now | |
|---|---|---|---|
| Hard-coded toolchain paths in code | 24 | 0 outside `cli/src/lean/` | pass |
| Seam rules L1 to L5 | none | `check-lean-seam.mjs` exits 0, 2389 files; the red proofs are its tests and `PIPE-exit.md` §2 | pass |
| `TSL_LAKE=/nonexistent ts-lean verify` | not recorded | exit 2, names the path, no report | pass |
| `analyze` on an ill-typed project | exit 0, false REFUTED | exit 2, `TSL-E001` | pass |
| `pipeline.test.ts` without Lean | none | 60 passed | pass |
| `lean-scenarios.mjs --check` | none | 12 scenarios equal the real toolchain | pass |
| Lines in `commands/verify.ts` | 1231 | 982, against an expected 450 (`PIPE-exit.md` §5: about two thirds is the report code) | pass on that reading |
| D-12's revisit trigger (another package's source runs Lean) | — | has not fired; `drt` starts Node and the oracle command it is given | pass |

### D-08 claim levels

| Check | At `87316129` | Now | |
|---|---|---|---|
| Copies of the PROVEN rule | 4 | 1, `claims.ts` | pass |
| Allowed-axiom lists | 2 | 1, `cli/src/lean/kernel-audit.ts` | pass |
| No level word in `smt` or `drt` sources | not recorded | none since T-TRK-56; `claim-level-words-guard.test.ts` keeps it so | pass |
| Corpus claims gate | none | `check-report-claims.mjs` exits 0, 409 declarations | pass |

### D-09 checker adapter and value sources

| Check | At `87316129` | Now | |
|---|---|---|---|
| Checker calls outside the adapter | about 113 | 0; the hygiene gate exits 0 | pass |
| Flag masks and handle views outside the adapter | present | none | pass |
| `withScratch` | present | none | pass |
| Primitive-kind sets | 4 | 1, `decls.ts` | pass |
| Lookup functions outside `decls.ts` | several | none; `declaration-lens-guard.test.ts` keeps it so | pass |
| Census time within 10 % | see `CHK-exit.md` §1.7 | T-CHK-07 against its base, `bench-front.mjs --qadi`, three pairs: ratios 0.79, 0.74 and 1.24, median 0.79 | pass; noisy, the load moved from 49 to 19 |

### D-10 "one X"

| Command in the acceptance list | Output | Reading |
|---|---|---|
| `rg -n 'tsir/0\.[4-9]' packages/tsir/src` | 48 lines | Cannot be empty any more: later tasks raised the schema version, each with its own CCR. What it protected still holds: no source but `version.ts` spells a version (`rg -n '"tsir/0\.[0-9]+"' packages/*/src -g '!version.ts'` → no match) |
| `rg -ln 'function (resolveDecl\|unaliased)\b' packages` | `packages/tsir/src/decls.ts` | pass |
| `rg -n 'ALLOWED_AXIOMS\s*[:=]' packages` | 1 line | pass |
| `rg -n 'smt-analyze/[4-9]' packages` | 31 lines | Cannot be empty any more: T-CLAIM-09 moved the format to `smt-analyze/4`. It is the only version in the sources |

### D-11 regenerated artifacts

- 134 commits since `87316129` touch the digest, the goldens or the Lean corpus, and each names a task. One of them, `5e9b6179a`, is a merge of `main` into T-P6-52's own branch. None is a stand-alone edit.
- 48 of them change the digest's claims part. The verdict stays `pass` throughout. PROVEN goes from 586 to 956.
- I read the handoff log of every task involved, and each change is explained there:

| What changed | Tasks | The handoff's reason |
|---|---|---|
| More declarations, extracted or translated | T-CHK-11, T-CLAIM-10, T-P5-05, T-P5-06, T-P5-10, T-P5-09, T-BLT-22, T-P0-31, T-P0-45, T-P0-46, T-P0-74, T-P0-75, T-P0-79, T-P2-31, T-P5-03b, T-P6-71, T-P6-72, T-P6-74 | a new corpus module, or declarations that were refused and are now modelled; each count is given |
| Fewer declarations | T-P2-25, T-P6-13 | a refused declaration became type-only; three generic types are no longer counted as refusals |
| More theorems | T-P2-23, T-P2-31, T-P0-78, T-P2-119, T-P2-24, T-P0-46, T-P2-142, T-P5-04a to T-P5-04e, T-P5-13, T-P6-27, T-P6-71, T-P6-72, T-P2-28 | ported or new proofs, listed by name or module, all PROVEN |
| Theorems renamed | T-BLT-13 | `atIndex_*` became `getIndex_*` with the model it proves |
| Fewer theorems | T-P2-26 (586 to 582), T-P2-138 (958 to 956) | lemmas about hypotheses that no longer exist |
| Theorems lost and restored | T-P5-04b, T-P5-04c, T-P5-04a, T-P5-04e, T-P6-56 | branches made in parallel each carried a digest without the others' theorems; the train regenerated it on the joined tree (T-P5-13 for the P5 ports, `e303e7dd5` for T-P6-56) |
| Register entries added | T-P6-52, T-P6-54 (realm), T-P5-12 (input domains), T-P5-17 (sequential effects), T-P6-91 (function inputs), and with the corpus modules above | assumptions that were made and not recorded, or that a new module makes |
| Register entries removed | T-P2-26, T-P2-23 (`20d228ae8`), T-P2-138, T-P6-79 | an external hypothesis that was proved or is no longer needed; four ids replaced by nine more exact ones |

## 5. Re-walk

| Module | Interface today | If it were deleted | Leak found |
|---|---|---|---|
| `tsir/src/flows.ts` (851 lines) | flow sites of a program, read by exactness, the translator and SMT | five lists would come back | none |
| `tsir/src/decls.ts` (120) | resolve a type to its declaration | six or more alias walks would come back | none |
| `tsir/src/ids.ts` (38) | module and name of an id | every message would parse ids | none |
| `tsir/src/builtins/` | one row per built-in, one form per call shape | 26 tables would come back | none; one group of member names in the front end repeats a fact, see §6(b)8 |
| `tsir/src/value.ts` (1173), `ValueCodec` | encode, decode, inhabits | DRT, SMT and the oracle would each need a codec | none; the no-codec reasons are in `codec.ts` `noCodecReason` |
| `translate/src/program.ts` (657) | the reference graph, linking | six walkers would come back | none |
| `translate/src/lean-names.ts` (512) | the names of one declaration | every emitter would need the spelling rules | none |
| `translate/src/translation.ts` (320) | `translate()` and its outcomes | the CLI would assemble files again | none |
| `drt/src/tsrunner.ts` (686) | run a TypeScript function | two workers would come back | none |
| `cli/src/replay-target.ts` (188) | the port SMT replays through | SMT would import DRT again | none |
| `cli/src/pipeline/` | extract, translate, build, audit | each command would wire its own steps | none |
| `cli/src/lean/` | the Lean toolchain | 24 paths and every spawn would come back | none |
| `cli/src/claims.ts` (1840) | the only judge of a claim level | the PROVEN rule would be written again | none |
| `front/src/tsapi.ts` (887) | the checker, as named queries | 113 raw calls would come back | none; every caller must wrap its reads, see programme 2 |
| `front/src/value-sources.ts` (390) | where a value comes from | four freshness rules would come back | none |

No module is shallow: each deletion spreads its complexity over several callers, and the tests of §2 cross these interfaces.

A rule held where a guard matches the thing itself, and broke where the guard or the search matches one spelling of it. T-TRK-47, 48, 49, 51, 52, 54 and 56 left guards, and none of those rules has broken since. T-TRK-57 and T-TRK-58 widened two guards for the same reason.

The architecture review of 2026-12-23 covers the same modules in depth: `/tmp/claude-1002/s/323511946075/scratchpad/architecture-review-20261223-233010.html`, not committed. The report of this programme, with a before and after card for each of the 11 candidates, is `/home/yopu/.local/state/tslean-reports/architecture-review-20261225-050654.html` (2026-12-25), not committed.

## 6. Residuals

### (a) Existing findings not fully closed

None.

Ten findings came back during the programme and are closed again: C05.3 (T-TRK-47), C11.3 and C11.5 (T-TRK-48), C03.3 (T-TRK-49), C03.1 (T-TRK-51 to T-TRK-54 for forms, T-TRK-58 for members), C03.6 (T-TRK-54), C04.2 (T-TRK-55), C08.6 (T-TRK-56), C02.1 (T-TRK-57), C03.4 (T-TRK-58).

### (b) New candidates for the next architecture review

The panel record `.tasks/reports/AR2-filing-plan.md` already takes six candidates of the 2026-12-23 review into programme 2: the checker adapter's panic rule, one module per built-in family, one verdict for refusals, the carrier module, the library-adapter seam and the oracle protocol. Its FORM and CARR epics also cover the growth of `front/src/lower/expr.ts` (1813 lines at `87316129`, 4437 now) and `translate/src/expr.ts` (1324, 3208). The candidates below are the ones it leaves open.

1. **The "one owner" searches are not all gates** · Strong
   - Files: the deletion checks of the epic exit reports; `tests/*-guard.test.ts`.
   - Problem: ten findings came back. Every rule that has its own guard holds; the others are searched only when an exit runs.
   - Solution: one table-driven test holding every structural rule of D-02 to D-10. Programme 2 plans such a gate in its ARC epic.
2. **The front end and SMT still walk TSIR as untyped JSON** · Worth exploring
   - Files: `front/src/lower/module.ts:402-440` (three walks), `types/context.ts:556-575`, `adapters/effect.ts:789`, `smt/src/encode.ts:126-140`.
   - Problem: `mentionedDeclarations` decides on its own what refers to a declaration, as the translator's walkers did. D-05 covers only the translator, so this is not C02.1.
   - Solution: use `tsir/src/walk.ts`, or move the reference part of `program.ts` into `tsir`.
3. **`ts-lean report` hides a malformed Lean side** · Worth exploring
   - Files: `cli/src/commands/report.ts`, `cli/src/claims.ts`.
   - Problem: an smt row whose `lean` is `{"k":"diverge"}` or `{"k":"harness"}` without its fields gives exit 1, "internal error", and no file. Checked on 2026-12-22; that code has not changed since.
   - Solution: refuse the input as a located usage error, exit 2.
4. **The committed digest pins the size and hash of the report** · Worth exploring (candidate 7 of the 2026-12-23 review)
   - Files: `cli/src/commands/verify.ts:818-832`, `cli/test/golden/corpus.report.digest.json`.
   - Problem: the file changes when no claim does.
   - Solution: commit only the claims part. The file is in D-11's closed class (R3) and specified by EL-COMP-013 §6, so a proposal must supersede D-11 R3, add a test that two runs are byte-identical, and pin every field that carries evidence.
5. **The callers of `mangleIdent`** · Speculative (candidate 8 of that review)
   - Files: `translate/src/stmt.ts:689`.
   - Problem: the review says three sites skip `ctx.lean.local`; they do not. What remains is the fallback `|| stmt.name`, which would hide a missing name.
   - Solution: make a missing name an internal error.
6. **The start of the CCR pattern is untested** · Speculative
   - Files: `scripts/check-plan.mjs:503`, `tests/check-plan.test.ts`.
   - Problem: with the `^` removed, all tests passed (checked on 2026-12-22; there is still no such case).
   - Solution: one case with text before `CCR-EL-`.
7. **Two evidence documents are out of date** · Speculative
   - Files: `.reports/tsl/ci/README.md:43`, `.reports/pilot/MUTATION-DEMO.md:3`.
   - Problem: the first says a local `pnpm check` runs the excluded test files, which stopped being true with T-TRK-46. The second says `scripts/mutation-demo.mjs` generated it; that script writes only the JSON file.
   - Solution: correct both sentences.
8. **One scan of module state still compares member names** · Speculative
   - Files: `front/src/lower/module-init.ts:663-664`.
   - Problem: the scan knows by name that `set` stores its second argument and `push` and `unshift` all of theirs. The catalogue row says the same in `facts.valueArgs`, and also that a `Map` stores its key, which the scan leaves out. Five programs that store a constant as such a key were tried: the four that then write through it are refused, and the one that does not is extracted. So no wrong output is known. Any other member is refused, and it is no table, so it does not reopen C03.1. The comparisons also do not ask whose member it is (`isBuiltin`), unlike the reads one line above. The reviewer tried eighteen more programs (ten that write through a stored key, four object literals with their own `set` or `push`): the sixteen that change the constant are refused, the two that do not are extracted.
   - Solution: read `valueArgs` there, and ask `isBuiltin` first.

Dropped from the first draft: the three type relations that gave up past a nesting limit. T-P6-82 (`6ac5e6df9`) replaced the limits by `RelatedPairs` (`ownership/exact.ts:637`).

## 7. Metrics

| File | Commits since `87316129` | Lines then | Lines now |
|---|---|---|---|
| `front/src/lower/expr.ts` | 143 | 1813 | 4437 |
| `translate/src/expr.ts` | 139 | 1324 | 3208 |
| `front/src/types.ts` | 101 | 2282 | 13 (split into `types/` by T-P0-80) |
| `front/src/lower/module.ts` | 73 | 1335 | 2559 |
| `drt/src/run.ts` | 37 | 1122 | 1632 |
| `translate/src/stmt.ts` | 42 | 720 | 1341 |
| `front/src/ownership/exact.ts` | 34 | 1115 | 1470 |
| `translate/src/funs.ts` | 32 | 362 | 554 |
| `front/src/lower/call-flows.ts` | 31 | 310 | 1017 |
| `translate/src/oracle.ts` | 30 | 634 | 582 |
| `cli/src/commands/verify.ts` | 24 | 1231 | 982 |

| Package | Test files then | Test files now | Tests now |
|---|---|---|---|
| `packages/cli` | 8 | 52 | 993 |
| `packages/drt` | 5 | 31 | 534 |
| `packages/front` | 43 | 225 | 10128 |
| `packages/smt` | 11 | 20 | 362 |
| `packages/translate` | 43 | 251 | 3804 |
| `packages/tsir` | 5 | 43 | 2169 |
| `tests` | 46 | 91 | 1458 |
| `features` | 5 | 7 | 53 |
| **Total** | 166, with 4411 tests | 720 | 19501 |

"Then" is a run of the whole suite on `87316129`: 4408 passed, and the 3 known `evaluate-decision.differential` failures. That run prints no count per package. "Now" is the sentinel's green run on `6fcffe236`, the newest green one when this was written, without the 7 test files that the `ci` profile leaves out.

| `pnpm check` | Wall time | Load |
|---|---|---|
| before, T-M0-21's review on 2026-09-29 | 276 s | 105 falling to 40 |
| now, the sentinel on `a637a502f`, 2026-12-25, `TSL_CHECK_PROFILE=ci` | 39 min 31 s, of which vitest 29 min | about 45 to 80 |

The two runs are not the same work: the suite has more than four times as many tests, and the check has gained steps. The run on `a637a502f` passed with one load flake, `tests/heavy-queue.test.ts`, which then passed alone.
