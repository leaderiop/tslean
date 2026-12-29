---
id: T-P6-626
title: "The DRT report names the files that Node runs as ES modules though the project says CommonJS"
phase: P6
lane: drt
status: claimed
owner: obj-O1
claimed_at: 2026-12-29T23:16Z
size: S
priority: critical-path
depends_on: [T-P6-609]
human_gate: null
touches:
  - "packages/drt/src/run.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/front/src/extract.ts"
  - "packages/tsir/src/goldens.ts"
  - "packages/cli/src/corpus.ts"
  - "packages/cli/src/pipeline/extract.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/drt/test/module-form.test.ts"
  - "packages/cli/test/drt-module-form.test.ts"
  - "vitest.config.ts"
  - "tests/translate-front-free-guard.test.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/changes/CCR-EL-626.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-626
---

# T-P6-626 — A pass of the comparison says which files ran in another module form

> **Filed 2026-12-29 under PROTOCOL §16** (O1) by obj-O1, on the coordinator's word, found while T-P6-609 was built.

## Goal
Where TypeScript takes a file for a CommonJS module and Node's type stripping runs it as an ES module, the DRT report names that file among its blind spots. A project without such a file gets no new sentence.

## Why
Node takes a `.ts` file with `import` or `export` for an ES module when no `package.json` states a type. The exports of an ES module cannot be written, those of a CommonJS module can. So the entry `a:unwritten` of T-P6-609, that nobody writes such an export, cannot be refuted by the comparison for these files, and a pass does not say so.

## Instructions
1. The kind that TypeScript gives a file comes from `packages/front/src/lower/file-kind.ts` (T-P6-609). The form in which Node runs it is what the runner loads (`packages/drt/src/tsrunner.ts`).
2. The report names the files concerned, not a general sentence in `BLIND_SPOTS`.
3. A file of kind `unknown` is named too.

## Acceptance criteria
- [x] A CommonJS project with `.ts` files: the report names each such file that the run loads, and no other one; red without the rule
- [x] An ES project, and a CommonJS file that Node runs as CommonJS (`.js` without `import` and `export`): nothing is added, and the committed DRT reports do not change
- [x] Merged reports of several shards name each file once
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
To run the file in the other form: T-P6-627.

## Handoff log

### 2026-12-30, obj-O1: for review
**What was built.** The front end says which files of the project TypeScript does not take for ES modules (`notEs`, from `fileKinds`), the golden manifest carries the list, and `ts-lean drt` gives it to the runner by real path. A hook in the worker (`registerHooks` of `node:module`) says in which form Node loaded each of them. The report has `ranAsEs` and one more blind spot, both only when there is such a file. The key stands in the manifest because `ts-lean drt` does not load the front end (T-P6-370).

**Borders**
- A Node before 22.15 has no `registerHooks`; there each listed file is named, loaded or not. This branch is not tested on such a Node.
- A manifest written before this task has no `notEs`, so a report from it says nothing of the form.
- `dist/` of a project is not looked at: the runner loads the sources.

**One row in a guard, please judge it.** `tests/translate-front-free-guard.test.ts` was red because `packages/cli/test/drt-module-form.test.ts` loads the front end. I added a row to `KEEP_FRONT` with the reason: the subject is the way of `notEs` from the front end to the report, and a recording does not hold that key. `packages/drt/test/module-form.test.ts` holds the runner and the report and needs no front end.

**Commands.** On e88bcaccb, or on the commit before it, from which it differs by that one row:
- `npx tsc -p packages/tsconfig.json`: no error
- the two new test files, with written-export and the guard above: 14 tests in 3 files, and 7 in `module-form`
- seven test files of `packages/drt` (tsrunner, run, worker-isolation, effect, stopped-worker, blind-spots, module-form): 392 tests
- the tests that read the manifest, and all guards: 25 files, 493 passed and 1 failed, which is the row above; that file was run again after it, green. The other 24 were not run again.
- `gen-tsir-goldens --check`: 54 goldens byte-identical, so the corpus manifest has no `notEs` and the committed reports get no new sentence; the reports themselves were not made again
- `record-tsir --check --jobs 4`: 505 recordings
- `gate.mjs --only static-steps` and `--only test-lists`: green
- planted mistakes: 19. 17 were killed at once or by the rows for them; `decode-type` and `real` survived the first round and are killed since the rows for a wrong list and for a root behind a link.
- **Whole suites: in the gate.**
