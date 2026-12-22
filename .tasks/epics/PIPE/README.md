# PIPE — CLI pipeline and Lean toolchain seam

**Goal.** Every CLI command runs one pipeline, in which type-valid extraction is the only extraction. The Lean toolchain sits behind one seam, `LeanToolchain`, with three parts:

- a process adapter;
- a recorded adapter whose recordings a `pnpm check` step re-derives from the real toolchain;
- the audit and introspection operations on top, which return data instead of console text.

The toolchain module lives at `packages/cli/src/lean/` for good. Human gate **H-13** (a seventh package, `@ts-lean/lean`) was **resolved on 2026-10-01: rejected** ([D-12](../../decisions/D-12-h13-lean-toolchain-placement.md)). The module is a dependency-free leaf with one door (`index.ts`). Every Lean consumer (cli, tests of any package, scripts) goes through it, and check step 82 enforces D-12's rules L1–L5.

**Decisions:** [D-07](../../decisions/D-07-cli-pipeline-and-toolchain.md) (Option A's interfaces, at location A′), as reconciled by [D-10](../../decisions/D-10-reconciliation-and-task-graph.md) and settled by [D-12](../../decisions/D-12-h13-lean-toolchain-placement.md) (H-13 rejected: no package; leaf rules L1–L5):
- §4: the fallback location, which D-12 makes permanent (it supersedes §4's "if H-13 is rejected" fallback, `scripts/lib/resolve-lake.mjs`);
- §8: file orders, the single `ALLOWED_AXIOMS`, PIPE-04 after OUT-02;
- §12: id map. D-07's PIPE-01 became T-BUG-02; D-07's PIPE-02 became T-PIPE-01 plus T-PIPE-06 (after D-12: converging the remaining consumers, not a package move); D-07's PIPE-03…06 became T-PIPE-02…05.

## Findings

| Finding | Summary | Closed by |
|---|---|---|
| C07.1 | Pipeline steps are wired per command; nothing stops a command skipping type-valid extraction (B2) | T-PIPE-04 (B2 itself: T-BUG-02) |
| C07.2 | 24 hard-coded `~/.elan/bin/lake` spellings (+2 `lean`); no toolchain seam; verify testable only by spawning lake | T-PIPE-01 (discovery, port, seam gate L1–L4), T-PIPE-03 (recorded adapter), T-PIPE-05 (L5), T-PIPE-06 (the other packages' test helpers, empty exemptions) |
| C07.3 | `verify` spawns `check-lean-axioms.mjs` and regex-parses its stdout | T-PIPE-02 |
| C07.4 | The lakefile is parsed in three places | T-PIPE-02 |
| C07.5 | Corpus conventions are restated per command | T-PIPE-04 |
| C07.6 | `verifyCorpus` and `verifyProject` duplicate the step bodies and the refusal mapping | T-PIPE-04 |
| C07.7 | `corpusFunctions` lives in a CLI command, and drt's tests import it | T-PIPE-05 |
| C07.8 | A reused `verify --project` workspace keeps a stale `lake-manifest.json` (T-P2-58) | T-PIPE-04 (`fulfils: [T-P2-58]`) |
| C07.10 | The Lean toolchain version is never checked against `lean-toolchain` | T-PIPE-01 |
| C07.11 | Scripts and package tests outside the front still call the untyped `extractProgram`, and no gate stops a new caller | T-PIPE-07 |
| C07.12 | `relativeTo` and the second corpus build's failures are unpinned by any test (T-PIPE-04 mutation survivors) | T-PIPE-08 |
| C07.13 | T-PIPE-05's drt command exit code, profile arithmetic and seam rule (c) have surviving mutations; two stale comments | T-PIPE-09 |
| C07.14 | The TSIR golden layout (`goldenFileName`) and reader are duplicated between `cli/src/corpus.ts` and the translate tests | T-PIPE-10 |
| C07.15 | Nine scripts and check steps still spawn the resolved `lake` binary themselves; seam rule L1 cannot see them | T-PIPE-11 |
| C07.16 | Three more scripts run the resolved `lake` binary, and four L1 scans of step 82 cover `packages/` only | T-PIPE-12 |
| C08.2 | `ALLOWED_AXIOMS` is re-declared in `verify.ts` | T-PIPE-02 moves the one list into the toolchain module; T-CLAIM-02 deletes `verify.ts`'s use |

C07.16 was filed on 2026-12-22 (PROTOCOL §6.5) from the T-PIPE-EXIT implementer. C07.15 was filed on 2026-10-10 (PROTOCOL §6.5) from the T-PIPE-06 implementer. C07.13 and C07.14 were filed on 2026-10-05 (PROTOCOL §6.5) from the T-PIPE-05 reviewer's gaps (merged b8f19e7f). C07.9 (the tsconfig-root regex) is closed by T-BUG-02. C07.11 and C07.12 were filed on 2026-10-04 (PROTOCOL §6.5) from the T-PIPE-04 reviewer's residuals R1 and R2.

## Task graph

```mermaid
flowchart TD
  P407[".plan T-P4-07"] --> PIPE01["T-PIPE-01<br/>toolchain module, discovery, port, version check, seam gate 82"]
  PIPE01 --> PIPE02["T-PIPE-02<br/>audit, introspect and lakefile as data; check-lean-axioms is a shell"]
  PIPE02 --> PIPE03["T-PIPE-03<br/>recorded scenarios + gate 81"]
  PIPE02 --> CLAIM01["T-CLAIM-01"]
  PIPE02 --> NAME01["T-NAME-01"]
  PIPE01 --> VAL04["T-VAL-04"]
  PIPE03 --> PIPE04["T-PIPE-04<br/>one verify pipeline; fulfils T-P2-58"]
  OUT02["T-OUT-02"] --> PIPE04
  VAL04 --> PIPE04
  P255[".plan T-P2-55"] --> PIPE04
  PIPE04 --> PIPE05["T-PIPE-05<br/>DRT through the pipeline"]
  PIPE04 --> CLAIM02["T-CLAIM-02"]
  PIPE04 --> RUN02["T-RUN-02"]
  PIPE05 --> RUN03["T-RUN-03"]
  PIPE05 --> RUN04["T-RUN-04"]
  PIPE05 --> CLAIM04["T-CLAIM-04"]
  CLAIM05["T-CLAIM-05"] --> PIPE06
  OUT03["T-OUT-03"] --> PIPE06
  CHK07["T-CHK-07"] --> PIPE06
  FLOW07["T-FLOW-07"] --> PIPE06
  RUN04 --> PIPE06["T-PIPE-06<br/>converge Lean consumers (L1–L5)"]
  PIPE06 --> EXIT["T-PIPE-EXIT"]
  PIPE04 --> PIPE07["T-PIPE-07<br/>untyped extractProgram callers + gate 85"]
  PIPE06 --> PIPE07
  TRK03[".tasks T-TRK-03"] --> PIPE07
  OUT05[".tasks T-OUT-05"] --> PIPE07
  PIPE04 --> PIPE08["T-PIPE-08<br/>pin verify.ts mutation survivors"]
  PIPE05 --> PIPE09["T-PIPE-09<br/>harden drt command and seam tests"]
  PIPE09 --> PIPE06
  PIPE05 --> PIPE10["T-PIPE-10<br/>fs-free golden reader in tsir"]
  PIPE10 --> EXIT
  PIPE06 --> PIPE11["T-PIPE-11<br/>scripts through the port"]
  PIPE11 --> PIPE12["T-PIPE-12<br/>last three scripts; L1 scans cover scripts"]
  PIPE12 --> EXIT
  PIPE09 --> EXIT
  PIPE07 --> EXIT
  PIPE08 --> EXIT
  PIPE05 --> EXIT
  RUN01["T-RUN-01"] --> PIPE05
  RUN05["T-RUN-05"] --> PIPE06
  P407 --> PIPE06
```

## Sequencing

The order for each shared file is fixed by D-10 §8, and the tracker enforces it (V8):

| File | Order |
|---|---|
| `cli/src/commands/verify.ts` | PIPE-01 → PIPE-02 → NAME-01 → OUT-02 → PIPE-04 → CLAIM-02 |
| `cli/src/commands/analyze.ts` | BUG-02 → BUG-03 → VAL-02 → VAL-04 → PIPE-04 → RUN-02 → RUN-03 → RUN-04 → CLAIM-03 → RUN-05 |
| `drt/test/run.test.ts` | … → RUN-01 → PIPE-05 (edge added by the planner) |
| `scripts/drt-mutation.mjs` | T-P4-07 (.plan) → PIPE-01 (converted to the module there) |
| `cli/src/commands/drt.ts` | PIPE-01 → VAL-04 → OUT-02 → PIPE-04 → PIPE-05 → CLAIM-04 |
| `cli/test/drt-gate.test.ts` | PIPE-05 → RUN-03 → CLAIM-04 → RUN-06 (T-PIPE-05 moved the proxy and real-oracle DRT tests here; RUN-03 and RUN-06 list it since 2026-10-05) |
| `scripts/check-lean-seam.mjs` | PIPE-01 → PIPE-05 → PIPE-09 → PIPE-06 |
| `cli/src/corpus.ts` | T-P2-55 → NAME-01 → OUT-01 → OUT-02 → PIPE-04 |
| `cli/src/lean/**` | PIPE-01 → PIPE-02 → PIPE-03 → PIPE-04 → PIPE-06 (`index.ts` only) |
| spec 013 | PIPE-01 → PIPE-02 → CLAIM-02 → CLAIM-05 |

- **T-PIPE-07 and T-PIPE-08** (filed 2026-10-04 under PROTOCOL §6.5 from the T-PIPE-04 reviewer's residuals R1 and R2). T-PIPE-07 touches the translate tests, `packages/front/src/extract.ts` and the generator scripts, so it follows T-PIPE-06 and T-TRK-03 (`oracle.test.ts`, `gen-loop-examples.mjs`) and T-OUT-05 (`front/src/extract.ts`); it adds check step 85 and reaches the translate tests only through the front's door (rule (c), D-12 L4/L5). T-PIPE-08 adds tests to `pipeline.test.ts` only and can run as soon as T-PIPE-04 is done.

- **T-PIPE-09 and T-PIPE-10** (filed 2026-10-05 under PROTOCOL §6.5 from the T-PIPE-05 reviewer). T-PIPE-09 hardens the tests of `drt.ts`, `drt-corpus.ts` and seam rule (c) and refreshes two stale comments; it edits `check-lean-seam.mjs` at most to delete one dead branch, so T-PIPE-06 (which empties `EXEMPT_UNTIL`) follows it. T-PIPE-10 moves the golden layout and an fs-free decoder into `@ts-lean/tsir`, replacing `translate/test/support/goldens.ts`; neither depends on a later epic and both can run as soon as T-PIPE-05 is done.

Rules every PIPE task keeps:
- **The corpus report is byte-identical.** `packages/cli/test/golden/corpus.report.digest.json` stays byte-identical through PIPE-01…05, so no PIPE task lists it. It is a regenerated artifact (D-11): the tasks that change the corpus or the report format (CLAIM-02, VAL-05, and the FLOW/BLT/BUG/CHK/SRC tasks that change goldens or the Lean corpus) list it and regenerate it.
- **Default runs are unchanged.** `resolveLake` falls back to `$HOME/.elan/bin/lake` when neither `TSL_LAKE` nor `ELAN_HOME` is set, so behaviour on existing machines and CI is unchanged.
- **Soundness tests stay real.** The audit's red gates (skipKernelTC, `run_cmd` injection, re-declared toolchain constants and the rest) always run against the real kernel. Recordings replace only the orchestration tests.

## Expected spec, doc and CCR changes

| Task | Change | CCR |
|---|---|---|
| T-PIPE-01 | EL-COMP-013 §1.2 exit-code table: code 2 also means "the Lean toolchain is missing or is not the pinned version"; §1.2 names `TSL_LAKE`. DoD merge-gate row for check step 82. `docs/cli.md` gets a `ts-lean` section on toolchain discovery (not normative). | 1 |
| T-PIPE-02 | EL-COMP-013 §1.2 step 4 and §1.3 step 4 name the Lean audit (`auditLibrary`, run by `scripts/check-lean-axioms.mjs`) | 1 |
| T-PIPE-03 | DoD merge-gate row for check step 81 | 1 |
| T-PIPE-04 | none normative. EL-COMP-013 §1.3 already says the workspace is regenerated; the manifest rule is an implementation fix of T-P2-58. | — |
| T-PIPE-06 | none normative. The `.plan/ARCHITECTURE.md` §3 row (the Lean module rule and D-12's revisit trigger) is a planning document. No ADR changes (H-13 rejected, D-12). | — |

## Human gate H-13: resolved 2026-10-01, rejected (D-12)

- **Where it is recorded.** `.plan/DECISIONS-NEEDED.md`: the H-13 row and its resolution-log entry (the owner delegated the decision). The full investigation and evidence are in [D-12](../../decisions/D-12-h13-lean-toolchain-placement.md).
- **What it means for PIPE.** No task waits on a human. `packages/cli/src/lean/` is permanent. T-PIPE-01 makes it a leaf with one door (L2–L4), T-PIPE-05 adds the single test-import exemption (L5), and T-PIPE-06 converges the last private adapters and empties the exemption list (L1).
- **Revisit trigger (D-12).** Promote the module to a package only if a second package needs Lean in shipped code, or `@ts-lean/*` is published. L2 makes that a mechanical move.

## Exit gate (T-PIPE-EXIT)

These are D-07 §Verification, as re-homed by D-10:
- **Seam check.** Step 82 is green, with:
  - no `.elan/bin` in any tracked code file outside the toolchain module (legacy `src/` exempt until P7);
  - no process spawned under the literal name `lake` or `lean` outside it;
  - no `packages/*/test` file importing `packages/cli/src`.
- **Single extraction.** `extractProgram` is imported under `packages/cli/src` only by `pipeline/extract.ts`, enforced by a structural test. Outside the front, every caller extracts type-valid or is in the allowlist of `scripts/check-extract-callers.mjs` (check step 85, T-PIPE-07).
- **Probes:**
  - `TSL_LAKE=/nonexistent ts-lean verify` exits 2 and names the path;
  - a `lake` whose `lean --version` differs from `lean-toolchain` makes `verify` exit 2 with a mismatch message;
  - `analyze` on the ill-typed project exits 2;
  - T-P2-58's reproduction builds against this checkout.
- **Metrics:**
  - toolchain path spellings outside the module: 22 → 0;
  - lakefile readers: 3 → 1;
  - `verify.ts` length: 1231 lines → about 450 plus the report code;
  - `pipeline.test.ts` passes with no Lean installed.
- **Gates.** Step 81 (`lean-scenarios --check`) is green on `main`, and every recording is reproduced by the real toolchain.
- **Deletion check.** `rg` finds none of these: `const LAKE`, `lakePath`, `runTool(`, `lakeSrcDir`, `repositoryPackage`, `verifyCorpus`, `verifyProject`, `checkLean(`, `libraryConfig`, `check-lean-axioms: (\S+\.lean)` regex parsing in `packages/`.
