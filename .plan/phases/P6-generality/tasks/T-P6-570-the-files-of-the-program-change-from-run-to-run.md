---
id: T-P6-570
title: "Two runs over the same tree give two answers: which files belong to the program depends on the order in which TypeScript loads them"
phase: P6
lane: front
status: done
owner: obj-O1-a091
claimed_at: 2026-12-28T21:55Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/project.ts"
  - "packages/front/test/files-of-the-program.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/subset/002-supported-subset-v1.md"
  - "spec/changes/CCR-EL-570.md"
  - "vitest.config.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-570 — The files of the program change from run to run

> **Filed 2026-12-28 under PROTOCOL §16** by obj-O1, for O1 (no false result). Found while he compared two trees for T-P6-559: the totals did not agree with themselves.

## Goal
Which files belong to the program is decided by the project alone, so that each run over the same tree gives the same answer, and a linked package of the same workspace is read and not taken for foreign code.

## Why
`withProject` (`packages/front/src/project.ts`, two places) leaves out each file for which TypeScript says `isFromExternalLibrary`. TypeScript 7.0.2 loads files side by side, and that mark depends on which import came first when a file is reached both by a package name and by a path.

- TypeScript alone, 12 openings of `packages/cli/tsconfig.json` on an unchanged tree: always 824 files, and 425 to 564 of them marked as external. 139 files change their mark: 130 of `packages/translate/src`, 9 of `packages/drt/src`.
- The front end, 5 runs over the same: 2508, 4033, 2508, 4065, 2508 declarations. The result of 6 declarations differs between runs, 4 of them between `extracted` and `refused`: `cutShortWarning` and `pendingWarning` in `packages/drt/src/run.ts`, `headerLine` and `tagTerm` in `packages/translate/src`.
- What is left out is not judged, and what it writes is not seen. A small program, the same in 25 runs of 25: `app/a.ts` imports a linked package `pkg` by its name, `pkg/index.ts` (`node_modules/pkg` is a link to `packages/pkg`) writes the state of `state/s.ts`. Node reads 2, and `read` is extracted with 1. The entry `a:unwritten.S.1` says that no code outside the program writes it, but the file is in the repository and the project has it open. When a second file of the program names the same file by its path, `read` is refused.

No published figure of the 703 programs is known to be touched; count it, see below. The totals of our own packages in the handoffs of earlier tasks can be.

## Instructions
1. Do not ask that mark. A file belongs to the program unless its own path, with links followed, has a `node_modules` part, or it is a file of TypeScript's library. Both places in `project.ts` ask one function. Look at `uncheckedJavaScriptErrors` too: a JavaScript file of a linked package.
2. The loader asks for no diagnostics of a package, so say what happens to a type error in a linked package: it is a file of the program now, and its errors count.
3. Look for other answers of TypeScript that can depend on the order of loading: the order of `getSourceFileNames`, of the declarations of a merged symbol, of the members of a union. Sort, or show that nothing depends on it.
4. T-P6-546 (which file Node loads) and T-P6-538 (JavaScript files) touch the same question: read them first.

## Measure
- `scripts/compare-outputs.mjs`, qadi, tempo, zod and our own packages before and after, each change with its cause; the front end's time on `packages/cli`, which then always has the greater number of files.

## Acceptance criteria
- [x] Ten runs over `packages/cli` give the same outcomes, byte for byte, and a row holds a small project where a file is reached both ways.
- [x] The small program above is refused.
- [x] Each changed recording, golden and census number has a cause.
- [x] Hand-applied mutants of each new branch are killed.
- [ ] Step 89 green for both libraries. (left to the gate: the front end gives the same for all 703 programs, so the Lean of both libraries is the same)
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log

### 2026-12-28T23:53Z · obj-O1-a091 · claimed → review
- **Ready at `34a7fe4f5`** on `tsl/O1-files-of-the-program`, two commits on `51c8ed2cf` (T-P6-546 and T-P6-563, so it lands after them). Reviewer: a7fb9eca0ca867727.
- **What decides now:** `ownFiles` in `project.ts`, for `withProject` and `uncheckedJavaScriptErrors`: a file belongs unless its real path has a `node_modules` below the root, it is TypeScript's library, or it is a declaration file outside the root. What the `tsconfig.json` names always belongs. TypeScript's mark is asked nowhere else.
- **Decisions to look at:**
  1. Type errors of a linked package count (`TSL-E001`), and its JavaScript file with `// @ts-check` is read.
  2. Sources of a linked package outside the root: `TSL-E005`. Before, they were left out without a word.
  3. A declaration file outside the root is a package's, reached by a name or by a path. By a path it was `TSL-E005`; its types can be used now, uses of its values are refused.
  4. A real (not linked) file in `node_modules` that is reached by a relative path was the project's and is foreign now.
- **Same answer each time:** `packages/cli` of one unchanged tree, old code: 5 runs, 4 results (2,509 to 4,051 declarations; 6 outcomes change). New code: 10 runs, 1 result (7,622 declarations, 1,083 extracted).
- **Which others were unstable:** none of the fixtures and libraries, tempo and zod among them.
  - TypeScript alone, 704 programs, 6 openings each with 1 to all processors: no mark changes.
  - The new front end, 703 programs, 3 runs each (`shared-types` 4): one result each.
  - qadi, 84 configurations: the mark changes in 49, only for files in `node_modules`; the front end over 13 of its projects, 3 runs each, old and new: one result, the same.
  - Our own: `packages/cli` only. `front`, `drt`, `translate` and `smt` always left out 39 or 40 files.
- **Before and after:** all 703 programs give the same program, outcomes, findings and reliances with both codes over the same tree. The translator sees nothing else, so no recording, golden or census number moves.
- **Cost of the files that are read now** (one run, load 40 to 80, so times are rough). Declarations: `cli` up to 4,051 → 7,622 (58 to 111 s → 100 to 140 s); `front` 20,075 → 20,893 (2,149 s → 1,966 s); `drt` 5,123 → 5,953 (57 → 71 s); `smt` 3,027 → 3,862 (46 → 60 s); `tsir` 1,711 both. `translate` gives none before or after: its own fixture `expression-chain-depth/loader` is refused with `TSL-E006`.
- **What else depends on order:** `getSourceFileNames` (`project.ts`, `origin.ts`, `project-references.ts`, `tsapi.ts`), the first declaration of a merged name (`origin.ts`, `tsapi.ts`, `adapters/effect.ts`, `lower/module-init.ts`), the members of a union (`types/substitution.ts`, `lower/module.ts`). In all openings above the files, their order, the errors and every other mark were the same; only this one mark changed. That is measured, not proven, and nothing sorts them.
- **Pinned totals:** no tracked report was taken from an unstable run. Figures in texts that can be: T-P6-521 ("25 of the 260 extracted declarations of `packages/cli` and `packages/drt`", 1,125 declarations, 248 → 273). T-P6-543 named all packages as root files, so its 730 of 6,025 stands.
- **Acceptance:** `npx vitest run packages/front/test/files-of-the-program.test.ts`: 16 of 16, at least 10 red with the old code. 104 front test files that name links, references, `node_modules` or declaration files: 6,602 of 6,602. 9 hand mutants, all killed (one only after a row was added). `tsc`, front hygiene, `spec-changes --check`: exit 0.
- **Not run:** the whole front and cli suites, step 89, the qadi census (step 71), `compare-outputs.mjs`, and `packages/tsconfig.json` (all packages at once) for the before and after.
- **Limit:** a real file of `node_modules` that writes the project's state through a relative import is still not seen, as for every installed package.

### 2026-12-29T00:07Z · obj-O1-a091 · repaired after the first review, still review
- **Head `d8a91c36c`**, one commit on `34a7fe4f5`. The reviewer found a false result that `34a7fe4f5` brought in: a link of the project into `node_modules` (`app/vendor` to `../node_modules/pkg`) was left out, so `read` was extracted with 1 where Node gives 2. The front end before this task refused it.
- **The rule now:** a file is installed only when the path that the program has for it and its real path both have a `node_modules` below the root (TYPE-IN-1e, EL-COMP-008).
- **Four new rows:** the linked folder and one linked file (both red before), a root that is itself a link in `node_modules`, and one with a package linked in it. For a linked package of the workspace the row that decides is "holds a linked package that is reached through its link by a path": red when the own path alone is asked. By a name TypeScript already gives the real path.
- **Correction of decision 4 above:** a real file of `node_modules` that is reached by a relative path was left out before this task too. Nothing changes there; I had written it without trying it.
- **Again on this head:** old and new front end over the same tree, 703 programs: no difference. `packages/cli`, 3 runs: one result, the same as that of the ten runs above. 20 of 20 rows; 8 hand mutants of `ownFiles` as it is now, all killed. `tsc`, front hygiene, `spec-changes --check`: exit 0.
- **Not run again:** the 104 front test files, qadi, and the costs of our other packages. Not run at all: what the entry above names.
- **Found on the way:** when the root of the repository is itself a link, a package linked in it is refused with `TSL-E005`, "outside the repository root", although it lies inside, since TypeScript gives it its real path; `TSL-E009` stands beside it where a file is reached by both. It is refused aloud, so it stays, with a row.

### 2026-12-29T00:07Z · obj-O6 · review → done
- **Approved at `d8a91c36c`** on `tsl/O1-files-of-the-program` (three commits on `51c8ed2cf`).
- **Found on 34a7fe4f5, repaired:** a link of the project that points into `node_modules` (`app/vendor` to `../node_modules/pkg`) was no longer read. Node gives 2, the old front end refused `read`, the new one extracted it with 1. A file is foreign now only when the path that the program has and the real one both have a `node_modules`.
- **Run by me:** 17 small programs on the repaired tree, against Node's value, with the files of the program, the errors of the project and the outcomes. A linked package by its name, by a path through its link, and through a second link in a package: refused, where the old front end gave 1. The linked folder: refused. The linked file: TSL-E010 and TSL-E001.
- **Not run by me:** the test file, the mutants, step 89, `compare-outputs`. The figures of the 703 programs and of `packages/cli` are the author's.
- **Limit, as before this task:** a file installed for real that writes the project's state through a relative import is not seen, by a name and by a path. Tried with `maxNodeModuleJsDepth: 1`: Node 2, `read` extracted with 1, before and after. The entry `a:unwritten` says that no code outside the program writes it.
