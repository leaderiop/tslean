---
id: T-P6-570
title: "Two runs over the same tree give two answers: which files belong to the program depends on the order in which TypeScript loads them"
phase: P6
lane: front
status: claimed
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
- [ ] Ten runs over `packages/cli` give the same outcomes, byte for byte, and a row holds a small project where a file is reached both ways.
- [ ] The small program above is refused.
- [ ] Each changed recording, golden and census number has a cause.
- [ ] Hand-applied mutants of each new branch are killed.
- [ ] Step 89 green for both libraries.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
