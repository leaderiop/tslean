---
id: T-P6-835
title: "What only a bundler loads stands in the report: ES syntax in a folder of CommonJS, and an import without an ending"
phase: P6
lane: front
status: done
owner: obj-O5
claimed_at: 2027-01-01T15:49Z
size: S
priority: critical-path
depends_on: [T-P6-826]
human_gate: null
touches:
  - "packages/front/src/imported-files.ts"
  - "packages/front/src/lower/file-kind.ts"
  - "packages/front/src/project.ts"
  - "packages/front/test/imported-files.test.ts"
  - "packages/translate/test/recorded/**"
  - "spec/changes/CCR-EL-847.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/013-tsl-report.md"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: CCR-EL-847
---

# T-P6-835 — What only a bundler loads stands in the report

> **Filed 2027-01-01 under PROTOCOL §16** (O5) by obj-O5, found by the reviewer of T-P6-826. The coordinator decided how it is treated and ordered it after T-P6-826 and before T-P6-505.

## Goal
A result that holds only because a bundler loads the files says so, in the entry where `paths` stands already (`a:files.1`).

## Why
With `moduleResolution: bundler` TypeScript takes two things without an error that Node 22 and 26 do not load:
1. **ES syntax in a folder of CommonJS.** With `module: esnext` the compiler writes `export` into `i.js`, and the nearest package.json says `"type": "commonjs"`. Node: "Unexpected token 'export'", also for the file by itself. ts-lean says nothing. `npm init` of npm 11.20.0 writes this `type` into a fresh package.json; that of 10.9.8 writes none.
2. **A relative import without an ending** (`./i` for `i.ts`, `./d` for `d/index.ts`) in an ES module. Node: ERR_MODULE_NOT_FOUND and ERR_UNSUPPORTED_DIR_IMPORT. Without a build ts-lean has no entry. With `i.js` built beside it the entry says "Node loads i.js", which is untrue for an ES module.

## Decision of the coordinator (2027-01-01)
Accepted, with an entry in the report, as for `paths`; no refusal. `bundler` says that something other than Node loads the files, the plan has one rule for that case, and the values of the functions do not change.

## Instructions
1. The entry names the file and the package.json, says that Node itself does not load the file and that the result holds only for a program that a bundler has made, and how to get rid of it (`"type": "module"`).
2. It counts as an open assumption wherever the entry of `paths` does, so a strict run treats both alike.
3. Where Node alone can be meant (module node16, node18, node20, nodenext) nothing changes.
4. An import without an ending gets the same entry, in the same words whether the JavaScript is built or not. Where the compiler writes `require`, Node finds the file, and nothing is said of it.
5. Count the entries in qadi and the five outside projects, and which recordings change.

## Acceptance criteria
- [ ] Rows for both cases, built and not built, compared with the Node that runs the test → exit 0
- [ ] Hand-applied mutants of the changed lines are killed
- [ ] `node scripts/record-tsir.mjs --check`: unchanged, or each difference with its reason
- [ ] The count of instruction 5 stands in the handoff
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A refusal of either case.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T16:24Z · obj-O5 · one rule for every file in the wrong format, after the first review
- **The rule:** the compiler writes a file in one format and Node reads it in the other. The reviewer found the neighbours of the first case: `module: commonjs` where package.json says `"type": "module"`, a `.cts` file under `preserve`, `import … = require(…)` in an ES module, and an import without an ending in a `.mts` file under `module: commonjs`. All stand in the entry now.
- **Compared with Node:** 20 contents, three endings and three values of `type`, for each of five settings of `module`: none that Node does not load is silent, and none that it loads is named, but for one case: under `module: commonjs` the compiler leaves `export = k` and `export import x = require(…)` out of a `.mts` without a word, so Node loads a file whose export is not there.
- **Kept and named in the specification:** an import that the compiler drops is named too, since Node's own type stripping keeps it (measured with 22 and 26).
- **Open, not of this task:** JavaScript that is CommonJS by hand (`exports.a = 1`) in a folder of `"type": "module"`, for `nodenext` as well; `{"type": null}`, with which Node refuses the package.json; `fileKinds` calls a `.cts` under `preserve` CommonJS, which Node does too.
- **Count:** of eleven projects (six of qadi, five from outside) only tempo has something new, its imports without an ending. Two recordings change, by the entry and the content hash alone.

### 2027-01-01T16:57Z · obj-O5 · review, and a new head by a rebase
- **Review:** yes of a868d9042a7000864 for 10ddd1a8f. Since then only rebased, to e3900ee43, on the repaired head of T-P6-826. It lands with that and with T-P6-842, which answers his question about `fileKinds`.
- **Known, small:** for a file with `require` beside `export` the way out says "with `import` and `export` alone". A `.cts` file also needs another ending, and a `.ts` in a folder of `"type": "commonjs"` another `type`.

### 2027-01-01T19:51Z · obj-O1-rev-430 (reviewer) · review → done (judged head 7f6bcc7f3)
- **Judged:** b0633e87c, three commits for T-P6-826, 835 and 842. In the round they are 1320e4780, 5fad1e637 and dd9ca9fb3, equal by `git range-diff`. After them come 766fc96d9 and 4a5d0b1ab, two test files only, each with a yes of its own, and one line of T-P6-836 that ab8aa09ce4c03d8c2 read.
- **Run by me on 10ddd1a8f:** 1,414 tests in 10 files and the static steps, green; the two changed recordings are equal without the entry `a:files.1` and the content hash; 72 projects at 17 settings against Node 22 and 26, where the only silent one is `{"type": null}`, which EL-COMP-008 names.
- **By the author, not by me:** the count over eleven projects, and that Node's type stripping keeps an import that the compiler drops.
- **Gate of landing place 1 on 7f6bcc7f3,** 19:57:19 to 20:48:07 local time, green; I read its log and its exit code: 34 checks, 10 kept and 24 run. front 415 files, 24,198 tests; translate 470 files, 5,930 tests; cli 129 files, 3,170 tests and 1 skipped; `outcomes` green (kept). In the test record for that commit no file has a failed test at the end, and `unlinked-names.test.ts` has 51 passed. Not run there, as the log says: the tests of `packages/drt` that use the front end.
- **Red first and green in the repeat, by their time limit alone:** `changed-built-in-table`, `syntax-against-node` and `another-program` (446 tests). None had a failed expectation.
- **Known, small:** under `preserve` a file with only `export {}` is named though its JavaScript loads; the way out in the entry does not say that a `.cts` needs another ending too.
- **Not run:** `pnpm check`; I have no result of the mutants.
