---
id: T-P5-20
title: "The T-P5-03c Effect runner test writes its scratch module under the OS temp dir, and the test-tree purity tripwire sees a repository root by its value, not its name"
phase: P5
lane: drt
status: claimed
owner: wf109-impl-T-P5-20
claimed_at: 2026-12-18T01:42Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/drt/test/effect.test.ts"
  - "tests/test-tree-purity.test.ts"
  - "packages/drt/test/effect-data-capture.test.ts"
kpis: []
adrs: [ADR-EL-014]
evidence: []
---

# T-P5-20 — The Effect runner test writes under the OS temp dir; the purity tripwire sees a repository root by its value

> **Status:** `todo` · **Size:** S · **Lane:** drt · **Priority:** normal
> **Filed by:** T-P5-11 (wf108-impl-T-P5-11), PROTOCOL §6 step 5, on review finding F2 of wf107-rev-T-P5-11 (round 4). Outside T-P5-11's touches, so not fixed there.

## Goal
`packages/drt/test/effect.test.ts` (T-P5-03c) makes its edge-case scratch module under `os.tmpdir()`, not under `<repository>/.tmp`, and `tests/test-tree-purity.test.ts`'s static tripwire flags a scratch directory made under a repository root whatever the variable holding that root is named.

## Why
Merge train wf107-train-2 bounced T-P5-11 for `mkdtempSync(join(REPO, ".tmp", …))` in two test files (test-tree purity, "no test-side file writes a repository-relative path"); T-P5-11 moved them under `tmpdir()` with a linked `node_modules/effect`. `packages/drt/test/effect.test.ts:15-18` does the same (`const root = path.resolve(…, "../../..")`, `mkdtempSync(path.join(root, ".tmp", "drt-effect-"))`) and is not flagged only because the tripwire knows the root by the names `REPO_ROOT` and `REPO` (`REPO_ROOT_NAMES`). The write is harmless today (`.tmp` is untracked and unwalked), but the same pattern is a defect in one file and passes in another, and a future write under a tracked tree through such a variable would pass the tripwire too.

## Read first
- `packages/drt/test/effect.test.ts` lines 1-40 (the scratch dir and why it must resolve `effect`).
- `packages/drt/test/effect-gate.test.ts` and `packages/cli/test/effect-gate-corpus.test.ts` after T-P5-11 (scratch under `tmpdir()`, `effect` linked as `<dir>/node_modules/effect`, resolved with `createRequire(join(REPO, "package.json")).resolve("effect/package.json")`).
- `tests/test-tree-purity.test.ts` (`REPO_ROOT_NAMES`, `repositoryRelativeWrites`, the alias propagation).

## Deliverables
- `packages/drt/test/effect.test.ts`: the scratch dir under `os.tmpdir()` with `effect` linked as T-P5-11's tests do; the tests stay green with `TMPDIR` outside the repository.
- `tests/test-tree-purity.test.ts`: a variable bound to the repository root (for example `path.resolve(dirname(fileURLToPath(import.meta.url)), "../..…")` reaching the root, or `new URL("..", import.meta.url)` there) counts as a root name, whatever its identifier; a detector self-test with the pre-fix `effect.test.ts` shape.

## Acceptance criteria
- [ ] `TMPDIR=<a dir outside the repository> npx vitest run packages/drt/test/effect.test.ts tests/test-tree-purity.test.ts` → green, and no `drt-effect-*` directory appears under `<repository>/.tmp`
- [ ] mutation: restore the pre-fix `mkdtempSync(path.join(root, ".tmp", …))` → `tests/test-tree-purity.test.ts` fails
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- With `TMPDIR` inside the worktree, Node finds `effect` by walking up, so a missing `node_modules/effect` link survives there: test with `TMPDIR` outside the repository.
- `tests/test-tree-purity.test.ts` is also in T-TRK-15's touches (todo): whichever task is claimed second rebases onto the first.

## Out of scope
- The other test files' scratch dirs (T-TRK-15 owns the spec-bench ones).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-17T22:45Z · wf108-impl-T-P5-11 · (new) → todo
- Did: filed from T-P5-11 (PROTOCOL §6 step 5, review finding F2 round 4). Added to T-P5-EXIT `depends_on`.
- Acceptance: `node scripts/check-plan.mjs --check-trackers` → see the plan commit.
- Deviations: none
- Open: none
