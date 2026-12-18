---
id: T-P5-20
title: "The T-P5-03c Effect runner test writes its scratch module under the OS temp dir, and the test-tree purity tripwire sees a repository root by its value, not its name"
phase: P5
lane: drt
status: done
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
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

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

### 2026-12-18T02:05Z · wf109-rev-T-P5-20 · review → review (approved (train))
- Verdict: approved (train). Reviewed on the branch rebased onto main `092552519` (plan-only commits since the implementer's base; no conflict).
- Step 1 (diff): Deliverables met (effect.test.ts scratch under `os.tmpdir()` with `effect` linked as `node_modules/effect`; the tripwire knows a root by its value; V1 self-test is the pre-fix effect.test.ts shape). Out of scope respected (no spec-bench scratch dirs). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. `node scripts/check-plan.mjs --touches-diff T-P5-20` → exit 0 (4 paths inside touches on main). Deviations checked: +`effect-data-capture.test.ts` is on main by §6.3 amendment `7ecd6e56e`, and no active task holds it (the same pre-fix shape, reproduced as R4 below); claim `0cceaeb76` adding T-P5-20 to T-TRK-15's `depends_on` is the V10 edge (T-TRK-15 todo, touches `tests/test-tree-purity.test.ts`); the scripts walk judging value roots adds no offender (walk green). No hub, no regenerated artifact, no spec change.
- Step 2 (acceptance, TMPDIR=<scratchpad>/outside-tmp, outside the repository):
  - `npx vitest run packages/drt/test/effect.test.ts packages/drt/test/effect-data-capture.test.ts tests/test-tree-purity.test.ts` → exit 0, 3 files, 84 passed; `ls -d <worktree>/.tmp/drt-effect-* <primary>/.tmp/drt-effect-*` → 0 before and after; the outside TMPDIR holds no leftover `drt-effect-*`.
  - mutation: pre-fix `mkdirSync(path.join(root, ".tmp"))` + `mkdtempSync(path.join(root, ".tmp", "drt-effect-"))` restored → "holds for every test-side .ts file" fails (R1).
  - `pnpm check` exits 0 → left to the merge train (§9.1).
- Step 3 (independent reviewer probes, each restored; tests run with TMPDIR outside the repository):
  - R1 pre-fix effect.test.ts → killed ("holds for every test-side .ts file")
  - R2 pre-fix shape with the root renamed `topDir` → killed (same)
  - R3 root spelled `fileURLToPath(new URL("../../..", import.meta.url))` + `.tmp` scratch → killed (same)
  - R4 data-capture scratch under `join(root, "fixtures", …)` → killed (same)
  - R5 data-capture drops the `node_modules/effect` link → killed (5 data-capture tests)
  - R6 effect.test.ts links the wrong directory → killed (31 effect tests)
  - R7 `atRoot` any depth → killed (V2, V3, V4, scripts walk)
  - R8 literal segments read from the 3rd argument on → killed (V1–V4)
  - R10 temp-rebinding deletion removed → killed (V3)
  - R11 value roots never added → killed (V1–V4)
  - public-interface probe: throwaway `packages/drt/test/zz-rev-probe.test.ts` with `const top = join(import.meta.dirname, "..", "..", ".."); const alias = top; writeFileSync(join(alias, ".tmp", "x"))` → flagged at line 5; the same with two `..` (below root, the documented gap) → quiet. Deleted.
  - survivors (5), none blocking: R9 `!text.endsWith(")")` removed (equivalent: the whole-span argument check rejects the same inputs); R16 ALLOWED filter forced true (equivalent: ALLOWED is empty); R12 featuresConstants without the file path and R13 scripts walk without each file's path (equivalent on today's tree: no features/script binding differs between the all-`..` rule and the depth rule; V4 pins the path passing in `fileOffenders`); R14 `OWN_URL` accepting any base, not only `import.meta.url`, and R15 `OWN_DIRECTORY` also accepting `process.cwd()` (both widen detection toward false positives only; no file on today's tree changes verdict, and a false positive would turn the whole-tree walk red, not hide a write). Nit for a future touch of the file: a `new URL("..", otherBase)` control in V3, as for `resolve(other, …)`.
- Step 4 (cheap gates): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (`front hygiene: ok`); `node scripts/check-plan.mjs` → exit 0 (755 tasks valid, 28 warnings, stale trackers by design on a branch); touches-diff → exit 0. No generator output can change (no `--check` to run).
- Step 5 (pre-merge gate, rebased tree): `npx vitest run packages/drt` → exit 0, 22 files, 471 passed (TMPDIR in the worktree, and again with TMPDIR outside the repository: 471 passed); `npx vitest run tests/test-tree-purity.test.ts` → exit 0, 36 passed. Check-steps: none (no refusal code, TSIR, translator or Lean input changes). R4: no regenerated artifact listed. Load 15–17 throughout.
- Not a solo exception (test files only, no §7 (a)/(b), not an exit, normal priority).
- baseline-only: n/a (full gate by the train)
train: ready

### 2026-12-18T03:05Z · wf109-impl-T-P5-20 · review → review (reboard after train wf109-train-1)
- Finding: merge train wf109-train-1 bounced T-P5-20 only because it sat above the culprit in the stack (its prefix never had a green full gate); T-P5-20 caused none of the failures. No code change needed: branch content unchanged from `1c8933765` (diff vs main: the task file, `packages/drt/test/effect.test.ts`, `packages/drt/test/effect-data-capture.test.ts`, `tests/test-tree-purity.test.ts`).
- Re-run (TMPDIR outside the repository): `npx vitest run packages/drt tests/test-tree-purity.test.ts` → exit 0, 23 files, 507 passed; `ls -d <worktree>/.tmp/drt-effect-* <primary>/.tmp/drt-effect-*` → 0.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-P5-20` → exit 0 (4 paths inside touches on main); tracker diff vs main → empty. Check-steps: none apply (no refusal code, TSIR, translator or Lean input change). Load 12–17.
- `pnpm check` exits 0 → deferred to §9 step 5 (merge train). The reviewer verdict `approved (train)` above stands unchanged (orchestrator finding: stays train: ready).
- Open: none. / Next: board the next merge train.
train: ready

### 2026-12-18T04:10Z · wf109-rev-T-P5-20 · review → review (approved (train), re-review after train wf109-train-1)
- Verdict: approved (train). Rebased onto main `43de18d15` (plan-only commits since `092552519`; no conflict). Branch content outside the task file unchanged from the previous review.
- Step 1 (diff): Deliverables met; Out of scope respected; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; `node scripts/check-plan.mjs --touches-diff T-P5-20` → exit 0 (4 paths inside touches on main). Deviations (implementer's reboard entry: status left `review`, repeated `train: ready`, no rebase) confirmed: the bounce was the stack position, not this diff.
- Step 2 (acceptance, TMPDIR=<scratchpad>/outside-tmp): `npx vitest run packages/drt/test/effect.test.ts packages/drt/test/effect-data-capture.test.ts tests/test-tree-purity.test.ts` → exit 0, 3 files, 84 passed; `drt-effect-*` under `<worktree>/.tmp`, `<primary>/.tmp` and the outside TMPDIR → 0 before and after. Mutation acceptance: Q5 below. `pnpm check` → merge train (§9.1).
- Step 3 (independent probes, new set, each restored, TMPDIR outside the repository):
  - Q2 file-less rule accepts any segments → killed (V3)
  - Q4 `known.has(text)` alias lookup dropped → killed (V2)
  - Q5 effect.test.ts scratch back to `mkdtempSync(path.join(root, ".tmp", "drt-effect-"))` → killed ("holds for every test-side .ts file")
  - Q6 data-capture scratch as `` mkdtempSync(`${root}/.tmp/drt-effect-data-`) `` → killed (same)
  - public-interface probe: throwaway `packages/drt/test/zz-rev2-probe.test.ts` with `const top = new URL("../../..", import.meta.url).pathname` and `` writeFileSync(`${top}/.tmp/x`) `` → flagged at line 3; `const here = import.meta.dirname` + `writeFileSync(join(here, "out.txt"))` → quiet. Deleted.
  - survivors (3), none blocking: Q1 `"."` segments kept in `literalSegments` (equivalent whenever a file path is given, which both walks always pass: `path.posix.normalize` drops `.`); Q3 `repositoryRootNames`' temp-rebinding regex reduced to `tmpdir` (equivalent on the V3 control, which rebinds through `tmpdir()`; only widens detection); Q7 `viaRoot`'s template-literal branch removed (survives alone and together with Q6: no test pins `` `${ROOT}/…` `` writes; the branch predates this task for REPO names). Nit for a future touch of the file: a template-literal write control in V1/V2.
- Step 4 (cheap gates): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (756 tasks valid, 28 warnings, stale trackers by design on a branch); touches-diff → exit 0. No generator output can change.
- Step 5 (pre-merge gate, rebased tree): `npx vitest run packages/drt` → exit 0, 22 files, 471 passed (TMPDIR in the worktree; again with TMPDIR outside the repository: 471 passed); `npx vitest run tests/test-tree-purity.test.ts` → exit 0, 36 passed. Check-steps: none (no refusal code, TSIR, translator or Lean input change). R4: no regenerated artifact listed. Load 9–16.
- Not a solo exception (test files only, no §7 (a)/(b), not an exit, normal priority).
- baseline-only: n/a (full gate by the train)
train: ready

### 2026-12-18T03:48Z · wf109-train-2 · review → done
- full gate: train wf109-train-2, pnpm check exit 0 on the stack top 7a6d1ff23 (detached, run-check: all steps passed); vitest 3 failed | 17305 passed, the 3 failures are the known-baseline KNOWN-FAILURE evaluate-decision.differential tests (baseline-only); no R4 (no carried task lists a regenerated artifact); main did not move during the gate (3de431481)
- Stack position 3 of 3 (T-P2-163 → T-P5-15 → T-P5-20), cherry-picked onto main 3de431481 without conflicts.
- Ticked "`pnpm check` exits 0" from this run. Merged by the train (--ff-only, PROTOCOL §9.1 step 4).
