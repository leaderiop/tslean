---
id: T-P2-58
title: "`verify --project` reuses a workspace whose `lake-manifest.json` pins another checkout of this repository: the build fails, or runs against another `TsLean`"
phase: P2
lane: evidence
status: done
owner: impl-T-PIPE-04
claimed_at: 2026-10-04T19:29Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/verify.test.ts"
kpis: [TSL-S4]
adrs: []
evidence: []
ccr: null
---

# T-P2-58 — A reused `verify` workspace keeps a stale Lake manifest

> **Status:** `todo` · **Size:** S · **Lane:** evidence · **Priority:** normal
> **Found by:** T-P2-55 (claude-impl-p255, 2026-09-30), running `node scripts/tsl-census.mjs --translate` from the `tsl-T-P2-55` worktree after T-P2-12's run from `tsl-T-P2-12` (since removed).

## Goal

`ts-lean verify --project --workspace <dir>` builds the generated workspace against the `TsLean` of the repository it runs from, whatever an earlier run in the same workspace resolved.

## Why

`verify` regenerates `lakefile.toml` in a workspace it generated earlier (`[[require]] path = <this repository>`), but leaves the `lake-manifest.json` Lake wrote on the earlier run, which pins the dependency's directory. Measured: the census cache `qadi/node_modules/.cache/tsl-census/e2e/workspace` had `lakefile.toml` requiring `…/tsl-T-P2-55` and `lake-manifest.json` pinning `…/tsl-T-P2-12`:

```text
verify: build: fail — lake build TsLeanQadi: 1 error(s)
  error: effect-lean: package directory not found: /Users/…/Perso/tsl-T-P2-12 (no TS declaration located)
tsl-census --translate: 0/564 declarations … (TSL-C1 end to end 0.00 %)
```

Loud here because the old checkout was deleted. If it still existed, the Lean translated by this checkout would be built and audited against the OTHER checkout's `TsLean` library — a different model from the one the report names, silently. The census wrote its report either way (a 0/564 census; that run was discarded, and the census re-run cold with the stale cache moved aside).

## Deliverables

- `verify --project` removes (or regenerates) the `lake-manifest.json` of a workspace it generated before building, or refuses a workspace whose manifest does not match the generated `lakefile.toml`.
- A test: two `verify --project` runs in one workspace from two repository paths (e.g. a copied root) — the second builds against the second.

## Acceptance criteria

- [x] the reproduction above (a workspace whose manifest pins another path) builds against this repository, or is refused with a located usage error, never built against the pinned path
- [x] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-10-04T20:23Z · impl-T-PIPE-04 · claimed → review
- Did: delivered by T-PIPE-04 (`.tasks/epics/PIPE/tasks/T-PIPE-04-verify-pipeline.md`, `fulfils: [T-P2-58]`, paired claim and merge, D-01 §3): `prepareWorkspace` (`packages/cli/src/lean/workspace.ts`) removes a `lake-manifest.json` that pins the repository package at a directory other than this repository (resolved against the workspace, symlink spellings equal) or does not parse, before the lakefile is written; Lake regenerates it. A foreign workspace (a `lakefile.lean`, another `lakefile.toml` or `lean-toolchain`) is still refused with a usage error, never modified. The deliverable's separate-repository-path test is the real reproduction in `packages/cli/test/verify.test.ts` ("a workspace whose lake-manifest.json pins another checkout…"), which rewrites the manifest's repository `dir` to `/nonexistent/effect-lean` and runs again.
- Acceptance:
  - the reproduction (manifest pinning another path) → `verify --project` exit 0, `verify: build: pass`, built against this repository (the rewritten manifest pins it); with the rule disabled the test fails with `package directory not found: /nonexistent/effect-lean`
  - `pnpm check` → exit 0 (T-PIPE-04's handoff has the run and the 3 KNOWN-FAILURE lines)
- Tree: see T-PIPE-04's entry
- Baseline-only: yes
- Probes: see T-PIPE-04's entry (manifest rule disabled: the real test and two `prepareWorkspace` tests fail)
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: branch `tsl/T-PIPE-04-verify-pipeline`
- Deviations: none (the deliverable `touches` of this task, `verify.ts` and `verify.test.ts`, are covered by T-PIPE-04's; the rule lives in `lean/workspace.ts` as D-07 Decision 5 says)
- Open: none
- Next: set `done` in the T-PIPE-04 merge commit

### 2026-10-04T22:58Z · reviewer-T-PIPE-04 · review → done
- Verdict: APPROVED, merged (ff-only). Covers T-PIPE-04 and T-P2-58 (D-01 §3).
- Deviations ruled: (1) `leanModules` accepted (report assembler needs it); (2) `checkWorkspace` accepted; (3) touches accepted, rule (d) verified: removing `pipeline.test.ts` from SPAWNING_TESTS fails `tests/vitest-projects.test.ts`; (4) scenario format change accepted: the 7 old scenario files are untouched in the diff, `lean-scenarios.test.ts` still pins the stem list (now 12), step 81 equal; (5) accepted, pre-existing detail text; (6) accepted; (7) accepted (unreachable internal error, exit 1 is the right code); (8) census `cmp` run by me, identical.
- Central claim: `rg extractProgram packages/cli/src` is only `pipeline/extract.ts`; every CLI command and `gen-tsir-goldens.mjs` go through `extractTypeValid`. Observation, not blocking, outside this task's touches: `scripts/tsl-census.mjs`, `check-determinism.mjs`, `check-assumptions.mjs`, `gen-loop-examples.mjs` and some package tests still call front `extractProgram` directly (no type validation); decide in a follow-up whether they stay.
- Acceptance re-run by reviewer (real exit codes, no tail): pipeline.test.ts exit 0 (46, now 47), also with `TSL_LAKE=/nonexistent`; corpus `verify --gate` on clean main worktree vs branch: exit 0 both, report, digest and stderr byte-identical, stdout identical except the pnpm banner path, digest equals the committed golden; `--project` (2 modules / with proof library / ill-typed): exit 0, 0, 2 both sides, reports, stdout, stderr, tsir dirs identical (lakefile differs only by repo path); `analyze` corpus report cmp identical, ill-typed exit 2; `extract`, `translate --check` identical; census `qadi.json` cmp vs clean main identical; `drt --profile pr` then `nightly` (1000070 cases) exit 0, reports byte-identical to main; `lean-scenarios --check` exit 0 (12 equal); verify/lean-scenarios/analyze-type-valid/vitest-projects/test-tree-purity tests exit 0 (53); typecheck, hygiene, lean-seam, check-plan, both generators `--check`, rg deletion checks all as stated; gen-tsir-goldens on an ill-typed corpus copy: exit 1 with the located TSL-E001 (main would have generated from it).
- Mutations: 25 run. Killed: translate-not-skipped, order theorems-first, no prepare, drop stale-manifest rule (also the real T-P2-58 test fails with `package directory not found: /nonexistent/effect-lean`), unparseable manifest kept, no type-valid check, swallowed introspection failure, audit always pass, audit skipped, refused definition, corpus needs-extract, introspection not passed on, manifest samePath, foreign lakefile guard, exit 2 -> code, exit pass/fail, extractProgram import in analyze, "apps/" literal in drt, analyze untyped, projectLayout regex, gen-tsir-goldens untyped. Survivors: (a) gen-tsir-goldens `return 1` -> `return 0`: a test gap, FIXED by the reviewer (commit "pin gen-tsir-goldens exit 1", one test in pipeline.test.ts, now killed); (b) dropping `relativeTo` in verify.ts and (c) ignoring the failures of the second corpus build: both survive; the code is moved unchanged from main, whose tests did not pin it either; not introduced here, unfiled.
- Full gate: `pnpm check` on the rebased final tree (main 3fc3fe6f + branch, before this docs-only commit) -> exit 0, "run-check: all steps passed", exactly 3 KNOWN-FAILURE lines (evaluate-decision.differential). Baseline-only: yes. Load average 10 to 31 during the run, no timeouts.
- Next: T-CLAIM-02 consumes `VerifyEvidence`/`reportOf`; T-PIPE-05 builds drt on `CORPUS`.
