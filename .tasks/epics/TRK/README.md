# TRK — Tracking and programme closure

**Goal.** Fold the `.tasks` root into `scripts/check-plan.mjs` and `pnpm check`: one loader, one dependency graph across both roots, one CCR counter, and two rendered trackers. Order the `.plan` phase exits after the epics that bring the code into line with their ADRs. Close the programme with a re-run of the architecture review, and a code-level proof that every finding is closed.

**Decisions:** D-01 (federation, rules V1–V10, the tracker sections, phase-exit edges, epic and programme exits); D-10 §2/§10 (append-only paths); D-11 (regenerated artifacts); D-12 (H-13 resolved, rejected; T-TRK-01 no longer writes a gate row). T-TRK-03 also cites D-11 (it keeps the digest gate in `verify.test.ts`).

## Findings

| Finding | Summary | Task |
|---|---|---|
| T1 | `.tasks` is validated outside `pnpm check`: `.plan` agents cannot see `.tasks` claims, and cross-root edges are illegal | T-TRK-01 |
| T2 | `.plan` phase exits would accept ADR-EL-012/014/015 while the code violates them | T-TRK-01 |
| T3 | `pnpm check` cannot run to the end: 3 known environment failures abort it before check-steps 49–82 | T-TRK-02 |
| T4 | `pnpm check` is slow (vitest serial, duplicated gates, fixed waits) and has no load cap or temp cleanup | T-TRK-02 (infrastructure: parallel vitest, pooled steps, load cap, temp cleanup), T-TRK-03 (test-side: duplicate corpus gate, fixed oracle waits, sequential kill-timeouts) |
| T5 | Full `pnpm check` is flaky: `specs.test.ts` writes scratch files inside the tree that `front-hygiene.test.ts` walks | T-TRK-04 |
| T6 | `main` red: `tests/check-translate-imports.test.ts` (T-OUT-02) spawns a process but is missing from `SPAWNING_TESTS` (rule (d)); two merges crossed | T-TRK-05 |
| T7 | The `gherkin` vitest project keeps the 5000 ms default timeout; `features/idempotent_payment.steps.test.ts` (and `ts_lean_extract`) time out under load in full `pnpm check` runs and pass alone | T-TRK-06 |
| T8 | A BDD step (`PaymentSteps.ts` S04/S05) rewrites `fixtures/apps/payment-service.ts` in place while `sourcemap.test.ts` reads it; T-TRK-04's purity pin does not cover `features/**` or `fixtures/` | T-TRK-07 |
| T9 | A script (`scripts/mutation-demo.mjs`) rewrites `fixtures/apps/permission-key.ts` in place, `src/cli.ts check` leaves an `el-check-XXXX` scratch dir in the repo root per run, and T-TRK-07's purity tripwire has three accepted survivors and does not walk `scripts/**` | T-TRK-08 |
| T10 | The whole-demo poller (`scripts/check-mutation-demo-copy.mjs`) is hand-run only, and the committed `.reports/pilot/mutation-demo.json` lacks `fixtureSha256` until the generator is re-run | T-TRK-09 |
| T11 | `.tasks/tracker.mjs` shim kept by T-TRK-01 and cited by 127 files | T-TRK-10 |
| T12 | Check-step 10 never passes `--check-trackers`, so a stale tracker on `main` fails no gate | T-TRK-11 |
| T13 | PROTOCOL §9 / §6.5 and the `.tasks` README merge steps do not name the federated tracker command; every plan commit on `main` must run `--write`; a detached-worktree check of `main` needs `TSL_CHECK_TRACKERS=1` | T-TRK-12 |
| T14 | The step-10 tracker guard is pinned only by source text (the step imports the child-process API), so a second unflagged call or an emptied flag list survives | T-TRK-13 |
| T15 | The real spawn adapter and step wrapper of check-step 10 are untested: dropped `cwd`, an ignored exit status, dropped stderr, a wrong root and a wrapper that no longer calls `runPlanLint` all survive | T-TRK-14 |

T-TRK-EXIT closes no finding itself. It proves all of them closed (V5: its dependency closure contains every finding-closing task).

## Task graph

```mermaid
flowchart LR
  T01[T-TRK-01<br/>federate .tasks into check-plan]
  T01 -. adds edge .-> P2X([.plan T-P2-EXIT]) & P3X([.plan T-P3-EXIT]) & P4X([.plan T-P4-EXIT]) & PSX([.plan T-PS-EXIT]) & P53c([.plan T-P5-03c])
  B04[T-BUG-04] --> P2X
  FX[T-FLOW-EXIT] --> P3X
  VX[T-VAL-EXIT] --> P4X
  RX[T-RUN-EXIT] & CX[T-CLAIM-EXIT] & B01[T-BUG-01] & B02[T-BUG-02] --> PSX
  R01[T-RUN-01] --> P53c
  T01 --> BLT09[T-BLT-09]
  T01 --> TX[T-TRK-EXIT]
  T02[T-TRK-02<br/>runnable, parallel pnpm check] --> T03[T-TRK-03<br/>test-side waste of pnpm check]
  P06[T-PIPE-06] --> T03
  T04[T-TRK-04<br/>test-tree purity: no test writes into a walked tree]
  T05[T-TRK-05<br/>hotfix: classify check-translate-imports as spawning]
  T06[T-TRK-06<br/>gherkin project timeouts: characterize, bound, pin]
  T07[T-TRK-07<br/>BDD steps mutate a copy; purity pin covers features and fixtures]
  T08[T-TRK-08<br/>scripts mutate a copy; purity pin covers scripts; el-check scratch investigated]
  T09[T-TRK-09<br/>wire the mutation-demo poller into the gate; refresh pilot report]
  T02 --> TX
  T03 --> TX
  T04 --> TX
  T05 --> T06
  T05 --> TX
  T06 --> TX
  T07 --> T08
  T07 --> TX
  T08 --> T09
  T08 --> TX
  T09 --> TX
  T10[T-TRK-10<br/>delete the tracker.mjs shim; V11 gate]
  T11[T-TRK-11<br/>step 10 checks trackers on main]
  T12[T-TRK-12<br/>federated tracker snippets]
  T13[T-TRK-13<br/>step 10 behavioural test via a spawn adapter]
  T14[T-TRK-14<br/>spawning test of the real adapter and step]
  BLT09 --> T12
  T11 --> T12
  T11 --> T10
  T12 --> T10
  T10 --> TX
  T11 --> TX
  T12 --> TX
  T11 --> T13
  T13 --> TX
  T13 --> T14
  T14 --> TX
  BUGX2[twelve epic exits] --> T10
  BUGX[T-BUG-EXIT] & FX & REFX[T-REF-EXIT] & BLTX[T-BLT-EXIT] & VX & NX[T-NAME-EXIT] & RX & PX[T-PIPE-EXIT] & CX & CHKX[T-CHK-EXIT] & OX[T-OUT-EXIT] & SX[T-SRC-EXIT] --> TX
```

(The dotted edges show what T-TRK-01 adds. After it merges, the solid edges into the `.plan` exits are ordinary `depends_on` entries in those `.plan` task files.)

## Sequencing

- **T-TRK-01** is wave 0. It touches only plan tooling and `.plan` process files, and overlaps no other `.tasks` task except T-BLT-09, which waits for it because both edit `.plan/PROTOCOL.md` (D-10 §7).
- **Before T-TRK-01 merges,** tracking runs through `node .tasks/tracker.mjs` (outside `pnpm check`). **After it merges,** tracking is `node scripts/check-plan.mjs [--write] [--check-trackers]`, gated by check step 10.
- **T-TRK-02** (runnable, parallel `pnpm check`: vitest projects, strict known-failures ratchet, pooled steps, load cap) has **no dependency** and can be claimed now. It was split from the original single task (PROTOCOL §6.5) because the tracker's V8 rule would otherwise have ordered all of it after T-PIPE-06, at the end of the programme, although its biggest lever (vitest 952 s to about 250 s) needs none of the files other tasks own. Its touches (`vitest.config.ts`, `scripts/run-check.mjs`, `scripts/check-determinism.mjs`, the step modules 51/52, `scripts/check-steps/README.md`, new `scripts/lib` and `tests` files) overlap no other open `.tasks` task and no file of T-TRK-01 (`check-plan.mjs`, `.plan/PROTOCOL.md`, `.tasks/README.md`). Nothing but T-TRK-03 and T-TRK-EXIT waits for it.
- **T-TRK-03** (the test-side waste: `verify.test.ts`, `oracle.test.ts`, `gen-loop-examples.mjs`, `axiom-audit.test.ts`) depends on T-PIPE-06, whose closure holds every open task that touches those files (V8), and on T-TRK-02. It lands at the tail; T4 is closed when both TRK-02 and TRK-03 are done.
- **T-TRK-04** (test-tree purity, finding T5: move the `specs.test.ts` scratch files out of the walked tree and pin that no test writes into `packages/**`, `scripts/**` or `tests/**`) was filed 2026-10-04 under PROTOCOL §6.5 from the T-TRK-02 round-3 review. It has no dependency: it touches `packages/front/test/specs.test.ts` and one new `tests/` file, which no other open `.tasks` task lists.
- **T-TRK-05** (hotfix, finding T6: add `tests/check-translate-imports.test.ts` to `SPAWNING_TESTS`) was filed 2026-10-04 under PROTOCOL §6.5 because `main` was red after T-OUT-02 merged. It has no dependency and touches only `vitest.config.ts`.
- **T-TRK-06** (finding T7: the `gherkin` vitest project keeps the 5000 ms default; characterize the slow steps, bound or remove the slowness, pin every project's timeouts) was filed 2026-10-05 under PROTOCOL §6.5 from the T-BLT-13 reviewer's full-check report and T-CHK-03's handoff. It touches `vitest.config.ts` and `tests/vitest-projects.test.ts`, so it is ordered after T-TRK-05 (V8).
- **T-TRK-07** (finding T8: BDD steps mutate a copy of a repo fixture under a temp dir; extend T-TRK-04's purity pin to `features/**` and `fixtures/`) was filed 2026-10-05 under PROTOCOL §6.5 from the T-TRK-06 reviewer's reproduced cross-project race. It was not folded into T-CLAIM-02 (which does not touch `PaymentSteps.ts` and has an unrelated goal). It touches `PaymentSteps.ts`, `ExtractSteps.ts` and `tests/test-tree-purity.test.ts`, which no other open task touches, so it has no dependency.
- **T-TRK-08** (finding T9: `scripts/mutation-demo.mjs` mutates a temp copy; the purity pin covers `scripts/**` mutation demos; the `src/cli.ts check` `el-check-XXXX` scratch dir is investigated; the tripwire's three accepted survivors are hardened or recorded) was filed 2026-10-05 under PROTOCOL §6.5 from the T-TRK-07 reviewer's open items. It touches `scripts/mutation-demo.mjs`, `scripts/pilot-evidence-pack.mjs`, `tests/test-tree-purity.test.ts` and `src/cli.ts`, which no other open task touches; it depends on T-TRK-07 (`done`) for the order of `tests/test-tree-purity.test.ts`.
- **T-TRK-09** (finding T10: wire `scripts/check-mutation-demo-copy.mjs` into `pnpm check` as check-step 87 with a DoD row and a CCR, not as a spawning vitest test; regenerate the stale `.reports/pilot/mutation-demo.json`) was filed 2026-10-05 under PROTOCOL §6.5 from the T-TRK-08 handoff. It touches `scripts/check-steps/**` and `spec/process/definitions-of-done.md`, which open T-PIPE-07 and T-RUN-07 also touch, so it depends on both (V8) and on T-TRK-08.
- **T-TRK-10** (finding T11: delete the `.tasks/tracker.mjs` shim and its tests; rewrite live citations; V11 makes "no live citation" a gate with a closed exempt list for handoff logs, done tasks, reports and decisions D-01/D-10/D-11/D-12) was filed 2026-10-05 under PROTOCOL §6.5 from the T-TRK-01 review. `touches` lists only live non-task files, so V8 forces no edge from the ~100 task files; it depends on the twelve epic exits (after which no open task cites the shim) plus T-TRK-11 and T-TRK-12, and is the last task before T-TRK-EXIT.
- **T-TRK-11** (finding T12: check-step 10 passes `--check-trackers` on `main`, advisory on branches, with a `TSL_CHECK_TRACKERS=1|0` override) was filed 2026-10-05 from the same review. It touches `scripts/check-steps/10-plan-lint.mjs` and one new test, which no other open task touches, so it has no dependency.
- **T-TRK-12** (finding T13: PROTOCOL §6.5/§9 and `.tasks/README.md` snippets name the federated tracker command and both tracker files) was filed 2026-10-05 from the same review. It touches `.plan/PROTOCOL.md` and `.tasks/README.md`, so it depends on T-BLT-09 (PROTOCOL, V8) and T-TRK-11 (gate wording).
- **T-TRK-13** (finding T14: move the child-process import out of `scripts/check-steps/10-plan-lint.mjs` into a thin spawn adapter, so a behavioural test drives a process-free `runPlanLint` with injected git and runNode and kills the survivors P1 and P2 of the T-TRK-11 source-text pin) was filed 2026-10-05 under PROTOCOL §6.5 from the T-TRK-11 review (`[claude-filer15]`). It touches only step 10, two `scripts/lib/` files and its test, which no other open task touches, so it needs no V8 edge beyond T-TRK-11 (done). The same review's gaps G1 and G2 (detached-worktree check needs `TSL_CHECK_TRACKERS=1`; every plan commit on `main` runs `--write`) and the acceptance-wording note were folded into T-TRK-12, which owns the PROTOCOL snippets.
- **T-TRK-14** (finding T15: a `SPAWNING_TESTS` test `tests/check-step-10-spawn.test.ts` that runs the real spawn adapter and the real step wrapper against a scratch repo under `os.tmpdir()`: exit-status propagation, cwd, stderr, wrong root) was filed 2026-10-05 under PROTOCOL §6.5 from the T-TRK-13 review (`[claude-filer17]`). It edits `vitest.config.ts`, so it depends on the other open tasks that list that file (T-FLOW-05, T-PIPE-07); the `.plan` task T-P7-03 lists it too but is `todo`, so the tracker requires no edge (as for T-TRK-02). A test was preferred to a negative end-to-end check step, which would need a DoD row and a CCR and a permanent step in every `pnpm check`.
- **T-TRK-17** (finding T18: check-plan's CCR high-water ordering rule forces a merge order across independent tasks; reservations must be unique but need not be above the register high-water) was filed 2026-10-05 as an urgent hotfix under PROTOCOL §6.5 (`[impl-T-TRK-17]`) and claimed in the same commit. It edits `scripts/check-plan.mjs`, `tests/check-plan.test.ts` and `.plan/PROTOCOL.md` only; T-TRK-10, T-TRK-12 and T-BLT-09 (which list the same files) gained a `depends_on` edge on it (V8).
- **T-TRK-19 and T-TRK-20** (findings T19, T20; filed 2026-10-05 under PROTOCOL §6.5 from the T-BLT-06 handoff and review). T-TRK-19 makes the corpus report cite a fixture-deviation row by module id instead of its README line (after T-BLT-19, which also edits spec 013); T-TRK-20 lists every `scripts/gen-*.mjs --check` in the PROTOCOL §7 cheap gate.
- **T-TRK-27** (finding T27: PROTOCOL §11 rule 9 allows the §5 plan commits, the §9 merge snippet guards a failed `--ff-only`, and a branch-side tracker edit is a reviewer bounce) was filed 2026-10-07 under PROTOCOL §6.5/§10 from the T-TRK-12 reviewer handoff (`[claude-gapfiller]`). It edits `.plan/PROTOCOL.md` only; T-TRK-10 and T-TRK-20 edit it too, so T-TRK-10 gained a `depends_on` edge on it (V8; T-TRK-20 depends on T-TRK-10) and this task lands first. No mechanical gate was added: a reviewer command is the lightest correct catch.
- **T-TRK-28** (finding T28: the PROTOCOL and `.tasks/README.md` claim, filing and merge snippets guard `git switch main`, carry no trailing or backticked comments, and are stated to be run as a script, never pasted; the README merge block gains the T-TRK-27 `--ff-only` guard) was filed 2026-10-07 under PROTOCOL §6 step 5 from the T-TRK-27 reviewer handoff (`[claude-gapfiller]`). It edits `.plan/PROTOCOL.md` and `.tasks/README.md` only; T-TRK-10 and T-TRK-20 edit them too, so T-TRK-10 gained a `depends_on` edge on it (V8; T-TRK-20 depends on T-TRK-10) and this task lands first. No mechanical gate was added: the acceptance is a scratch-repo test of each failure path in bash and zsh.
- **T-TRK-29** (finding T29: every census run reads a pinned qadi commit exported with `git -C ../qadi archive` into a scratch directory under `.tmp/`, recorded in `scripts/qadi-pin.json` with its tree hash, so check-step 14-determinism and every `census cmp` acceptance line stop depending on the live, dirty `../qadi` working tree; a moved or dirty `../qadi` is a note and an absent pinned commit is a skip with exit 0, never a failure; the rule for refreshing `qadi.json` is written down) was filed 2026-10-07 under PROTOCOL §6 step 5 from the T-BLT-09 and T-SRC-04 reviewer reports (`[claude-gapfiller]`). T-TRK-16 (census does not write inside `../qadi`) was considered first and kept as filed: its scope is the cache location, and its added staleness bullet (a warning on a `HEAD` mismatch) is amended to defer here. It edits `scripts/tsl-census.mjs`, `scripts/check-determinism.mjs` and `vitest.config.ts`, so it depends on T-TRK-16, T-PIPE-07 and T-TRK-14 (V8); T-TRK-EXIT depends on it. Nothing under `../qadi` is ever modified.
- **T-TRK-30** (finding T30: check-plan lints every `sh` fence of `.plan/PROTOCOL.md` and `.tasks/README.md`, failing on a backtick, apostrophe, double quote, `$(`, `;`, `&`, `|`, `<` or `>` in a comment line, on a trailing comment, and on a `git switch main` without a guard that exits; the README claim's `status: todo` guard prints a message; four comment lines that would trip the lint are reworded first) was filed 2026-10-07 under PROTOCOL §6 step 5 from the T-TRK-28 reviewer handoff, gap G5 (`[claude-gapfiller]`). It adds `scripts/lib/plan-lint-snippets.mjs` and edits `scripts/check-plan.mjs`, `tests/check-plan.test.ts`, `.tasks/README.md` and `.plan/PROTOCOL.md`; T-TRK-10 gained a `depends_on` edge on it (V8; T-TRK-20 and T-TRK-21 depend on T-TRK-10) and this task lands first.
- **T-TRK-31** (finding T31: `spec/scripts/check-dod-table.mjs` direction A counts what a check step really reaches, not what its comments say: comments are dropped from the executed surface and the transitive relative-import closure of each step is added (text and resolved path), so a comment-only citation fails; the compensating comment of `scripts/check-steps/83-builtin-ids.mjs` is removed) was filed 2026-10-07 under PROTOCOL §6 step 5 from the T-BLT-27 reviewer handoff, gap G3 (`[claude-gapfiller]`). It edits `spec/scripts/check-dod-table.mjs`, the step 83 module, a new `tests/check-dod-table.test.ts` and the `spec/README.md` Change History (CCR reserved at claim); no open task edits those files, so it has `depends_on: [T-BLT-27]` only (done) and no V8 edge. T-PIPE-07, T-RUN-07 and T-TRK-09 add check steps judged by the stricter rule; the task file states the interaction. T-TRK-EXIT depends on it. A companion gap (the token rule passes a row on any one command token) is recorded in its Out of scope, not filed.
- **T-TRK-32** (finding T32: `scripts/lib/plan-lint-snippets.mjs` parses shell quoting and heredocs so `echo "a # b"` and a heredoc body are not trailing comments (and the message says so when it flags a line holding a quote), matches `git  switch  main` and `git -C x switch main` but not a comment or an echo string, lints `~~~`, `sh title=x`, uppercase `SH` and four-backtick fences, returns an error for `lintSnippets(null)` instead of throwing, and is linear on a long repeated `git switch main || {` line) was filed 2026-10-07 under PROTOCOL §6 step 5 from the T-TRK-30 reviewer handoff, 'Known limits' (`[claude-gapfiller]`). It edits `scripts/lib/plan-lint-snippets.mjs`, `tests/check-plan.test.ts` and, only if a real snippet trips a new rule, `.plan/PROTOCOL.md` and `.tasks/README.md`; T-TRK-10 gained a `depends_on` edge on it (V8; T-TRK-20 and T-TRK-21 depend on T-TRK-10) and this task lands first, exactly as T-TRK-30 did. T-TRK-EXIT depends on it.
- **T-TRK-33** (finding T33: the tsrunner test fixtures take a scale factor or wait for events, `tsrunner.test.ts` 'a rejection that fires while the NEXT call is running' is event-ordered in both isolations, and the negative-proof sleeps of 700, 50 and 100 ms become event or ratio proofs with a positive control, so no negative test can pass vacuously under load) was filed 2026-10-07 under PROTOCOL §6 step 5 from the T-TRK-24 reviewer handoff, 'Open' (a) to (c) (`[claude-gapfiller]`). It edits `packages/drt/test/tsrunner.fixtures.ts`, `tsrunner.test.ts` and `tsrunner.property.test.ts` only (no `packages/drt/src`); acceptance includes the 25 mutations of the T-TRK-24 review and runs under 70 niced loaders started and killed by pid. `depends_on: [T-TRK-24]` (done); T-TRK-EXIT depends on it.
- **T-TRK-34** (finding T34: the 18 default-stack child cases of `packages/cli/test/report.test.ts` F6 carry a hang detector, `spawnSync` `timeout` plus the existing `HANG_MS` per-test timeout in place of `120_000`, and assert the child was not killed, so no case fails on elapsed time; the 300,000-element workload and every functional assertion stay, and the acceptance mutates the code with a call spread or recursion so each case must still fail on a stack overflow) was filed 2026-10-07 under PROTOCOL §6 step 5 from the T-TRK-25 handoff ('Open' 2) and the load-flake reports of the T-TRK-31, T-SRC-05, T-BLT-09 and T-SRC-04 runs (`[claude-gapfiller]`). It edits `packages/cli/test/report.test.ts` only; T-CLAIM-09 and T-CLAIM-10 gained a `depends_on` edge on it (V8 wants a direct edge on each) and this task lands first, exactly as T-TRK-25 did. T-TRK-EXIT depends on it. The companion request, a defect in the wording "spec/README.md is the only spec file written", was searched for and is only in the merged T-TRK-31 task file (not in a template, `.tasks/README.md` or PROTOCOL, whose §8 already requires the citation outside the register), so no second task was filed; it is recorded in the filing note of T-TRK-34 and in its `relates` (T-TRK-31).
- **T-TRK-35** (finding T35: the default-stack child programs of `packages/cli/test/support/wide-child.ts` fail on a `CLAIMS_INTERNAL` violation, the swallowed `RangeError` of `claimInvariants`, and pin their expected violations, so the reviewer mutants M09, M13 and M14 of T-TRK-34 die; `killSignal` joins the `spawnSync` options of `packages/cli/src/node-cli.d.ts` and the `KILL_ON_HANG` spread goes; `SPAWN_HANG_MS` rises to 900 s with the per-test timeouts derived from it) was filed 2026-10-08 under PROTOCOL §6 step 5 from the T-TRK-34 reviewer report ('Open' 1 to 3) (`[claude-gapfiller]`). It depends on T-TRK-34, T-CLAIM-09 and T-CLAIM-10, which edit `report.test.ts` and `claims.ts` first (V8; the edge runs from this task, since T-CLAIM-09 and T-CLAIM-10 already depend on T-TRK-34 and the guard is written against the final `claimsViolations`); no open task touches `wide-child.ts` or `node-cli.d.ts`. T-TRK-EXIT depends on it.
- **T-TRK-36** (finding T36: the T-TRK-03 late-answer verdict of `packages/translate/test/oracle.test.ts` does not race the 20 s wall clock; `sumUpTo(+Inf)` answers a classified model failure after about 16 s of CPU, so the test failed on an idle machine and passed only under load). T-TRK-EXIT depends on it.
- **T-TRK-37** (finding T37: the async lake adapter `runAsync` of `packages/cli/src/lean/toolchain.ts` returns all of lake's output, settling after the pipes close and not on `exit`, so `oracle-build.test.ts` "processProgramOracleAsync (SIGTERM ignored ...)" and `drt.test.ts` "the right version but `lake build tsl-oracle` fails" stop seeing an empty fake-lake output under load; goal: 200 solo runs of each file and 3 full checks green under load) was filed 2026-11-30 under PROTOCOL §6 step 5 from this session's full-check reports (`[wf8-hygiene]`). The diagnosis is a hypothesis the implementer confirms first. It edits `packages/cli/src/lean/toolchain.ts`, `packages/cli/test/oracle-build.test.ts` and `packages/cli/test/drt.test.ts`, which no open `.tasks` task and no in-flight `.plan` task lists, so it has no `depends_on` (V8/V10). T-TRK-EXIT depends on it.
- **T-TRK-38** (finding T38: `linearIn` of `packages/translate/test/scale-translate.test.ts` gives the same verdict under load; its n / (n/2) wall-clock ratio of two minima crossed `MAX_RATIO = 3` on loaded full checks, 3.41 and 3.27, while passing alone; goal: a quadratic module-names or locals path is still caught, 200 solo runs green, 3 full checks green under load with load average recorded) was filed 2026-11-30 under PROTOCOL §6 step 5 from this session's full-check reports (`[main-hygiene-scale]`). It edits `packages/translate/test/scale-translate.test.ts` only, which no open `.tasks` task and no in-flight `.plan` task lists, so it has no `depends_on` (V8/V10). T-TRK-EXIT depends on it.
- **T-TRK-39** (finding T39: `node scripts/run-check.mjs --step <name>...` runs only the named check-step modules through `runCheckStep`, as a PARTIAL run like `--vitest-only` (exit 3 unless `TSL_PARTIAL_OK=1`; an unknown or ambiguous name, such as the shared number 71, exits 2), and PROTOCOL §7's pre-review gate names it instead of the one-line import workaround) was filed 2026-12-01 under PROTOCOL §6 step 5 from the §7 amendment of 7f022380 (`[wf17-hygiene]`). It edits `scripts/run-check.mjs`, `tests/run-check-known-failures.test.ts`, `scripts/check-steps/README.md` and `.plan/PROTOCOL.md`; T-TRK-10 gained a `depends_on` edge on it (V8 on PROTOCOL; T-TRK-20 depends on T-TRK-10) and this task lands first. T-TRK-EXIT depends on it.
- **T-TRK-40** (finding T40: the generality census gets a `pnpm check` staleness gate, check-step `88-census-generality-fresh` running `node scripts/tsl-census.mjs --corpus generality --check`, is refreshed, and `.reports/tsl/census/generality/**` joins the D-11 regenerated class in `REGENERATED` and PROTOCOL §8 under D-14, so the 23 P6 tasks listing it stop serialising on it; `.reports/tsl/drt/pr.json` and the qadi census stay exclusive, D-14 §2) was filed 2026-12-01 under PROTOCOL §6 step 5 (`[wf-plan-touches]`), priority critical-path. It edits `scripts/check-plan.mjs`, `tests/check-plan.test.ts` and `.plan/PROTOCOL.md`, so T-TRK-10 gained a `depends_on` edge on it (V8; T-TRK-20 and T-TRK-21 depend on T-TRK-10), and it depends on T-TRK-39 (claimed, PROTOCOL) and T-P6-01b (claimed, the census's input). It reserves a CCR at claim for its DoD row. T-TRK-EXIT depends on it.
- **T-TRK-41** (finding T41: `.reports/tsl/census/qadi-e2e.json` is regenerated by `tsl-census.mjs --translate` at the qadi pin `a3ac039a`, from qadi `dd4d2479`; e2e 31/564 → 51/991 measured at the pin) was filed 2026-12-01 under PROTOCOL §6 step 5 by the T-TRK-29 implementer (`[wf30-impl-T-TRK-29]`), whose Instructions 8 keep a count change out of its own diff. It touches only that file, which no open task lists; it depends on T-TRK-29 (the pin). T-TRK-EXIT depends on it.
- **T-TRK-EXIT is the last task of the programme.** It depends on T-TRK-01 to T-TRK-17 and on all twelve epic exits.

## Expected CCRs

None: T-TRK-01 edits plan tooling and `.plan` process documents, not normative spec text. T-TRK-EXIT writes a report. T-TRK-40 adds a check-step and its DoD merge-gate row, so it reserves one CCR at claim (PROTOCOL §8).

## Exit gate (T-TRK-EXIT)

- `node scripts/check-plan.mjs --check-trackers` → exit 0, with every `.tasks` task `done` or justified `dropped`.
- Every finding row in `.tasks/reports/FINAL.md` carries a code-level proof: an `rg` command or a pinning test.
- All eight `fulfils` targets are `done`: T-P4-12, T-P3-12, T-P2-34, T-P2-57, T-P2-59, T-P2-58, T-P0-67, T-PS-07.
- D-10's invariants hold: one TSIR bump, one alias resolver, one `ALLOWED_AXIOMS`, one `smt-analyze` bump.
- The architecture-review walk is re-run over the touched areas. There are no residuals of type (a), incomplete closures. New candidates (b) are listed for the next review.

## Risks

| Risk | Mitigation |
|---|---|
| Treating a stale tracker as an error would break every task branch (PROTOCOL §6.2 sets `in-progress` on the branch, and §5 regenerates the tracker only on `main`) | T-TRK-01 makes staleness a warning by default and an error only under `--check-trackers` (see its Pitfalls). PROTOCOL wins over D-01 on this point. |
| The rules drift between the stand-alone tracker and the federated one | T-TRK-01 proves the move with a round-trip test, then deletes `.tasks/tracker.mjs` and the test in the same change. |
| The new cross-root edges create a cycle | Checked at planning time: no `.tasks` task reaches a `.plan` phase exit. V3 reports any future cycle, and a cycle is resolved by removing the edge with a PROTOCOL §10 finding, never by weakening V3. |
| The re-walk finds new friction forever | T-TRK-EXIT separates incomplete closures (these block it) from genuinely new candidates (listed for the next review, outside this register). |
