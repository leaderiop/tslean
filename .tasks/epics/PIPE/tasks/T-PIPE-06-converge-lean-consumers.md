---
id: T-PIPE-06
title: "Every Lean consumer goes through the `cli/src/lean` leaf module; check step 82 enforces L1–L5"
phase: PIPE
lane: evidence
status: done
owner: impl-PIPE-06
claimed_at: 2026-10-10T18:39Z
size: S
priority: normal
depends_on: [T-CLAIM-05, T-OUT-03, T-CHK-07, T-FLOW-07, T-RUN-04, T-P4-07, T-RUN-05, T-PIPE-09, T-CHK-13, T-VAL-06]
human_gate: null
touches:
  - "packages/cli/src/lean/index.ts"
  - "packages/translate/test/support/lean-probe.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/permission-provenance.test.ts"
  - "packages/translate/test/recursive.test.ts"
  - "packages/translate/test/shapes.test.ts"
  - "packages/translate/test/spread-merge.test.ts"
  - "packages/front/test/adapter-effect.test.ts"
  - "scripts/check-lean-seam.mjs"
  - "packages/translate/test/oracle-post-state.test.ts"
  - "packages/cli/test/cross-module-ref.test.ts"
  - "packages/cli/test/axiom-audit.test.ts"
  - "packages/cli/test/lean-toolchain.test.ts"
  - ".plan/ARCHITECTURE.md"
kpis: []
adrs: [ADR-EL-002, ADR-EL-003]
evidence: []
ccr: null
decision: [D-07, D-10, D-12]
findings: [C07.2]
fulfils: []
relates: []
---

# T-PIPE-06 — Every Lean consumer goes through the `cli/src/lean` leaf module; check step 82 enforces L1–L5

## Goal
- The last private Lean adapters are gone: the translate and front test helpers reach Lean only through `packages/cli/src/lean/index.ts`, and `lean-probe.ts` is a thin wrapper over the port.
- Check step 82 (`scripts/check-lean-seam.mjs`) is in its final D-12 form, with rules L1–L5 labelled and each proven red.
- Its `EXEMPT_UNTIL` holds only the legacy `src/**` (deleted at P7).
- `.plan/ARCHITECTURE.md` §3 records the rule and D-12's revisit trigger.

## Why
- **C07.2, the last part.** After T-PIPE-01 (every cli and script spelling) and T-PIPE-05 (drt's test), the only `…/.elan/bin/lake` spellings left outside the toolchain module are in test helpers of two packages. Each is a private toolchain adapter with its own `spawnSync(lake, ["build", …])` and `spawnSync(lake, ["env", "lean", file])`:
  - `packages/translate/test/support/lean-probe.ts:23-27`, which has 25 importers;
  - `packages/translate/test/{oracle,permission-provenance,recursive,shapes,spread-merge}.test.ts`: `oracle.test.ts:35,316,436` builds `tsl-oracle` and a probe `lean_exe`; `permission-provenance.test.ts:77-84`; `recursive.test.ts:243-246`; `shapes.test.ts:128-132`; `spread-merge.test.ts:135-139`;
  - `packages/front/test/adapter-effect.test.ts:547-550`.

  `packages/translate/test/backward.test.ts:116` was the sixth translate file. T-OUT-03 deletes it, and it is a dependency of this task.
- **D-12 (H-13 resolved, rejected).** No seventh package. The module stays in `cli`, its only runtime consumer, as ADR-EL-003 did for the TS checker. It is made a dependency-free leaf that tests and scripts import through one door. D-12's evidence table shows why a package would add nothing a grep gate doesn't already have to enforce:
  - every workspace package is `private: true`;
  - `smt/package.json` already depends on `@ts-lean/drt` against ARCHITECTURE §3;
  - 25 test files deep-import other packages' `src`;
  - no manifest can stop a `spawnSync("lake")`.

## Findings addressed
- **C07.2** (last part). Every Lean invocation in `packages/`, `scripts/`, `spec/scripts/` and `tests/` goes through `packages/cli/src/lean/`. Step 82's exemption list is empty apart from legacy `src/**`.

## Decision
- **D-12, rules L1–L5,** enforced by check step 82:

  | Rule | Statement |
  |---|---|
  | **L1: one spawner** | No `lake`/`lean` spawn and no `…/.elan/bin/…` spelling outside `packages/cli/src/lean/**`, except the frozen `EXEMPT_UNTIL` list, which this task empties apart from `src/**` (P7). |
  | **L2: a leaf** | `packages/cli/src/lean/**` imports only `node:` built-ins and files inside it. Since T-PIPE-01. |
  | **L3: one door** | Code outside the module imports it only through `packages/cli/src/lean/index.ts`. Since T-PIPE-01. |
  | **L4: who may import** | `packages/cli/src/**`, `packages/*/test/**`, `scripts/**`, `spec/scripts/**`, `tests/**`. Never another package's `src/`. Since T-PIPE-01. |
  | **L5: one exemption to rule (c)** | T-PIPE-05's rule (c) exempts exactly `packages/cli/src/lean/index.ts`. |

- **D-12 revisit trigger.** Promote the module to a package only if a second package needs Lean in shipped code, or `@ts-lean/*` is published. This task writes that into ARCHITECTURE §3.
- **D-07 Decision 1** keeps its interfaces. D-12 only fixes the location.
- **D-10 §8:** the `.plan/ARCHITECTURE.md` order is OUT-02 → CLAIM-05 → PIPE-06.

## Read first
- `.tasks/decisions/D-12-h13-lean-toolchain-placement.md`, in full: rules, evidence, revisit trigger.
- `packages/cli/src/lean/index.ts`, as T-PIPE-01…04 left it (`resolveLake`, `processToolchain`, `LeanToolchain.build`/`elaborate`/`version`, `recordedToolchain`, `auditLibrary`, `introspect`, `readLakefile`, `prepareWorkspace`).
- `scripts/check-lean-seam.mjs`: rules (a), (b), L2–L4 from T-PIPE-01, rule (c) and L5 from T-PIPE-05, and `EXEMPT_UNTIL`.
- The seven consumer files listed under Why, at the cited lines.
- ADR-EL-002 (unchanged; "the translator does not invoke Lean" is why L4 forbids other packages' `src/`) and ADR-EL-003 (the precedent).

## Deliverables
- **`packages/translate/test/support/lean-probe.ts`:** a thin wrapper with no spawn of its own.
  - `lean(text)` writes the probe file, then calls `processToolchain(resolveLake())`: `.build(REPO, ["TsLean"])` (expecting success), then `.elaborate(REPO, { name: "Probe", file, text })`.
  - It returns `{ status, output }` in today's shape, so its 25 importers are untouched.
- **Translate tests:**
  - `oracle.test.ts`: `LAKE` and both spawns go through the port. `build(REPO, ["tsl-oracle"])` replaces `:316`; the probe project at `:436` is built with `build(dir, ["probe"])`.
  - `permission-provenance.test.ts`, `recursive.test.ts`, `shapes.test.ts`, `spread-merge.test.ts`: their build and env spawns go through `lean-probe.ts`, or through the port directly where the build target differs (`TsLeanCorpus.Apps.PermissionProvenance`).
  - Every assertion and timeout budget stays as it is.
- **`packages/front/test/adapter-effect.test.ts:541-550`:** the same conversion (`build(root, [target])`, then `elaborate`).
- **`packages/cli/src/lean/index.ts`:** only if a consumer needs an export the index lacks. Add the export; never a new capability.
- **`scripts/check-lean-seam.mjs`:**
  - `EXEMPT_UNTIL` keeps only `src/**` (P7);
  - the rules are named L1–L5 in their messages (`file:line: L3 imports packages/cli/src/lean/<file> directly; use index.ts`);
  - L3 treats the module's own tests (`packages/cli/test/lean-*.test.ts`, `packages/cli/test/fixtures/lean/**`) as inside the module, the internal seam its own tests use (codebase-design: internal seams stay private to the module and its tests).
- **`.plan/ARCHITECTURE.md` §3:** one row under the dependency rules. "Lean toolchain: only `packages/cli/src/lean/` (a dependency-free leaf, one door `index.ts`) spawns `lake`/`lean`. Tests of any package and scripts may import it; no other package's `src/` may (D-12). Promote it to a package only if a second package needs Lean in shipped code, or `@ts-lean/*` is published." This is a planning document, so no CCR.

## Interface
Unchanged from T-PIPE-01…04; this task only re-points consumers:
```ts
// packages/translate/test/support/lean-probe.ts: thin wrapper (no spawn of its own, L1)
import { processToolchain, resolveLake } from "../../../cli/src/lean/index.ts"   // L3 one door, L5 exemption
export async function lean(text: string): Promise<{ readonly status: number | null; readonly output: string }>
```

## Instructions
1. **Confirm and claim.** Confirm the dependencies are `done`. T-OUT-03 deleted `backward.test.ts`; T-P4-07 created `scripts/drt-mutation.mjs`, which T-PIPE-01 already converted. Claim. No CCR.
2. **Record the baseline.** Run `pnpm vitest run packages/translate/test packages/front/test/adapter-effect.test.ts` and record the pass counts per file.
3. **`lean-probe.ts` first.** Rewrite it as the wrapper, then re-run the translate suite: counts must be identical.
4. **The five translate tests and the front test.** Convert them one at a time, re-running each file after its change. Delete each file's `LAKE`/`lake` constant and its `node:child_process` import when nothing else uses them.
5. **Empty `EXEMPT_UNTIL`** apart from `src/**`, and relabel the gate's rules L1–L5.
6. **Prove every rule red** with a scratch violation, removing it afterwards:
   - **L1:** a scratch `packages/translate/test/tmp.test.ts` containing `".elan/bin/lake"` → exit 1, naming `L1`.
   - **L2:** a scratch import of `@ts-lean/tsir` added to `packages/cli/src/lean/version.ts` → exit 1 (`L2`).
   - **L3:** a scratch `scripts/tmp.mjs` importing `../packages/cli/src/lean/discovery.ts` → exit 1 (`L3`).
   - **L4:** a scratch import of `../../cli/src/lean/index.ts` in `packages/translate/src/index.ts` → exit 1 (`L4`).
   - **L5:** a scratch `packages/drt/test/tmp.test.ts` importing `../../cli/src/pipeline/drt-corpus.ts` → exit 1 (rule (c)). The same file importing only `../../cli/src/lean/index.ts` → exit 0.
7. **ARCHITECTURE §3 row** (Deliverables).
8. **Finish.** Run `pnpm check` in the worktree, then `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)
- **New at the interface:** none. The toolchain interface is already tested by `packages/cli/test/lean-toolchain.test.ts`, `lean-audit.test.ts` and `lean-scenarios.test.ts` (T-PIPE-01…03).
- **Deleted:** nothing. Only each file's private spawn code goes.
- **Kept unchanged (regression guards):**
  - every Lean-backed assertion in the six converted files: identical expectations and identical pass counts (step 2);
  - check steps 50–82.

## Acceptance criteria
- [ ] `rg -n '\.elan/bin/(lake|lean)' packages scripts spec/scripts tests -g '!packages/cli/src/lean/**'` → no match (D-12 Verification).
- [ ] `rg -ln 'spawnSync|execFileSync|spawn\(' packages/*/test` → no listed file spawns `lake` or `lean` (D-12 Verification). Inspect every hit: a spawn of `node` or of a built oracle binary is allowed.
- [ ] `node scripts/check-lean-seam.mjs` → exit 0, and `EXEMPT_UNTIL` contains only `src/**`.
- [ ] Each of L1–L5 proven red, and L5's allowed import proven green (Instructions step 6): recorded in the handoff with the exact exit codes and messages.
- [ ] `packages/cli/src/lean/**` imports only `node:*` and relative paths inside the module: `rg -n "^import .* from ['\"]" packages/cli/src/lean | rg -v "from ['\"](node:|\./)"` → no match (L2).
- [ ] `pnpm vitest run packages/translate/test packages/front/test/adapter-effect.test.ts packages/cli/test` → all pass, with the per-file counts equal to step 2's baseline.
- [ ] `rg -n 'Lean toolchain: only' .plan/ARCHITECTURE.md` → the §3 row is present.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **Never let another package's `src/` import the module (L4).** ADR-EL-002 says the translator does not invoke Lean. Test helpers are the only non-cli importers.
- **`oracle.test.ts` builds a probe `lean_exe` in a temp workspace (`:436`).** Build it with `build(dir, ["probe"])` on that workspace, not the repository root.
- **Keep the timeouts.** The helpers' 240–900 s budgets are load-tuned (T-PS-19). Pass them through the port's options unchanged.
- **Don't widen the module.** If a consumer needs something the port can't do, that is a plan change (PROTOCOL §10), not a new capability here.

## Out of scope
- Creating a `@ts-lean/lean` package or amending ADR-EL-002: rejected by D-12. Revisit only on D-12's trigger.
- Converting cli and script consumers, which T-PIPE-01 did, and drt's test, which T-PIPE-05 did.
- New toolchain capabilities or interface changes.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-10 · impl-PIPE-06 · in-progress → review
- Did:
  - `translate/test/support/lean-probe.ts` is a wrapper over `processToolchain(resolveLake())` with no spawn of its own: `lean(text, options)` (build, expect 0, elaborate), `leanBuild(workspace, targets, timeoutMs)`, `renderRun(run)` (`file:line:col: severity: message` rows, then the other lines, `\n`-terminated). Its 55 importers are untouched. Timeouts pass through unchanged (240/200 s default, 600/300 s, 900 s, 540 s, 100 s per site).
  - Converted: `oracle.test.ts` (3 builds; `build(dir, ["probe"])` on the probe workspace), `permission-provenance.test.ts`, `spread-merge.test.ts`, `front/test/adapter-effect.test.ts`. `recursive.test.ts` and `shapes.test.ts` already used `lean()` on `main` (their task-file line numbers were stale).
  - Scope amendment (§6.3, no open task touches them): the scan found three more private lake spawns that the gate could not see, because it matched literal spellings only: `translate/test/oracle-post-state.test.ts`, `cli/test/cross-module-ref.test.ts`, `cli/test/axiom-audit.test.ts` (`spawnSync(LAKE, …)`). Converted; plus `cli/test/lean-toolchain.test.ts` (3 new gate tests).
  - `scripts/check-lean-seam.mjs`: `EXEMPT_UNTIL` = `src/` only; messages lead with the rule (`file:line: L3 imports "…" directly (behind the door); use index.ts`); L1 gains a variable-spawn scan under `packages/` (`spawnSync(LAKE|lake.path|resolveLake().path, …)`); L3's inside-the-module set (own `lean-*.test.ts`, `fixtures/lean/**`) was already in place.
  - `.plan/ARCHITECTURE.md` §3: the "Lean toolchain: only …" row with D-12's revisit trigger.
- Acceptance:
  - `rg -n '\.elan/bin/(lake|lean)' packages scripts spec/scripts tests -g '!packages/cli/src/lean/**'` → no match (exit 1)
  - spawn hits in `packages/*/test`: only `spawn(<oracle binary>)`, `spawnSync(process.execPath, …)`, and `node` scripts; none spawns lake or lean (inspected each)
  - `node scripts/check-lean-seam.mjs` → exit 0 ("ok (1089 source files; 1 frozen exemptions)"); `EXEMPT_UNTIL` = `src/` only
  - red proofs (scratch files, removed): L1 `packages/translate/test/tmp.test.ts:1: L1 spells an elan installation path…` exit 1; L1 variable `…:2: L1 spawns \`LAKE\`…` exit 1; L2 (`@ts-lean/tsir` import in `lean/version.ts`) `…version.ts:1: L2 imports "@ts-lean/tsir"…` exit 1; L3 (`scripts/tmp.mjs` importing `discovery.ts`) `L3 imports … directly (behind the door); use index.ts` exit 1; L4 (translate/src import of the module) `index.ts:15: L4 imports the Lean module; only …` exit 1; L5 (`drt/test/tmp.test.ts` importing `drt-corpus.ts`) `L5 imports …(rule (c))` exit 1; the same file importing only `cli/src/lean/index.ts` → exit 0. All pinned as tests in `lean-toolchain.test.ts` (labels, exemption list, variable spawn).
  - L2: `rg -n "^import .* from ['\"]" packages/cli/src/lean | rg -v "from ['\"](node:|\./)"` → no match
  - `pnpm vitest run packages/translate/test packages/front/test/adapter-effect.test.ts packages/cli/test` → 1596 passed, 0 failed. Per-file counts of the translate and front files equal the baseline (852 tests on a clean `main` worktree), except `oracle.test.ts`: the baseline run had its `beforeAll` cancel under load (10 passed, 2 skipped, suite failed); on the branch it passes alone (155 s) and in the full run (12 passed).
  - `typecheck:packages` → 0; five `scripts/gen-*.mjs --check` → 0 each; `node scripts/check-plan.mjs` → valid
  - `rg -n 'Lean toolchain: only' .plan/ARCHITECTURE.md` → line 86
  - `pnpm check` (rebased tree, worktree) → "run-check: all steps passed", exit 0 with exactly 3 KNOWN-FAILURE `evaluate-decision.differential` lines; no load-only timeout occurred
- Mutations (18 designed; 17 run):
  - killed: M1 `renderRun` drops diagnostics; M2 `lean()` status forced 0; M3 `renderRun` drops plain lines (KEYCASE rows); M4 permission-provenance wrong build target; M5 oracle probe built in `REPO`; M6 cross-module probe elaborated in the wrong workspace; M16 axiom-audit wrong build target; M7 an `EXEMPT_UNTIL` entry re-added; M8 variable-spawn scan scoped away; M9 `LAKE_NAME` never matches; M15 variable-spawn regex matches nothing; M10 to M14 (L3, L4, L5, L2, L1 labels dropped); M17 module-own tests no longer inside.
  - survivor: M18 `adapter-effect.test.ts` builds `TsLean` instead of the `TaggedDataUnion` target. Equivalent on a warm `.lake` (the corpus module is already built); it fails only on a cold tree. Not pinned.
  - control: with the output rendering broken (M1/M3) the existing `toMatch` and KEYCASE assertions fail, so the `not.toContain("error")` checks are not vacuous.
- Gap filed: **T-PIPE-11 / C07.15** (plan commit on `main`): nine scripts and check steps (`gen-lean-tokens`, `drt-mutation`, `extraction-dashboard`, check steps 50, 51, 52, 75, 76, 80) still spawn the resolved lake themselves; they stream output, so conversion needs care. The L1 variable scan covers `packages/` only until then.
- Open: none for this task. D-11: no regenerated artifact moved (generators `--check` clean), so no regeneration order applied.

### 2026-10-10 · rev-PIPE-06 · review → done
- Reviewed independently. Behavior preservation: diffed each converted consumer against its pre-change spawn; same cwd, targets, timeouts (ms), inherited env (the port's `spawnSync` sets no `env`), exit-code interpretation (a signal or timeout now throws `LeanToolchainError` where it used to return `status: null`; both fail the test). The one change in input: `cross-module-ref` elaborates a temp copy of `Probe.lean` instead of one written in the workspace; `lake env lean` resolves imports through `LEAN_PATH`, so no difference. `renderRun` drops blank lines only. The converted seven files ran twice alone: 117 passed each time.
- Defects fixed in-task: (1) the gate missed aliased spawn imports (`import { spawnSync as run }`), `execa`, `Bun.spawn`, a literal `"lake"`/`"lean"` first argument in a file that reaches `child_process`, and `resolveLake().path` leaving the module; added to L1 (packages/ only until T-PIPE-11) and pinned in `lean-toolchain.test.ts` (all six spawn names with a `lakeBin` command, aliases, execa, Bun, the path leak, plus a no-false-positive case). A comment named the wrong follow-up (T-PIPE-10); it is T-PIPE-11. (2) `renderRun` had no direct test, so dropping the severity left every caller green; a `renderRun` describe in `translate/test/spread-merge.test.ts` pins it (a separate file would reach a child-process API and need SPAWNING_TESTS in vitest.config.ts, which other open tasks own). (3) `adapter-effect` had no control (a lying probe passed); added one wrong-guard test that must fail in Lean.
- Gate residual (a grep gate cannot see data flow; recorded, not filed): the command in a variable that is not named for lake/lean (`const cmd = "lake"; spawnSync(cmd)`), a wrapper with the command as a parameter in a file without a literal, `sh -c "lake …"`, `process.env.LAKE ?? x` re-bound to another name.
- Filed/amended: T-PIPE-11 amended (plan commit) with three more scripts the nine-file list missed: `tsl-census-e2e.mjs` (`run(lakeBin, …)`), `run-check.mjs:539` (`run(resolveLake().path, …)`), `dpg1-pack.mjs:77` (a command string).
- Mutations: implementer's 17 plus 20 of the reviewer's; survivors: `processToolchain(..., {timeoutMs})` options dropped (timeouts are unobservable without a slow lake), `adapter-effect` target swap (cold-tree only; the target was `TsLeanCorpus.Apps.TaggedDataUnion` and stays), `axiom-audit` dropping an already-imported target (equivalent), `lean()` dropping its own build expectation (equivalent unless the build fails; the next elaboration then fails).
