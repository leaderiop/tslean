---
id: T-PIPE-08
title: "Pin the two verify-pipeline mutation survivors: absolute paths are made relative, and a failing second corpus build fails the step"
phase: PIPE
lane: evidence
status: done
owner: impl-T-PIPE-08
claimed_at: 2026-10-04T21:01Z
size: S
priority: normal
depends_on: [T-PIPE-04]
human_gate: null
touches:
  - "packages/cli/test/pipeline.test.ts"
kpis: []
adrs: [ADR-EL-013]
evidence: []
ccr: null
decision: [D-07]
findings: [C07.12]
fulfils: []
relates: [T-PIPE-04, T-CLAIM-02, T-PIPE-07]
---

# T-PIPE-08 — Pin the two verify-pipeline mutation survivors

> **Filed 2026-10-04 under PROTOCOL §6.5** from the T-PIPE-04 reviewer's residual R2. Of 25 mutations of the pipeline, two survived: the code is moved unchanged from `commands/verify.ts`, and no test on `main` pinned either behaviour. The reviewer fixed the third survivor (`gen-tsir-goldens` exit 1) in its own commit. Scope check: T-PIPE-05 (DRT's corpus, the seam rule) and T-PIPE-06 (Lean consumers) do not touch `pipeline/verify.ts` or `pipeline.test.ts`; T-CLAIM-02 rewrites how the report reads the evidence and would move the code under these behaviours, so the tests go in first, at the `runVerifyPipeline` interface, which T-CLAIM-02 keeps.

## Goal
`packages/cli/test/pipeline.test.ts` pins two behaviours of `runVerifyPipeline` (`packages/cli/src/pipeline/verify.ts`) that no test fails for today, each with a mutation proof.

## Why
Both are soundness-adjacent in the report, not cosmetic:
1. **`relativeTo` (`verify.ts:39-42`, applied at `:130`)** makes every step detail and failure message free of the absolute workspace, project and repository directories (deeper directory first, so a workspace inside the repository is stripped as the workspace). Dropped, a report carries machine paths: the corpus report digest stops being reproducible, and a located message names a directory that exists only on one machine. Nothing fails if `relative` is the identity.
2. **The second corpus build (`target.ts:128-131`).** When the Lake root differs from the repository root, `corpusTarget` has two builds: `[{ cwd: root, targets: [CORPUS.leanRoot] }, { cwd: lakeRoot, targets: [proofs] }]`. `runVerifyPipeline`'s loop (`verify.ts:72-75`) must collect the failures of every build. If the loop ignored the second build's result, a proof library that does not build would give a passing `build` step, then run introspection and the audit over a library that never built. Nothing fails if the second build's `exit` is ignored.

## Findings addressed
- **C07.12** (new, `.tasks/FINDINGS.md`): fully, by tests only; `verify.ts` is not changed.

## Decision
- **D-07 (the pipeline owns the step bodies):** the behaviours are the moved ones, byte for byte (T-PIPE-04's "move text, do not reword"). This task adds tests and changes no source file. If a test exposes a real bug, stop and file it under PROTOCOL §6.5; do not fix it here.

## Read first
- `packages/cli/src/pipeline/verify.ts` (`relativeTo`, the build loop, the `ordered` mapping), `packages/cli/src/pipeline/target.ts` (`corpusTarget`: `builds`, `audits`, `pathsToRelativize`; `projectTarget`'s `pathsToRelativize: [workspace, projectDir, root]`).
- `packages/cli/test/pipeline.test.ts`: how the existing tests drive `runVerifyPipeline` with an in-memory `LeanToolchain` (`NO_LEAN`, the scenario drivers `DRIVERS`), and the `project(...)` / `target(...)` helpers (`describe("runVerifyPipeline on the real extraction and translation (no Lean)")`).
- `packages/cli/src/lean/index.ts` (`LeanToolchain`, `build(cwd, targets)` result shape, `recordedToolchain`), `packages/cli/src/pipeline/locate.ts#lakeFailures`.
- The reviewer's mutation list in T-PIPE-04's second handoff entry.

## Deliverables
Tests in `packages/cli/test/pipeline.test.ts`, no source change, no new fixture outside what the file already builds in temp directories. No Lean is needed (an in-memory toolchain), so the file still passes with `TSL_LAKE=/nonexistent`.

1. **Relative paths.** Through `runVerifyPipeline` on a project target (workspace `W` and project `P` temp directories, repository `REPO`) with an in-memory toolchain whose `build` fails with a message naming `W/…`, `P/…` and `REPO/…` files:
   - no step `detail` and no failure `message` contains `W/`, `P/` or `REPO/`; the remainders are exact (`Foo.lean:3:1: error: …` form);
   - **nested directories:** a workspace inside the repository (`REPO/.ws`): the message loses `REPO/.ws/` as one prefix, not `REPO/` first (a wrong order leaves `.ws/…`), which pins the deeper-first sort;
   - the same for an audit failure and a `theorems` detail (all three steps pass through the mapping);
   - a path that merely starts with the same characters (`W-other/x`) is kept.
2. **Second corpus build.** Through `runVerifyPipeline` on `corpusTarget` with `lakeRoot !== root` (a temp Lake root) and an in-memory toolchain that records its calls:
   - first build passes, second fails: the `build` step is `fail`, its failures are the second build's, introspection is not run (no `introspect` call), the audit and theorems steps are `skipped`;
   - first build fails, second passes: `fail` with the first's failures;
   - both fail: the failures of both, first then second;
   - both pass: both builds were called, in order, with their `cwd` and `targets`; the step passes.
   The corpus target's real extraction is expensive; build the target as the corpus tests in this file already do, or hand `runVerifyPipeline` a `VerifyTarget` whose `extract`/`translate` return small fixed values (the seam is the interface).

## Interface
No change. The tests call `runVerifyPipeline(target, { toolchain })` and read `VerifyEvidence.steps`.

## Instructions
1. Write the tests; run them green on `main`.
2. **Mutation proof, each recorded KILLED or SURVIVED with the failing test name** (revert after each):
   - (M1) `relativeTo` returns `(text) => text` (the reviewer's survivor);
   - (M2) `relative` applied to `detail` only, not to `failures[].message`;
   - (M3) `ordered` sorted ascending by length (shallower first);
   - (M4) drop the `new Set` dedupe (equivalent if `[workspace, root]` are distinct: say so, or find the case);
   - (M5) the build loop reads only `target.builds[0]`;
   - (M6) the loop ignores `r.exit` of every build after the first (the reviewer's survivor);
   - (M7) the loop overwrites `failures` instead of appending;
   - (M8) the loop stops at the first failing build (then only the first's failures are reported: killed by "both fail");
   - (M9) introspection runs after a failed build.
   A survivor that is a true equivalent is justified in the handoff; any other survivor gets a test.
3. `pnpm vitest run packages/cli/test/pipeline.test.ts`, also with `TSL_LAKE=/nonexistent`; then `pnpm check`; the tracker.

## Tests replaced (deleted / moved)
- **New at the interface:** the two groups above in `packages/cli/test/pipeline.test.ts`.
- **Deleted:** none. **Kept unchanged:** every existing test of the file (the 47 of T-PIPE-04's merge).

## Acceptance criteria
- [ ] `pnpm vitest run packages/cli/test/pipeline.test.ts` → exit 0; `TSL_LAKE=/nonexistent pnpm vitest run packages/cli/test/pipeline.test.ts` → exit 0 (counts before and after recorded).
- [ ] `git diff --stat main` shows only `packages/cli/test/pipeline.test.ts` (and the task file).
- [ ] M1-M9 recorded; the two reviewer survivors (M1, M6) are KILLED; no unexplained survivor.
- [ ] `pnpm check` exits 0; `node .tasks/tracker.mjs` exits 0.

## Pitfalls
- **Do not reword any production text** to make a test easier: the report digest and the BDD steps read these strings.
- **Path stripping is textual.** `split(`${dir}/`)` removes every occurrence, including inside a longer path; the test for `W-other/x` pins the trailing slash, not a path-segment rule. Pin what the code does; do not redesign it.
- **Temp directories on macOS.** `tmpdir()` may be `/var/...` while the real path is `/private/var/...`; build every expected string from the same `join(...)` value passed to the target.

## Out of scope
- Any change to `verify.ts`, `target.ts`, the report format, or the claim levels (T-CLAIM-02).
- The third survivor (`gen-tsir-goldens` exit 1), already fixed by the reviewer.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T23:15Z · impl-T-PIPE-08 · claimed → review
- Did: `packages/cli/test/pipeline.test.ts` only: +11 tests (47 → 58) in two new describes before "projectTarget: usage problems". Group 1 (7 tests): no `W/`, `P/`, `REPO/` in any step detail or failure message (build diagnostics, build output tail, the audit failure via a throwing tool, the theorems detail via a failed introspection), exact remainders; workspace nested in the repository (`REPO/.ws`) in both orders of `pathsToRelativize`; `W-other/x` kept; a directory listed twice is stripped once; `projectTarget.pathsToRelativize` is `[workspace, projectDir, REPO]`. Group 2 (4 tests): `corpusTarget` with `lakeRoot !== root` and a recording in-memory toolchain: pass+fail, fail+pass, fail+fail (both, in order), pass+pass (calls in order with cwd and targets, introspection in the Lake root). `extract`/`translate` are fixed passing values (the seam is `VerifyTarget`); builds, audits and `pathsToRelativize` are the real `corpusTarget`'s. No source change.
- Acceptance:
  - `pnpm vitest run packages/cli/test/pipeline.test.ts` → exit 0, 58 passed (47 before)
  - `TSL_LAKE=/nonexistent pnpm vitest run packages/cli/test/pipeline.test.ts` → exit 0, 58 passed
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-front-hygiene.mjs` → exit 0
  - `node scripts/check-plan.mjs` → exit 0
  - `node .tasks/tracker.mjs` → exit 0 with the task at `claimed` (the claim state); exit 1 "TRACKER.md is stale" once the branch sets `review`, because TRACKER is edited only on main (§5); the merge regenerates it
  - `git diff --stat main...HEAD`: only the test file and the task file. Full `pnpm check` not run: no touch of scripts/**, vitest config, package.json, lockfile, lakefile, lean-toolchain or schema.ts. No generator output can change.
- Tree: see commit; base 03ea460f (the claim commit).
- Baseline-only: not applicable (full run is the reviewer's, §9).
- Probes (each applied to `pipeline/verify.ts`, test file run, reverted; every run exit 1): M1 KILLED (6 tests, e.g. "a failing build's message is made relative…"); M2 KILLED (same 6); M3 KILLED ("a workspace inside the repository is stripped as the workspace: the deeper directory first"); M4 KILLED ("a directory listed twice is stripped once"; not a true equivalent: `split/join` can splice a new `dir/` out of `A + dir/ + B`, so a repeated pass strips more; unrealistic input, pinned deliberately as what the code does); M5 KILLED (4 tests of the second group); M6 KILLED ("the first build passes and the second fails…", "both fail…"); M7 KILLED ("both fail…"); M8 KILLED ("both fail…", "the first build fails and the second passes…"); M9 KILLED (the pass+fail test asserts no `elaborate` call; also 11 other tests via NO_LEAN). Survivors: none.
- Regenerated artifacts: unchanged (none touched).
- Flakes: none.
- Evidence: this commit.
- Deviations: (1) the relative-path group uses a hand-built `VerifyTarget` over `corpusTarget`'s shape (fixed front steps, listed directories) instead of a real `projectTarget`, because a nested `REPO/.ws` workspace cannot be made inside the real repository; the real `projectTarget` list is pinned separately by a test. Accepted. (2) the tracker check at `review` is stale on the branch by rule. Accepted.
- Open: none. No defect found in `verify.ts`.
- Next: reviewer: re-run the mutations M1-M9 (script idea: replace one line in `pipeline/verify.ts`, run the file, `git checkout` it).

### 2026-10-04T23:25Z · reviewer-T-PIPE-08 · review → done
- Verdict: APPROVED. Diff touches only `packages/cli/test/pipeline.test.ts` and this task file; no source change. Assertions are exact strings (`toEqual` on messages and details), not `contains`; the only negative `not.toContain(`${d}/`)` checks are backed by exact remainders.
- Commands: `pnpm vitest run packages/cli/test/pipeline.test.ts` exit 0 (58 passed); with `TSL_LAKE=/nonexistent` exit 0 (58); `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0; `node .tasks/tracker.mjs` exit 1 stale on branch (expected, regenerated at merge). Rebased onto main 64164190; `pnpm check` once on the rebased tree: exit 0, exactly the 3 known `evaluate-decision.differential` failures (3 failed | 6882 passed), all other steps ok, load ~25 at start. Baseline-only: yes.
- Mutations (independent, applied to `pipeline/verify.ts`, reverted each time): M1-M9 all KILLED. Own extra: X1 detail not relativized, X2 only first path listed, X3 introspection cwd = first build's cwd, X4 second build run in first cwd, X5 strip `dir` without slash, X6 each build given all targets: all KILLED. Run 15 killed, 0 survivors (a first X3 attempt used an invalid expression and was redone).
- `projectTarget` directory list pinned by the test "projectTarget lists the workspace, the project and the repository to strip" (`[workspace, p, REPO]`, verified).
- Findings: none blocking.
