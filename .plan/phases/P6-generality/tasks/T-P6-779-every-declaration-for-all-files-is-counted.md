---
id: T-P6-779
title: "Every way in which a project declares a name for all files is counted, so a package's type that comes from there is not taken for the package's word"
phase: P6
lane: front
status: done
owner: obj-O6
claimed_at: 2026-12-31T11:41Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/package-types.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/packages-alone.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/declared-for-all-files.test.ts"
  - "tests/import-layers.test.ts"
  - "tests/mutation-scope.test.ts"
  - "packages/front/test/missing-answers.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/fixtures/panic-visible-calls/**"
  - "vitest.config.ts"
  - "spec/components/005-tsir-v0.md"
  - ".plan/mutation-scope.json"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P6-779 — Every way in which a project declares a name for all files is counted

> **Filed 2026-12-31T11:41Z by obj-O6**, found while the rows of T-P6-537 were written; the coordinator orders that it lands before T-P6-537 and that nothing else is in it.

## Goal
A call of what a package gives back does not count as a call of the package's own method where the project says what type stands there, in one of three ways:
1. the project declares something for all files;
2. the packages do not lead to the same files without the project (a second program of the checker);
3. a declaration file of the project stands on the way from the import to the package.

Not covered, and stated: what a package writes in its own types is believed. That holds for one that says what is not so, for a type that it writes over `lib` or over an option such as `exactOptionalPropertyTypes`, and for its own conditions, between which `moduleResolution` chooses.

## Why
`PackageTypes.fillsIn` (T-P6-498) looks for `declare global`, `declare module "…"` and the declarations of a file that is no module. It does not count
`export as namespace Conf`. With a package that writes `export declare const asked: () => Conf.Held` the project says that the result has a method of the
package. The package hands out `Function` there, Node changes a constant of the project from 1 to 2, and the function that reads it is `extracted`.

## Read first
- `packages/front/src/lower/package-types.ts`, `fillsIn`; EL-COMP-005 "Packages (T-P6-498)"

## Instructions
1. Count `export as namespace`.
2. Look once at each other way in which a statement or a setting reaches all files: `declare module "x"` in a script, `/// <reference …>`, `declare global` in a module, `import x = …`, a `var` in a block of a script, JavaScript, `types`, `typeRoots` and `paths`. Count each that gives a wrong result; name here each that does not.
3. When unsure, it counts.
4. (Coordinator, 2026-12-31.) No list of settings: TypeScript will add others. The checker opens the packages a second time with nothing of the project but its imports of packages. Each file of a package must be in both programs, and each import must lead to the same files. A project file whose import the short form drops or changes ends in a refusal.
5. (Coordinator, 2026-12-31.) That a package imports what it does not declare in its manifest does not refuse. Many packages take the types of `node:fs` from an `@types/node` that they do not declare, and every program that uses them would be lost. That the file is the same in both programs is what counts.

6. (Coordinator, 2026-12-31.) Each step from the name at the call to the declaration stands in files of the package. A step through a source of the project (`.ts`) stays, since that is the code that runs; one through a declaration file of the project does not. A further way that main has open too becomes a task of its own, as long as this one makes nothing worse.

## Acceptance criteria
- [x] each way that is counted has a row that changes the state in Node and is refused, red before the change, and its pair without the declaration, which stays extracted: `npx vitest run packages/front/test/declared-for-all-files.test.ts` → exit 0
- [x] each way that was looked at stands in the handoff with what was seen
- [x] Hand-applied mutants of each changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- To count less than today: T-P6-537.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T11:41Z · obj-O6 · filed and claimed
- Branch `tsl/T-P6-779`, on main. The number and the matter are in no other task or branch.

### 2026-12-31T15:44Z · obj-O6 · claimed → review
- **Did**: whether the project has a say in what a package's name means is asked in three parts. (1) What the project declares for all files, `declaresForAll` in `package-types.ts`: `declare global`, `declare module "…"`, `export as namespace`, and whatever a file that is no module holds beyond expressions; a declaration file in no installed package counts as the project's. (2) Where an import leads, `packages-alone.ts`: the checker opens the packages a second time with nothing of the project but its imports of packages, `module`, `allowJs`, the names in `types` and the module that JSX imports. Each file of a package must be in both programs, and each import must lead to the same files, all of them of packages. If not, no method of a package is known, and the call refuses. (3) The way from an import to the package, `comesFromPackage` in `package-types.ts`: each step stands in a source of the project (`.ts`, which runs as it is written) up to a file of a package. One step through a declaration file of the project makes the call unknown (found by the reviewer). No setting is named that would refuse.
- **What was looked at**, with a package that writes its result by that name and hands out `Function`; Node changes the constant from 1 to 2 in each. On main's code 30 of the rows of this kind are `extracted`, and now all are refused. By kind:
  - in a file of the project: `export as namespace`; `import X = A.B` in a script; a `var` in a block of a script; `@typedef` and `@callback` in a JavaScript script;
  - a declaration file outside the root, by `/// <reference path>`, by `typeRoots` with `types`, by `typeRoots` with `/// <reference types>`;
  - a package that imports a file of the project: `paths`, a relative path, a linked package, a file under `node_modules` that the tsconfig names (two rows);
  - a setting that chooses among installed files: `paths` (six rows), `moduleSuffixes`, `customConditions`, `resolvePackageJsonExports`, `rootDirs` (two), `typeRoots` (two), `types` and a reference by a path; and `imports` in the manifest of the project (two).
- **Passed on by a declaration file of the project** (`export { made as asked } from "pkg"` beside a `shim.js` that says `export *`): 16 rows first, 14 of them `extracted` on main's code, now all refused: the reviewer's six forms (relative, outside `include`, import and export, two files, `paths`, the project's own name), another package, `export *` in the declaration file and behind one and two sources, `export { a }` behind a source, `import a = b.c`, a default export, `export =`. Refused on main already: a namespace, a type alias. Two more rows came for surviving mutants, refused too: a default export of a name in a namespace, and a file under `node_modules` that the tsconfig names.
- **What stays extracted**: 6 rows first, the same on main: a source of the project that passes a package's export on (five forms), and a declaration file that takes only a type from a package. Added for a mutant: `export *` from a package beside another name of a declaration file. `export * as all from "pkg"` in a source, then `all.asked`, is refused on main and here, so it is no loss and has no row.
- **On main's code, the first 82 rows**: 45 red, 37 green (the run had one more row, the namespace just named, red on main and here, since removed). The seven rows that came later (89 now) were not run on main's code.
- **Refused on main already** (5 rows): `declare module "x"` in a script, `declare module "pkg"` and `declare global` in a module, a reference to a file inside the root, `typeRoots` inside the root.
- **Corrected**: I told the coordinator first of nine ways, a loop at module level among them. That one is no wrong result: such a script refuses the state of the project already.
- **No wrong result, seen by a probe, no row**: JavaScript that stores into `globalThis` or `this` (TSL-E001), a `#name` import inside a package (looked up in its own manifest), `preserveSymlinks` (TSL-E002).
- **The short form of the second program**: a project import that it changes (`resolution-mode`) ends in a refusal, with a row and its pair. Found by the NodeNext row: a tsconfig drops `module` when it is a number, so the names are written.
- **Deviation, agreed by the coordinator**: a package that imports what its manifest does not declare is not refused. Many take the types of `node:fs` from an `@types/node` that they do not declare. The trust in packages stays: one that lies in its own types is believed. So are a type that a package writes over `lib` or `exactOptionalPropertyTypes`, and its own conditions, between which `moduleResolution` chooses (task file, Goal).
- **A lost answer** (the reviewer asked, a row found it): when the checker gave no answer to `symbolsAt` for the imports of a project file, each looked like one that leads nowhere, and none was compared; a program that must be refused was `extracted`. Now an import that leads nowhere has to lead nowhere in the second program too (1f8bfdb77). Two rows lose each answer to `aliasedSymbol`, `symbolsAt` and `declaringFilesAt`, by a panic and by no answer.
- **The panic sweep** (red in the hold of place 2 on 864624e0f): the fixture `panic-visible-calls/package` passes its package on and takes it from there, which reaches `passesOn`; three pairs joined `SWEEP`, nothing joined `UNREACHED`. Green here with `TMPDIR` inside the checkout (`tsl-O6-779/.tmp`). The reviewer had 2 red of 273 about `panic-exports-object`, a target that this task does not touch: without `TMPDIR`, so under /tmp, the same two are red on main b8ebe77c1 too; with it in the checkout 273 of 273 are green (his runs). The four pairs that are not listed belong to `panic-packages/rest`, which is copied without a package.json; T-P6-312 repairs that.
- **The price**: the second program costs about 90 ms of processor time on a program with a package (89 files; whole extraction 0.6 to 1.1 s with it, 0.4 to 0.9 s without), and 1.1 to 1.3 s of 30 to 33 s in the core package of qadi, where memory is 1,101 to 1,113 MiB against 1,039 to 1,072. It is opened at most once for a program, and only when a method of a package is asked for. Measured on cc78132be, before part 3, which opens no program. In how many recorded programs it is opened is not known: my counter loaded only in the parent process of `compare-outputs`, not in the workers that extract, and has no number.
- **Hand mutants**: For parts 1 and 2: 26 mutants at 14:32, before part 3 was written, 25 killed; `p-module` survived there and is killed now. For part 3: 14 mutants, 9 killed on 864624e0f; `c-own`, `c-unknown` and `c-star-named` survived there and are killed now by a row each. For the last fix: `a-lost` (the line taken back) and `a-installed-only`, both killed. The last five ran against the rows that should catch them, 5 of 5 killed by the expected value.
- **`p-module`** (the reviewer missed it in my messages): the check for `declare module "…"` is the only guard where a package has a module by its global name (`export as namespace Dep`) and the project takes it in by `/// <reference types="dep" />` and adds to it: no import leads there. Without the check the program is `extracted`; the new row in `WAYS` says `refused`.
- **Redundant, not killed** (the reviewer agrees, by reading): `c-alias`: what is no alias has its declaration outside the four forms in `STEPS`, or is `export default <expression>`; `specifierOf` says "unknown" for both, so the answer is `false` before `aliasedSymbol` is asked. `c-step-source`: a later step gets to another file only through a specifier, and `passesOn` refuses a declaration file there, behind `export *` too; the first symbol can stand in one without a specifier only as a global (`export as namespace`), which is not in `STEPS`.
- **Lost declarations**, `compare-outputs` on the final source: none. b6776cd3a against main f38b8848a: "1 of 788 programs changed (outcome 1, TSIR 1, Lean 0); 0 new, 0 gone", all 788 run on both sides, none from the store. The one is the fixture `panic-visible-calls`, whose input this task extends; it is run there without its package, and is ill-typed on both sides. Before, 864624e0f against b8ebe77c1: 0 of 786 changed. In the core package of qadi (384 files) 115 of 995 declarations are extracted with and without the second program (measured on cc78132be, before part 3).
- **Commands**, each through `scripts/low.mjs`: `declared-for-all-files` 89 of 89 with the last row. On 1f8bfdb77 in one run: 52 test files that keep a list or judge the sources, 4308 tests, all four `lower-panic*` among them; `gate.mjs --only static-steps` and `--only source-readers` green; `check-gate-readers --any --since 0` ok. On b6776cd3a (the same patches on main f38b8848a): `record-tsir --check`, 590 recordings are what the front end gives.
- The search for older tests: `git grep -lE 'PackageTypes|package-types|declare global|declare module|export as namespace|typeRoots|reference (path|types)|[^.]paths: \{|TSL-E244|does not show|installed package' -- 'packages/*.test.ts' 'tests/*.test.ts'`.
- **Not run**: the older test files, by me: the hold of place 1 runs the whole suites on 1f8bfdb77 joined with main f38b8848a (95f2d03cd, the same tree as b6776cd3a). `pnpm check`: not run.
- **Baseline-only**: no. **Regenerated artifacts**: none.
- **Next**: `done` by a868d9042a7000864 (the first reviewer, a16a6959638695214, passed the code at 864624e0f and can no longer be reached), landing at place 1; then T-P6-537 on top, which counts less where no package can mean the name.

### 2026-12-31T15:47Z · obj-O1-rev-430 · review → done
- **Approved:** 64e4a6ee3. The source is that of b6776cd3a; after it came one test row and the entry above.
- **Read:** the whole difference to main, and each later commit by its difference. The nine patches are the same before and after the rebase (`git range-diff`).
- **Missed by me:** the lost answer to `symbolsAt`, which I had read over in 864624e0f. The author found it when I asked for a refusal at each missing answer. My reason why `p-module` would be redundant was wrong too; the row shows it.
- **By me on 64e4a6ee3:** `declared-for-all-files` 89 of 89. **On 1f8bfdb77** (the same patches on b8ebe77c1): `missing-answers` 58, `values-of-a-package` 203, `lower-panic-fixtures` 273 with TMPDIR in the checkout; with the last fix taken back, "a lost answer lets nothing through" is red. **On 864624e0f:** `import-layers` 34, `mutation-scope` 4.
- **`lower-panic-fixtures` under /tmp** has 2 red tests, and the same two on b8ebe77c1 without this change. No objection here; T-P6-312 repairs it.
- **Looked at, no task of its own:** a `.ts` that gives an export another name than the `.js` beside it, which Node loads, stays `extracted`, on main too. The entry `a:files.1` says that the `.js` has to be what the compiler makes of the `.ts` (T-P6-546).
- **By the author, read by me in the output files:** the mutants, `compare-outputs` (1 of 788, the fixture that this task extends) and `record-tsir --check` (590). The two redundant mutants I judged by reading, not by a run.
- **Open when I write this:** the whole suites on the joined head at place 1, among them the older test files, which nobody has run on this source by name. The landing merges only when they are green.
