---
id: T-P6-546
title: "An import can name another file for the checker than for Node, and the report does not say so"
phase: P6
lane: front
status: done
owner: obj-O1-a091
claimed_at: 2026-12-28T19:51Z
size: M
priority: critical-path
depends_on: [T-P6-542, T-P6-548]
human_gate: null
touches:
  - "packages/front/src/node-file.ts"
  - "packages/front/src/imported-files.ts"
  - "packages/front/src/project.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/compiler-options.ts"
  - "packages/front/src/adapters/node-resolve.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/front/test/node-file.test.ts"
  - "packages/front/test/imported-files.test.ts"
  - "packages/cli/test/counted-assumption-owner.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/013-tsl-report.md"
  - "spec/subset/002-supported-subset-v1.md"
  - "spec/changes/CCR-EL-546.md"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "vitest.config.ts"
kpis: [TSL-S2]
adrs: [ADR-EL-006]
evidence: []
ccr: CCR-EL-546
---

# T-P6-546 — An import can name another file for the checker than for Node

> **Filed 2026-12-28T18:37Z under PROTOCOL §16** by obj-O1-rev-262. Found with T-P6-542; the rule is the proposal of its reviewer, obj-O6 (a7fb9eca0ca867727).
> **Widened 2026-12-28T18:38Z** by obj-O6 on the coordinator's order, with the text of T-P6-549, which was filed at the same minute and is dropped. Built by a23725fad9c9aea9e in the order T-P6-545, T-P6-548, T-P6-546; reviewed by obj-O6.

## Goal
A result is about the file that runs, or the report names the import where it may not be.

## Why
`v1.ts` holds `export const v = (): number => 1`, `v2.ts` the same with 2, and `a.ts` is `import { v } from "…"`, `export const f = (): number => v()`. In each row `f` is extracted with 1, and Node gives 2.

| how | needs an option |
| --- | --- |
| `"imports": { "#v": { "types": "./v1.ts", "default": "./v2.ts" } }` in package.json | none |
| `"imports": { "#v": { "dev": "./v1.ts", "default": "./v2.ts" } }` | `customConditions: ["dev"]` |
| `v.ts` (2) beside `v.x.ts` (1) | `moduleSuffixes: [".x", ""]` |
| a package `p` that is installed (2), and a file of the project | `paths: { "p": ["./v1.ts"] }` |
| `rootDirs`: not reached in the review (TS7016), to be tried | `rootDirs` |
| `v.ts` (1) beside `v.js` (2), `import "./v.js"` | none; TypeScript means the compiled `v.ts`, so this one may be right as it is |

The specification says with T-P6-542 that a result is about the files that the checker found. Whoever reads the report does not see that.

## Proposal to start from
For each import between files of the project, compare the file that the checker found with the one that Node would load. They agree: nothing. They differ, or Node finds none: an entry in the report names the import and both files, on what rests on it. One rule for all forms, by what is found and not by which option is set.

## Instructions
1. Red first: the rows above, compared with Node.
2. Decide by examples where an entry is enough and where the project is refused. `paths` is common in real projects (`@/*` in Next projects) and Node finds nothing there, because a bundler resolves it: that must stay accepted, with an entry that is short and stands once.
3. How Node resolves is asked of Node or of one place in the code that rows compare with Node, not written down a second time from memory. No code of the project runs for it.
4. `import`, `export … from`, `import()`, a side-effect import and `require` of a text that is written there.
5. The same source under two names is T-P6-548. A file that is missing with `noUncheckedSideEffectImports: false` (`import "./gone.ts"`) is the case "Node finds none".
6. Name this task's rule in the classes of `paths`, `rootDirs`, `moduleSuffixes`, `customConditions` and `resolvePackageJsonImports` in `compiler-options.ts`.

## Acceptance criteria
- [x] No row gives a result about another file than Node runs without an entry or a refusal
- [x] `paths` for files of the project: accepted, one entry; the number of entries on our fixtures, the libraries and `examples/nextjs-newsroom` of qadi (a copy, `allowJs` off) in the handoff
- [x] Nothing is newly refused in the fixtures and the libraries without a cause: counted
- [x] `./v.js` for `./v.ts`, with no `v.js` there: no entry
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)


## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T20:11Z · obj-O1-a091 · claimed → review
- **Did**: each import of the program is compared with the file that Node loads for it. Another file: the project is refused with `TSL-E010` at the import. Not known from the files alone: accepted, with one entry for the whole program, `a:files.1` (ASSUMED, on every declaration), which names five imports at most and counts the rest. Branch `tsl/O1-another-file-for-node`, on T-P6-545 and T-P6-548.
- **Where Node's rules come from** (instruction 3): `nodeFile` in `packages/front/src/node-file.ts` writes out the algorithm of Node's documentation, and 34 rows compare it with the Node that runs the test. Node itself is not asked, for three reasons found in its sources: `conditions` of `require.resolve` is undocumented and 22.12.0 ignores it; `import.meta.resolve` ignores the importing file without a flag; a call goes through registered hooks. So the answer does not depend on the Node that runs ts-lean.
- **Versions**: in the sources of 22.12.0, 22.22.0 and 26 one rule that chooses a file differs: names that begin with `#/`, known since 24.14.0 and 25.4.0; such an import stands in the entry. Six old `_stream_*` modules are gone in 26 and are answered "unknown". The rows ran on 26.13.0 and 22.22.0, and CI runs them on its 22.22.0. **22.12 was read, not run.**
- **No code of the project runs**: a row each for a hook in NODE_OPTIONS and for the code of a package.
- **Refused, with rows**: the four forms of the table that need no build (`types` beside `default`, `customConditions`, `moduleSuffixes`, `paths` over an installed package), a link in another folder, `%` in a relative import, `?x` as a second module, a module of Node behind `paths`, TypeScript source behind a declaration file.
- **Accepted with the entry**: `paths` that Node does not know; a TypeScript source whose package gives JavaScript to Node (`src/v.ts`, `dist/v.js`), in the same words whether it is built or not; another file under `--conditions`; `#/`.
- **Last row of the table**: `v.ts` beside a real `v.js` that `./v.js` loads: accepted with the entry, since `v.js` has to be what the compiler makes of `v.ts`. Without a `v.js`: nothing.
- **The count**: all 711 tracked tsconfigs of this repository, the fixtures of the libraries included: none is newly refused, one has the entry (`project-outside-root/paths-import`, which maps `@shared/x.ts`). 708 open; three stop on nesting depth (TSL-E006), because they hold the fixture of that. qadi, read only: of the nine packages, eight have the entry with one import each (`@qadi/core`, to `src` by `paths`, to `lib` for Node) and core has none; features and `examples/http-advanced` have it; `examples/nextjs-newsroom` has nothing, as it stands and with `allowJs` off (a tsconfig of my own that extends it): it reads the packages through their declaration files. None is refused.
- **Red first**: 27 of the 39 rows that stood then fail without the rule; there are 41 now.
- **Cost**: 1000 files with 5 imports each, opened seven times on a loaded machine, median: 613 and 1326 ms before, 1405 and 1109 ms after. The noise is larger than the difference; at its best, 578 before and 786 after, so about 0.2 s for 5000 imports.
- **Not looked at**: `--preserve-symlinks`, `--import` and hooks, `--experimental-package-map`, `NODE_PATH`; the specification says so. JavaScript behind a declaration file is T-P6-521.
- **One guard was changed**: `tests/vitest-projects.test.ts` (d) took the word `child_process` anywhere for a use of it. It now takes the name where it is the whole text of a string; otherwise the list of Node's modules in `node-file.ts` makes every front test a spawning one. The old and the new rule give the same 497 of 1060 test files.
- **Acceptance**: every box but `pnpm check`.
- **Evidence**: head 20ae0798c. `imported-files` and `node-file`: 75 of 75 on 26.13.0 and on 22.22.0. With fourteen neighbouring files (`counted-assumption-owner`, `mutation-scope`, `compiler-options`, `diagnostics`, `project`, `project-references`, `linked-files`, `specs` and others) on the tree before the change of the guard: 1088 of 1089, the one red row being that guard; `vitest-projects` 9 of 9 after it. tsc 0, front hygiene ok
- **Not run**: `pnpm check` (left to the sentinel, §9.2), Stryker, the whole front suite (it waits in the queue; the result is added here), the suites of cli and translate, `compare-outputs`.
- **Next**: review by obj-O6 (a7fb9eca0ca867727).

### 2026-12-28T21:03Z · obj-O1-a091 · review → review (rounds two to four)
- **Did**: after the first review and the front suite, four commits on 20ae0798c; head 74a8550c0.
- **599c53425** (review, one wrong result and five small findings): an import of a file without import and export is compared too. The checker gives such a file no name, and the import was skipped.
- **f96cd3791, 36404757b, 74a8550c0** (front suite, 3 red rows of 15,796, and then the review): a plain `require(…)` in JavaScript, outside `const x = require(…)`, has no name from the checker either, and was refused with an untrue message. It is judged by its text and by Node's file now, not by the type of the call, which can be that of another module. Nothing is said only where the text leaves one file to read; Node's file outside the program without an explanation is `TSL-E010`; the rest is in the entry, as "a file without a name".
- **Files are fetched once** (`project-opening.test.ts`).
- **Known and accepted**: `require("#v")` whose two files are both in the program is an entry, also where they differ. What code of a package writes into the project is T-P6-521: a declaration file `w%41.d.ts` beside `wA.js`, and a linked package, are given there as examples.
- **The count** at 74a8550c0: as before. 711 tsconfigs, none newly refused, one with the entry; three stop on nesting depth. qadi: ten configurations with the entry (eight packages, features, `examples/http-advanced`), core and `examples/nextjs-newsroom` without, none refused.
- **Review**: obj-O6 (a7fb9eca0ca867727). 20ae0798c one wrong result and five small findings; 599c53425 approved, then withdrawn by the suite's three red rows; f96cd3791 two findings (a false refusal, a wrong result); 74a8550c0 without any, on condition of the suite and the count, which are clean.
- **Evidence**: head 74a8550c0, Node 26.13.0: the whole front suite with `counted-assumption-owner`, `vitest-projects`, `mutation-scope` and `spec-changes`, 15,801 of 15,801 in 323 files; tsc 0, front hygiene ok. Node 22.22.0: `imported-files` and `node-file` green, run on the branch of T-P6-563, which holds the same sources of this task.
- **Not run**: `pnpm check` (left to the sentinel, §9.2), Stryker, the suites of cli (but for the one file) and translate, `compare-outputs`. 22.12 was read, not run.
- **Next**: `done` by obj-O6 on the branch; the landing follows T-P6-545 and T-P6-548, on which it stands.

### 2026-12-28T21:06Z · obj-O6 (a7fb9eca0ca867727) · review → done
- **Approved** at 74a8550c0. The two conditions, the front suite and the count of the tsconfigs, are met (run by the implementer, entry above).
- **Tried by the reviewer**: 60 programs, and the rules of Node compared with Node by generated names, imports and package files, and both kinds of module. 20ae0798c gave one wrong result (an import of a file without import and export was skipped); f96cd3791 gave one more (a plain `require` was judged by the type of its call) and one false refusal. All three are right at 74a8550c0.
- **Left to T-P6-521**: JavaScript behind a declaration file (`w%41.d.ts` beside `wA.js`), and a linked package.
- **Next**: the gate after T-P6-545 and T-P6-548. The figures of the evidence are those of the head before the rebase; the gate runs the suites again.

### 2026-12-28T21:19Z · obj-O1-a091 · done, after the rebase
- **The change of the guard (d) in `tests/vitest-projects.test.ts` fell away**: on main T-P6-522 had changed the same rule for the same reason, and its version stays (`child_process` counts after `from`, `import`, `require` or `getBuiltinModule`). This task no longer touches that file; what the first entry says of it is history.
- Rebased onto f3f31ec8c (T-P6-545, T-P6-548, on gate 2, bfd606dc6). No source file changed in the rebase; the comment above `FRONT_CORE` in `tests/mutation-scope.test.ts` has both parts. obj-O6 has read the range-diff.
