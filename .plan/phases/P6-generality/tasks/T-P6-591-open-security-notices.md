---
id: T-P6-591
title: "The open security notices of our dependencies are closed in one change, and none of them reaches a user of ts-lean"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-29T00:59Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "pnpm-workspace.yaml"
  - "pnpm-lock.yaml"
  - "tools/tsgoparse/go.mod"
  - "tools/tsgoparse/go.sum"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-591 — The open security notices

> **Filed 2026-12-29T00:59Z under PROTOCOL §16** (O3) by obj-O7-rev-421, on the coordinator's order. Reviewer: a6787355dd8cca3ec.

## Goal

Every open Dependabot notice of the repository is closed by the smallest version that repairs it, with one change of
the lock file, and what we rely on in vitest still holds.

## Why

23 notices are open. Who needs each package (read with `pnpm why` and from the package files, not from the word
`runtime` in the notice):

| Package | Now | Closes at | Who needs it | Reaches a user of ts-lean? |
|---|---|---|---|---|
| vite (critical, high, medium, low) | 8.3.0 | 8.3.7 | vitest, as a peer | no: tests only |
| @vitest/mocker (medium) | 5.0.1 | 5.0.3 | vitest | no: tests only |
| source-map-js (high) | 1.2.1 | 1.2.2 | postcss, of vite | no: tests only |
| undici (high, medium) | 8.11.0 | 8.12.2 | `@effect/platform-node`, a peer of the gherkin tests | no: tests only |
| cross-spawn (critical, high) | 7.0.6 | 7.1.1 | execa, of Stryker; the faults are on Windows | no: mutation runs only |
| minimatch (medium) | 10.2.6 | 11.0.8 | Stryker | no: mutation runs only |
| qs (medium) | 6.15.1 | 6.16.1 | typed-rest-client, of Stryker | no: mutation runs only |
| klauspost/compress (high) | 1.20.0 | 1.20.2 | go.mod of the retired `tools/tsgoparse` | no: not in the binary |

The packages under `packages/` need only typescript, effect, fast-check and z3-solver. vitest stands under `dependencies`
of the root only through `@effect/vitest`; the root is private and nothing is published.

## Instructions

1. vitest 5.0.3 exact. vite 8.3.7 exact as a dev dependency of its own (it is a peer of vitest). An override in `pnpm.overrides`
   only where the package that needs it has no version with the repair (cross-spawn, minimatch, qs, undici as found).
2. Install from the npm registry with the usual lock file. No new install script is allowed to run.
3. List what we rely on in vitest and check each point against the notes of 5.0.2 and 5.0.3: the JSON report, the summary
   lines, our reporters, reuse of results, workers as processes, the sequencer, `vitest/node`.
4. minimatch 11 is a new major version beneath Stryker, and cross-spawn, qs change too: show that Stryker still loads,
   that its file patterns choose the same files, and that both patches still apply.
5. tools/tsgoparse: say what the committed binary contains. Only go.mod and go.sum change; the hash of the binary stays.
6. Every kept result ends with a changed lock file. Lands together with T-P6-589, so that this is paid once.

## Acceptance criteria

- [x] `pnpm audit` names none of the packages above, and each notice's range excludes the version in the lock file
- [x] The lock file changes only the packages named here and what they need; no package with an install script is new
- [x] The points of instruction 3 are listed in the handoff log with the test that shows each
- [x] Stryker loads and its patterns choose the same files before and after
- [x] The committed binary of tools/tsgoparse is unchanged
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T01:33Z · obj-O7-rev-421 · claimed → review
**Head:** d1d0c19fa on `tsl/T-P6-591` (two commits). Reviewer: a6787355dd8cca3ec. Lands together with T-P6-589.

**Changed:** `pnpm-lock.yaml`, `pnpm-workspace.yaml` (`overrides`), `tools/tsgoparse/go.mod` and `go.sum`. `package.json` is as it was.
- vitest 5.0.3, vite 8.3.7, undici 8.12.2, cross-spawn 7.1.1, minimatch 11.0.10, qs 6.16.1, source-map-js 1.2.2, compress 1.20.2.
- Two notices that GitHub does not list yet, found by `pnpm audit`: ws 8.21.3 (high, closes at 8.23.0; needed by `@effect/platform-node`, tests only), and minimatch 11.0.6 to 11.0.9 (low), so 11.0.10 and not 11.0.8.
- Overrides: minimatch and qs, because Stryker 10.3.0 (the last) still asks for the old ones; vitest and vite, as the exact pins. undici, cross-spawn, ws and source-map-js are in the range their user asks for, so the lock file holds them.
- **Another place than instruction 2 says.** The pins are in `pnpm-workspace.yaml`: the text of the root `package.json` is in the name of the recorded programs, so an edit there renames them. My first commit did that and `recorded-tsir-faults` was red.
- What came with them: rolldown 1.2.18, postcss 8.5.32, nanoid 3.3.20, `@oxc-project/types` 0.156.0, why-is-node-running 3.2.1; new is `@isaacs/nonrecursive-glob-match` 1.1.0 (of minimatch 11), taken at the smallest version, not the one published yesterday. No package asked for an install script.

**What we rely on in vitest.** I read the difference of the two builds (5.0.1, 5.0.3), not only the notes.
- JSON report, summary lines, counts: unchanged. `suite-record` 83, `load-flakes` 38, `run-check` 28, `run-check-known-failures` 31, `test-reuse-commands` 10.
- Workers as processes, `isolate: false`, projects, `groupOrder`: one change, the id of a pool is no longer given twice; nothing of ours reads it. `vitest-projects` 11, `check-pool` 7, `memory-scope` 27.
- Sequencer and `vitest/node`: `longest-first-order` 3, `blocking-calls-guard` 38, `test-record` 175.
- Reuse of results: `test-reuse` 56, `-answers` 1, `-changes` 21, `-during` 18, `step-record` 138, `declared-inputs` 26, `stress-lane` 45.
- **The module cache of T-P6-479** is what 5.0.3 changed: the imports of a cached module are looked up again, and the key generator is of one project. Tried on a joined tree with `tsl/T-P6-589-taken` (525311b3f): `test-reuse-modules` 19, `test-reuse` 71, `test-record` 180 and five others, all green. The time it saves was not measured again.
- `toMatchObject` is stricter about a matcher inside it. Of 2,597 calls 8 hold one; one of them names an object, in `builtins-lib`: 36 green. The search sees only a matcher written inside the call.
- vitest now removes its own temporary folder at the end.

**Stryker:** core, the runner and typed-rest-client load; both patches apply; `stryker-lean-skip` 17, `stryker-coverage-copy` 13. Its ignore and mutate patterns choose the same of 8,749 paths with minimatch 10.2.6 and 11.0.10. No mutation run was made (D-21).
**tools/tsgoparse:** the binary is unchanged (sha256 eb1ab694…). It is a build for macOS and its list of modules has no compress. No file pins its hash. The build script does not read this go.mod: it builds in the TypeScript checkout. go is not on this machine, so nothing was built; the two hashes are those of sum.golang.org.
**Also:** `record-tsir --check`: 483 recordings are what the front end gives; `recorded-tsir-faults` 12; two feature files 18; the type check exits 0; `--touches-diff` clean.

**To look at**
- 24 test files ran on the first commit, five of them again on the head. Between the two only the place of the pins differs; the installed versions are the same.
- Every kept result ends with this lock file. The sentinel installs with `--offline`: the packages are in the store of this machine.
- Not run: `pnpm check` (the sentinel, §9.2).

### 2026-12-29T01:38Z · obj-O2 · review → done (head d1d0c19fa)
- **Did:** read both commits, and checked them with programs of my own. No code changed by me.
- **Notices:** the 23 open ones, read from GitHub: the versions in the lock file are outside the range of each. `pnpm audit` names none.
- **Packages:** the 31 new entries of the lock file have the hash that the npm registry gives, none has an install script or is deprecated, and no entry that stayed has another hash. The youngest, minimatch 11.0.10, is of 2026-11-30. The two hashes in go.sum are those of sum.golang.org.
- **Pins in pnpm-workspace.yaml:** a frozen offline install of the head in an empty folder works with the store of this machine, and gives the pinned versions; both patches apply.
- **vitest 5.0.1 to 5.0.3:** compared the two builds by their lines. A matcher inside `toMatchObject` is exact now, a repeat that failed stays failed, and the module cache looks up its imports again and drops an entry that no longer resolves to the same file. Each of these can make a run red or slower, none makes a red one green.
- **minimatch 10.2.6 and 11.0.10:** 74 patterns (those in the Stryker settings and seven hard ones), 7,730 paths, relative and absolute, three settings: 162,579 matches, no difference.
- **Tree:** 285398b95fa5e24347c0805d31a81b1a5fc2088c
- **Commands:** vitest-projects, check-pool, suite-record, recorded-tsir-faults, stryker-lean-skip, stress-lane and drt arbitrary: 243 of 243. `tsc -p packages/tsconfig.json` 0.
- **Not run:** whole suites, `pnpm check`, a mutation run, the joined tree with T-P6-479 (the author ran it). The time that the module cache saves is not measured with 5.0.3.
- **Valid for:** one move, if `git range-diff` shows only "=".
- **Baseline-only:** none. **Regenerated artifacts:** none. **Flakes:** none seen.
- **Next:** the gate, together with T-P6-589. Every kept result ends with it.
