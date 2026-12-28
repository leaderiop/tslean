---
id: T-P6-542
title: "Every compiler option has a class: what it can do to types and values, and where that is handled"
phase: P6
lane: front
status: done
owner: obj-O1-rev-262
claimed_at: 2026-12-28T18:17Z
size: M
priority: critical-path
depends_on: [T-P6-541]
human_gate: null
touches:
  - "packages/front/src/compiler-options.ts"
  - "packages/front/src/project.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/test/compiler-options.test.ts"
  - "packages/front/test/project.test.ts"
  - "packages/front/test/program-config.test.ts"
  - "vitest.config.ts"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/subset/002-supported-subset-v1.md"
  - "spec/changes/CCR-EL-531.md"
kpis: [TSL-S2]
adrs: [ADR-EL-006]
evidence: []
ccr: CCR-EL-531
---

# T-P6-542 — Every compiler option has a class

> **Filed 2026-12-28T18:17Z under PROTOCOL §16** by obj-O1-rev-262, a slice of O1, on the coordinator's order, with T-P6-541.

## Goal
No option of the tsconfig can make a result false without somebody having looked at it.

## Why
`noCheck` was found by chance (T-P6-541), as `allowJs` and `@ts-nocheck` were before. The gate reads the options it was told about, one at a time; a new version of TypeScript can add another one, and nobody would know.

## Instructions
1. A table in the code with every option that the pinned TypeScript knows, each with its class: no effect on types or values; must have a certain value; changes what the program does and is modelled; refused. Where one is handled elsewhere, the table names the place.
2. An option without a class is refused by name. A test compares the table with the list of the pinned TypeScript, so that an update makes it red.
3. Look in particular at `skipLibCheck`, `skipDefaultLibCheck`, `noLib`, `lib`, `types`, `typeRoots`, `paths`, `customConditions`, `useDefineForClassFields`, `experimentalDecorators`, `erasableSyntaxOnly`, `isolatedModules`, `verbatimModuleSyntax`, `jsx`, `target`, `module`, `esModuleInterop`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`: each class is shown by a program, not by the name of the option.
4. Another false result gets a task of its own, and the coordinator is told at once.

## Acceptance criteria
- [x] The table holds every option of the pinned TypeScript and no other, a test
- [x] An option without a class refuses the project and is named, a row
- [x] For each option of instruction 3 a program that shows its class, or the place that holds it
- [x] Nothing is newly refused without a cause: counted over the fixture projects and the libraries
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T18:36Z · obj-O1-rev-262 · claimed → review, eb94d0d16
- `tsl/T-P6-542-option-classes`, three commits on 800df28ce of T-P6-541 (CCR-EL-531).
- **The table:** `OPTION_CLASSES` in `packages/front/src/compiler-options.ts`. A test compares it with the options of `compilerOptions.d.ts` and of `tsc --all` together. Once, by hand, all 739 JSON names of the compiler's binary were tried in a tsconfig: none outside those two lists is accepted.
- **Newly refused** (`TSL-E002`): `noLib`, `libReplacement`, and an option without a class. With a library of its own, a project had `s[0]!` of a text extracted and translated as a number.
- **Shown by programs:** 22 rows, and some 50 programs by hand, most of them also run in Node. A stale build info file hides no error from the loader.
- **By reading only:** the options about the compiler's own files and its printing, and `moduleSuffixes`, `rootDirs`, `customConditions`, `noResolve`, `stableTypeOrdering` have no row; the last five were tried by hand.
- **A limit that the specification now names:** an option such as `paths` or `moduleSuffixes` says which file an import means, and a result is about the files that the checker found. Node, started without the same rules, can load another file.
- **Found on the way, tasks of their own:** T-P6-543 (a constant read on an import cycle), T-P6-544 (a library method declared anew by the project). The class of `module` and `verbatimModuleSyntax` names T-P6-543.
- **Counted:** 697 tsconfigs in git, read as text without `extends`: none sets a refused option.
- **Run:** `compiler-options.test.ts` 28 of 28, `project`, `program-config` and `diagnostics` green; six hand mutants killed, one only after a row was changed; the four quick checks, three of them red at first (the test starts tsc: classified as spawning, given a limit; the new file added to the mutation scope).
- **Running:** the census of the libraries, then compare-outputs, both on this head, which holds T-P6-538 and T-P6-541 too. **Not run:** the other front tests.

### 2026-12-28T18:39Z · obj-O1-rev-262 · review, new head e400e06f2
- After the review of 9c03476f2 by obj-O6. **Newly refused too:** `noResolve` on and `noUncheckedSideEffectImports` off (`import "./w.ts"` is dropped or its absence is not reported, and what `w.ts` writes is not seen: `S` was extracted with 1, Node gives 2), and `preserveSymlinks` on.
- **Named as open in the table:** `disableSourceOfProjectReferenceRedirect` (T-P6-545) and the options that say which file an import means (T-P6-546). The entry above calls the second a limit that the specification names; the reviewer finds a sentence there not enough, hence the task. The link without the option is T-P6-548.
- **Counted:** none of the three is set in a tsconfig in git or in qadi, read as text.
- **Run:** `compiler-options.test.ts` and `program-config.test.ts` 59 of 59; two more hand mutants killed; the quick checks `source-readers`, `source-rows`, `guards`.
- The census and compare-outputs of the entry above were stopped and started again on this head, compare-outputs now against main ef60779d7, for the three tasks together; the front tests follow. **Not known yet:** the results of these, and the quick check `static-steps`.

### 2026-12-28T19:00Z · obj-O1-rev-262 · review → done
- Review: obj-O6 (a7fb9eca0ca867727) read and approved e400e06f2, and then 8f533114d by reading, without a run.
- Did since the last entry: `tests/mutation-scope.test.ts` pins the files of front-core and lacked `compiler-options.ts`; red on e400e06f2, found by a23725fad9c9aea9e, repaired. The four quick checks do not run that test.
- Tree: d68c4d6a15c73647d9b6c2ede66706fa866cd0fd, head f9603fe16 on main 30fe76b2e. Moved from 8f533114d on ef60779d7; `git range-diff` shows the eight commits of the stack (T-P6-538, 541, 542) as "=".
- Acceptance before the move, one run for the three tasks, `packages/` as in the final head apart from what main brought: `npx vitest run packages/front` on e400e06f2 → exit 0, 314 files, 15,549 tests; census of the libraries and its `--check` → exit 0, no recorded file changed; compare-outputs against ef60779d7 → 2 of 703 programs changed, only the text of `TSL-E007`, TSIR 0, Lean 0.
- Acceptance on the final head: tsc of the packages → exit 0; the changed test files, the front tests that main brought and four guard tests → 15 files, 798 tests, exit 0; the quick checks `source-readers`, `source-rows`, `guards`, `static-steps` → green. **Not repeated there:** the whole front suite, the census, compare-outputs. `pnpm check`: deferred to the sentinel (PROTOCOL §9.2).
- Flakes: none in these runs
- Deviations: `customConditions` of instruction 3 has no row: the table names the place that holds it, and it was tried by hand.
- Open: T-P6-543, T-P6-544, T-P6-545, T-P6-546, T-P6-548.
- Next: the gate, as one branch.
