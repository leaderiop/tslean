# pnpm patches

Each patch here is registered in the root `package.json` under `pnpm.patchedDependencies`, pinned to one exact version.
`pnpm install --offline --frozen-lockfile` applies it (the lockfile records its hash).

## `@stryker-mutator__vitest-runner@10.1.1.patch` (T-P2-103, D-15 clause 13)

**What it changes.** `dist/src/stryker-setup.js`, the setup file the runner copies into every vitest test file of a dry
run. Before, each file's `afterAll` stored `ns.mutantCoverage`, the worker's whole coverage map, in that file's meta.
Without test isolation (vitest `isolate: false`) the global namespace outlives a test file, so:

- every file's meta held a copy of a map that grows with every file. Translate's dry run ran out of heap twice (T-P2-68).
  Front's single worker passed 14 GB (T-P2-102, Finding 1);
- the runner's merge (`readMutantCoverage`) added each earlier file's hit counts once more for every later file.

After the patch, `afterAll` takes only the coverage collected since the previous file and empties the map **in place**.
The instrumented modules capture the coverage object once per module (`stryCov_9fa48`), so a replaced object would not be
seen by a module that is already loaded.

The patch makes a second change, for mutant runs. A runtime-activated mutant (`mutantActivation: "runtime"`) is set in
each file's `beforeAll`. It was never cleared, so without isolation it stayed active while the next covering file was
collected. Code that a file runs at collection, such as a `describe` body that computes a translation, then ran
mutated in later files only. The result depended on file order. The comparison found one such status change, in
`type-decls.ts`: the mutant was Killed with isolation and Survived without it. The patch clears the mutant in a file-level
`afterAll`, so every file is collected unmutated, as with isolation.

With isolation both changes are no-ops: each file starts with a fresh namespace.

**What it allows.** No mutation run isolates test files (`ISOLATED_PACKAGES` in `stryker.config.vitest.mjs`).

**Rule: re-run the comparison on every Stryker bump.** The patch was accepted on identical mutant statuses, compared by
mutant key over one complete area per package at one commit ([coverage-copy-fix.md](../.reports/tsl/mutation-cost/coverage-copy-fix.md)).
When `@stryker-mutator/*` is bumped:

1. If the new runner already stores per-file coverage (the upstream fix landed), delete the patch and its registration.
2. Otherwise port the patch to the new version.
3. In both cases, re-run that comparison at the new version before merging the bump.

`tests/stryker-coverage-copy.test.ts` fails while the registered patch names a version other than the installed runner.

**Upstream.** No upstream issue or PR exists yet. Filing one is an action on a public repository, so it is left to the
owner. The issue text below is ready to file at <https://github.com/stryker-mutator/stryker-js/issues>. Add its link
here when it is filed.

> **vitest-runner: per-file `mutantCoverage` copy grows quadratically with `isolate: false`**
>
> `stryker-setup.js` sets `suite.meta.mutantCoverage = ns.mutantCoverage` in a file-level `afterAll`. With vitest
> `isolate: false`, `globalThis.__stryker__` survives across the test files of a worker. Every file's meta then holds
> the whole cumulative map: memory is O(files × coverage), and with 100+ files the worker runs out of heap. In addition,
> `readMutantCoverage` merges per-test hit counts once per file that carries them, so the counts are inflated.
> Proposed fix: store `{ static, perTest }` and then reset `ns.mutantCoverage.static = {}` and `.perTest = {}` in place.
> They must be reset in place because instrumented modules capture the coverage object in `stryCov_9fa48`.
> A second problem has the same cause. In a mutant run with runtime activation, `ns.activeMutant` set in `beforeAll` is
> never cleared, so it stays active while later files are collected. Clearing it in `afterAll` fixes that.

## `@stryker-mutator__core@10.1.1.patch` (T-P2-141, D-15 clause 13)

**What it changes.** How a dry run's mutant coverage gets from the test-runner child process to Stryker's parent
process. Unpatched, the child returns the whole dry-run result as one IPC message: `child-process-proxy-worker.js`
`serialize`s it with one `JSON.stringify`, and node's IPC channel stringifies that string again. A per-test coverage of
millions of (test, mutant) entries outgrows V8's limits on one string (536,870,888 characters in Node 26) and on the JSON
stringifier's buffer. The child then aborts with `FATAL ERROR: Zone Allocation failed - process out of memory` after a
complete dry run (T-P2-121's branch: 7,632 front tests passed, then the abort, twice).

After the patch, three files of `dist/src/test-runner/` differ:

- `dry-run-coverage-file.js` (new): `spillMutantCoverage` writes the coverage to a new temp file under `os.tmpdir()`,
  one JSON line per test (line 1: the static coverage and the number of tests), and returns `{ spilledTo: <file> }`.
  `readSpilledMutantCoverage` rebuilds the same object (same keys, same order), checks the test count, and removes the
  file and its directory;
- `child-process-test-runner-worker.js` (child side): a complete dry run's coverage is spilled before the result is
  returned to the IPC layer;
- `child-process-test-runner-proxy.js` (parent side): a complete dry run's spilled coverage is read back before any
  other part of Stryker sees the result.

No string grows with the coverage any more: the longest is one test's line. The parent gets the same object as before,
so no mutant's plan (kind, static flag, covering tests, test filter, hit limit) can change; the comparison that showed it
is in [`.reports/tsl/mutation-cost/README.md`](../.reports/tsl/mutation-cost/README.md) ("Dry-run coverage hand-over").
Mutant runs are unchanged (their results are small).

**Rule on every Stryker bump.** `tests/stryker-coverage-copy.test.ts` fails while the registered patch names a version
other than the installed core. If the new core no longer sends the coverage inside the IPC result, delete the patch and
its registration; otherwise port it, and re-run that comparison before merging the bump.

**Upstream.** Not filed (an action on a public repository, left to the owner). Ready text:

> **core: dry run with large per-test coverage crashes the test-runner child in `JSON.stringify`**
>
> The child process proxy sends the dry-run result as one JSON string. With `coverageAnalysis: "perTest"` and a large
> suite (millions of test/mutant pairs) the child aborts with "Zone Allocation failed - process out of memory" in
> `JsonStringify` after the dry run completes. Proposed fix: hand the coverage over out of band (a temp file with one
> line per test, read back by `ChildProcessTestRunnerProxy`), or send it in several messages.
