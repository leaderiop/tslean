---
id: T-P5-20
title: "The T-P5-03c Effect runner test writes its scratch module under the OS temp dir, and the test-tree purity tripwire sees a repository root by its value, not its name"
phase: P5
lane: drt
status: review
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

> **Status:** `review` · **Size:** S · **Lane:** drt · **Priority:** normal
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
- [x] `TMPDIR=<a dir outside the repository> npx vitest run packages/drt/test/effect.test.ts tests/test-tree-purity.test.ts` → green, and no `drt-effect-*` directory appears under `<repository>/.tmp`
- [x] mutation: restore the pre-fix `mkdtempSync(path.join(root, ".tmp", …))` → `tests/test-tree-purity.test.ts` fails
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

### 2026-12-18T01:52Z · wf109-impl-T-P5-20 · claimed → in-progress → review
- Did:
  - `packages/drt/test/effect.test.ts`: the edge-case scratch module is made under `os.tmpdir()` (`drt-effect-*`), with the repository's `effect` linked as `<dir>/node_modules/effect` (`createRequire(<root>/package.json).resolve("effect/package.json")`, as T-P5-11's effect-gate tests). The root is still read for the corpus fixtures only.
  - `packages/drt/test/effect-data-capture.test.ts` (T-P5-18): same shape and same fix (`drt-effect-data-*`). §6.3 amendment `7ecd6e56e` (no active task held it): the value-based tripwire flagged it (`mkdirSync`/`mkdtempSync(path.join(root, ".tmp", …))`, lines 21-22).
  - `tests/test-tree-purity.test.ts`: `repositoryRootNames(source, file)` = `REPO_ROOT_NAMES` plus every binding whose value is the file's own directory (`import.meta.dirname`, `__dirname`, `[path.]dirname(fileURLToPath(import.meta.url))`, `new URL("<rel>", import.meta.url)` and its `fileURLToPath`/`.pathname`/`decodeURIComponent` wrappers, `resolve`/`join` of one with literal relative segments, aliases of these, to a fixed point) when those segments lead from the file's repository-relative path to the root. Without a file (self-tests) only all-`..` bindings count. A name also bound to a temp-rooted value is not tracked (the existing ambiguity rule). `repositoryRelativeConstants`, `repositoryRelativeWrites` and their aliases/joins/viaRoot use it; both walks (test side and scripts) go through `fileOffenders(rel, source, imported)`, so each file is judged at its own path. Self-tests V1 (the pre-fix effect.test.ts shape, renamed root, no file, the fixed shape quiet), V2 (the other spellings, alias, root-rule `.reports` control, a URL joined onward), V3 (depth decides; climb-down-and-back; controls: below root, absolute segment, interpolated segment, chained call, foreign base, temp rebinding), V4 (`fileOffenders` passes the path).
  - Accepted gap (documented at `repositoryRootNames`): a binding that leads BELOW the root (`resolve(import.meta.dirname, "fixtures")`) is not tracked. Tried: on today's tree it adds only a reused-name false positive (`root` rebound to a temp dir in another test of `packages/front/test/project-outside-root.test.ts:277`) and the env-gated golden update in `packages/tsir/test/mutation-catalogue.test.ts:106`; and a `join(<root>, ".reports"…)` const in scripts (bench-front, tsl-census) would bypass the root's tracked-tree rule. Not filed (beyond the Deliverables; say if a reviewer wants it filed).
  - Plan: claim `0cceaeb76` also added T-P5-20 to T-TRK-15's `depends_on` (V10: both touch `tests/test-tree-purity.test.ts`; the claim's `--write` refused without it).
- Acceptance:
  - `TMPDIR=<scratchpad>/outside-tmp npx vitest run packages/drt/test/effect.test.ts tests/test-tree-purity.test.ts` → exit 0, 2 files, 77 passed; `ls -d <primary>/.tmp/drt-effect-* <worktree>/.tmp/drt-effect-*` → 0 before and after; the outside TMPDIR holds no leftover `drt-effect-*` (afterAll removes it). Also `TMPDIR=<outside> npx vitest run packages/drt/test/effect-data-capture.test.ts` → 7 passed.
  - mutation: restore the pre-fix `mkdirSync(path.join(root, ".tmp"))` + `mkdtempSync(path.join(root, ".tmp", "drt-effect-"))` in effect.test.ts → `tests/test-tree-purity.test.ts` "holds for every test-side .ts file" fails (M1 below).
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception (a)/(b): the diff is three test files).
- Pre-review gate:
  - `npx vitest run packages/drt` → exit 0, 22 files, 471 passed (load 10.7)
  - `npx vitest run tests/test-tree-purity.test.ts` → exit 0, 36 passed (TMPDIR in the worktree and outside the repository)
  - check-steps: none (the diff changes no refusal code, TSIR, translator output or Lean input).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (`front hygiene: ok`); `node scripts/check-plan.mjs` → exit 0 (26 pre-existing warnings, 0 errors); `node scripts/check-plan.mjs --touches-diff T-P5-20` → exit 0 (3 paths, all inside touches on main). No generator output can change. No new test file (no SPAWNING_TESTS classification).
- Implementer mutations (each run with TMPDIR outside the repository; all restored):
  - M1 effect.test.ts pre-fix scratch under `<repo>/.tmp` → killed by "holds for every test-side .ts file"
  - M2 effect-data-capture.test.ts pre-fix scratch → killed by "holds for every test-side .ts file"
  - M3 effect.test.ts drops the `node_modules/effect` link → killed by effect.test.ts (e.g. "Effect.die of a value is a defect carrying the value"); with TMPDIR inside the worktree it survives (Node walks up; the Pitfall)
  - M4 effect-data-capture.test.ts drops the link → killed by "Some, None and Some(undefined) are three distinct records…"
  - M5 no value-based root (`roots.add` removed) → killed by V1, V2, V3
  - M6 `atRoot` ignores depth (`!== ".."`) → killed by V2, V3, both "holds" walks
  - M7 `new URL` branch removed → killed by V2
  - M8 temp-rebinding deletion removed in `repositoryRootNames` → killed by V3
  - M9 whole-expression span check removed → killed by V3 (`.trim()` control)
  - M10 absolute-segment guard removed → killed by V3 (`"/a", "../../../.."` control)
  - M11 interpolation guard removed → killed by V3 (`` `${sub}` `` control)
  - M12 `OWN_DIRECTORY` never matches → killed by V1, V2, V3
  - M13 known aliases not followed → killed by V2
  - M14 extra `resolve`/`join` segments ignored → killed by V1, V2, V3
  - M15 a `new URL` joined onward still accepted → killed by V2
  - M16 `viaRoot` back to the name list → killed by V1, V2, V3
  - M17 `fileOffenders` drops the file path → killed by V4
  - survivors: none
- Deviations: touches +`packages/drt/test/effect-data-capture.test.ts` (§6.3, `7ecd6e56e`); the scripts walk also judges value-based roots (no new offender there).
- Open: none. / Next: T-TRK-15 (rebases onto this).
