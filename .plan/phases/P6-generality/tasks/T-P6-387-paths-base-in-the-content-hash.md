---
id: T-P6-387
title: "The content hash of a program with `paths` depends on where the checkout is"
phase: P6
lane: front
status: done
owner: obj-O2
claimed_at: 2026-12-29T00:20Z
size: S
priority: normal
depends_on: [T-P6-326]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/paths-base-in-the-content-hash.test.ts"
  - "packages/translate/test/recorded-tsir.test.ts"
  - "packages/translate/test/support/recorded-program.ts"
  - "tests/record-tsir.test.ts"
  - "packages/front/test/program-config.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-387 — The content hash of a program with `paths` depends on where the checkout is

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf198-impl-T-P6-363, from finding F1 of its review.

## Goal
The TSIR of one program is the same document in every checkout, its content hash included.

## Why
A tsconfig with `paths` makes TypeScript give the option `pathsBasePath`, an absolute path. `serializableOptions` (`packages/front/src/lower/module.ts`) leaves out `configFilePath` for that reason, but not this one, so `project.compilerOptions` and the `contentHash` over it differ between two checkouts. Measured with `packages/front/test/fixtures/project-outside-root/paths-import`. T-P6-363 writes a neutral path in its recordings and makes the hash again, so its tests do not see it; the program of a user does.

## Read first
- `packages/front/src/lower/module.ts`: `serializableOptions`
- `packages/translate/test/support/recorded-program.ts`: `inTexts`

## Instructions
1. Red first: extract the same program below two roots and compare the documents. Rows: `paths`, `baseUrl` if TypeScript still takes it, `rootDir`, `outDir`, `declarationDir`, `tsBuildInfoFile`, an option inherited by `extends`.
2. One rule for every option that holds an absolute path, not a second name in the list: below the root it is written relative to it. Say what an option outside the root becomes.
3. The recordings of T-P6-363 whose text changes are made again with `node scripts/record-tsir.mjs --all`.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/paths-base-in-the-content-hash.test.ts` → exit 0, red before the fix
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Absolute paths in the messages of a refused project.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T00:29Z · obj-O2 · ready for review
- Branch `tsl/T-P6-387-paths-in-the-options`, head 2b736d13b, on main 0360758ac.
- The rule: a text option whose value is an absolute path is written from the root, `.` for the root and `../out` for a place outside it. No list of names, but for the two that TypeScript does not resolve: `mapRoot` and `sourceRoot` stay as written, since `/src` in them is a place of whoever reads the source map. `configFilePath` stays left out: `project.tsconfig` says it, and to write it would change every content hash.
- **What stays:** a tsconfig that itself says an absolute path outside the root (`/opt/out`) gives another text in a copy at another depth. TypeScript hands over the resolved path only, so it looks like `../out`.
- The recordings no longer turn the options into a neutral text; they turn back only the messages. No committed recording is of a program with `paths`, so none is made again. A path of the machine in an option now makes the writer refuse, with a row.
- Rows: 14, over two copies at different depths, the whole document compared. 12 of the first 13 were red before the change; the `mapRoot` and `sourceRoot` row is a control.
- Mistakes tried by hand in `serializableOptions` and its two calls: 6 of 8 caught by the new file. Not caught there: writing `configFilePath` (I expect the goldens to show it, not tried), and the backslash replacement, which does nothing on Linux.
- Run: the new file and the four nearest, 732 rows; `compiler-options.test.ts` before the last edits; `gen-tsir-goldens --check`, 54 the same; `tsc` 0. Not run: whole suites, `compare-outputs` (it should show the options and the hash of zod, tempo and compare-versions, which have `paths`, and nothing else), `check-gate-readers` (ended by me while it waited for a slot; the new test reads only files that it writes).
- **Sharing between worktrees: no gain.** No store has the content hash or an option in its key: the test, suite, step and output records go by the content of files, the Lean answers by the text of the program and its modules. 4,000 of the kept Lean answers were read: none names a checkout.
- No spec change: EL-COMP-005 says only that `project` holds a snapshot of the options.

### 2026-12-29T00:42Z · obj-O2 · after the review of 2b736d13b by a7fb9eca0ca867727, head 75b807619
- **Names that are no place.** The review found `jsxImportSource`: `/opt/jsx` in it became a path. The new row asks TypeScript itself which text options it leaves as written, and found `jsxFactory`, `jsxFragmentFactory`, `reactNamespace` and `ignoreDeprecations` too. All stay as written; without any one of the seven names the row is red. It reads the options from TypeScript's own declarations, so a new one is seen.
- **A root reached through a link.** What a linked package says comes with its real path, so two checkouts of other names differed. The place is now taken from the root as given and from its real path, and the shorter way counts. A row with `extends` of a linked package, red without it.
- **Correction: `/opt/out` is a loss.** An absolute path outside the root that the tsconfig itself says was one text in every copy before this task, and now changes with the depth of the copy. The price for `../out`: TypeScript gives both alike.
- **Correction: what changes.** `compare-outputs --package front` over tempo, zod and compare-versions: each changes in `outDir` alone (and so in its hash), not in the base of `paths` as the first entry expected.
- **Not in the document, before and after:** options that are lists or objects (`paths`, `rootDirs`, `typeRoots`, `lib`). Two projects that differ only there have one snapshot of the options. The document is about the files the checker took with them, and those are in it; so this stays.
- Run: the new file 15 of 15; it and the five nearest 766 rows (before `locale`, which TypeScript does not hand on, left the list; the new file again after it); `record-tsir --check` 483 the same; 54 goldens the same; `tsc` 0; the reviewer's probe: all pairs of two copies the same but `/opt/out`.

### 2026-12-29T00:44Z · obj-O6 · review, approved
- Read: both commits of `tsl/T-P6-387-paths-in-the-options`, head 75b807619. The three points of the first reading are repaired, each with a row: names that are no place stay as written, a root reached through a link gives the same text, and `/opt/out` is called a loss.
- Run by the reviewer: the new file, `recorded-tsir`, `record-tsir` and `compiler-options`, 103 of 103 rows; `tsc` 0; a probe of its own over pairs of copies at two depths: all the same but `/opt/out`, and pairs of projects that differ in a place are told apart.
- Taken from the author, not run again: `record-tsir --check` (483 the same), the goldens (54 the same), `compare-outputs` for zod, tempo and compare-versions.
- Agreed: `paths`, `rootDirs` and `typeRoots` were never in the snapshot, and the files that they lead to are in the document.
- `pnpm check` exits 0: deferred to the sentinel (§9.2). Next: the gate, with `--task T-P6-387` if the branch is landed with others.
