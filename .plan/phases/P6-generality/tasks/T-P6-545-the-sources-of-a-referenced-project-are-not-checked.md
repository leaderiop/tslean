---
id: T-P6-545
title: "The checker reports nothing in the sources of a referenced project, and they are extracted"
phase: P6
lane: front
status: done
owner: obj-O1-a091
claimed_at: 2026-12-28T18:42Z
size: M
priority: critical-path
depends_on: [T-P6-541, T-P6-542]
human_gate: null
touches:
  - "packages/front/src/project.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/compiler-options.ts"
  - "packages/front/test/project-references.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/subset/002-supported-subset-v1.md"
  - "packages/front/src/project-references.ts"
  - "packages/front/src/lower/module.ts"
  - "tests/mutation-scope.test.ts"
  - ".plan/mutation-scope.json"
  - "spec/changes/CCR-EL-542.md"
kpis: [TSL-S2]
adrs: [ADR-EL-006]
evidence: []
ccr: CCR-EL-542
---

# T-P6-545 — The sources of a referenced project are not checked

> **Filed 2026-12-28T18:37Z under PROTOCOL §16** by obj-O1-rev-262. Found by obj-O6 (a7fb9eca0ca867727) in the review of T-P6-542.
> **Widened 2026-12-28T18:38Z** by obj-O6 on the coordinator's order, with the text of T-P6-547, which was filed at the same minute and is dropped. Built by a23725fad9c9aea9e in the order T-P6-545, T-P6-548, T-P6-546; reviewed by obj-O6.

> **Decided 2026-12-28T18:42Z by the coordinator**, on a proposal of the implementer: the repair is not to open the referenced project beside the user's one. The program that is checked must be the program that is extracted. With `noUncheckedIndexedAccess` on outside and off inside, `(xs: readonly number[]): number => xs[0]` has no error for the inner project and is ill-typed in the program that we read. So the project is opened without its `references`, through a configuration in memory that extends the user's one, and that program is both checked and extracted. Instructions 2 to 4 and the second and third criterion are read in this sense: no import may mean another file than with the references, the options and the list of files are compared with the user's own project, TS6059 and TS6307 are left out only where the configuration in memory caused them, and a package that is not built is named together with `tsc -b`.

## Goal
No declaration is extracted from a source file that the checker did not check, whichever project the file belongs to.

## Why
```ts
// a.ts
import { n } from "./sub/b.ts"
export const f = (): number => n
// sub/b.ts
export const n: number = "x" as string
```
`tsconfig.json` has `"files": ["a.ts"]` and `"references": [{ "path": "./sub" }]`; `sub/tsconfig.json` is `composite` and `strict`. There is no diagnostic, `n` and `f` are extracted as numbers, and Node gives `"x"`. Without `references` the same files are refused with TS2322.

The TypeScript server puts the source of a referenced project in the place of its declaration file and reports nothing in such a file, because its own project is meant to do that. The loader never asks that project. (Read from the behaviour, not from the source of the server.)

Seen with the same outcome:

| the referenced project | the file | today |
| --- | --- | --- |
| `strict: true` | `n: number = "x" as string` | extracted, Node gives `"x"` |
| `noCheck: true` | the same | extracted, so T-P6-541 is passed by |
| `strict: false` | `(s: string \| null): number => s.length`, called with `null` | extracted, Node throws |
| `allowJs` | a `.js` file under `// @ts-check` with a wrong JSDoc type | extracted, Node gives `"x"` |

It makes no difference whether `include` of the outer project names the file too. With `disableSourceOfProjectReferenceRedirect` the outer project is refused (TS6305, nothing is built).

## Instructions
1. Red first: the four rows, and one with a reference of a reference.
2. **The repair is the real one** (coordinator): open each referenced project from which the program holds a source, and require of it what is required of the project itself: the strict family, the other options (T-P6-541, T-P6-542), the JavaScript rule, `@ts-nocheck`, and its error diagnostics. A diagnostic is located in the file of the referenced project.
3. Refuse the whole project only where a referenced project cannot be opened, or where a source of the program is reported by none of the opened projects. The message names the file and the project.
4. Say which options count for a file. The two projects can differ in what changes types (`exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, `lib`, `target`): the types that are extracted come from the outer program and the check from the inner one. Show with rows that this makes no false result, or require these options to be equal.
5. Circular references, a project referenced twice, and a file that two projects hold end in one answer. Measure the cost on a project with references.

## The count
6. Which published figures and which fixture or library of ours come from a project with references: the qadi censuses (`.reports/tsl/census/qadi.json`, `qadi-e2e.json`; each file is opened as a small project there), the generality libraries, the corpus, the pilot. qadi has `references` in its root tsconfig and in most packages; ../qadi is only read. For each: does the program hold a source that nobody checked, and does the figure change?
7. A first look found `references` in no tsconfig under `fixtures`, `packages`, `scripts` or `proof`. Confirm it, with `extends` followed.

## Acceptance criteria
- [x] The rows of the table are refused, each at the place of its error, and the same projects without the error are extracted as before
- [x] A referenced project that cannot be opened refuses the project and is named
- [x] A source that no opened project reports refuses the project: a row
- [x] A reference that no file imports from refuses nothing: a row
- [x] The count of instruction 6 is in the handoff, from result files
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)


## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T19:20Z · obj-O1-a091 · claimed → review
- **Did**: a project with `references` is opened without them, through a configuration in memory that extends the user's one; that one program is checked and extracted. The user's own project is opened beside it and only compared: options, named files, and the file that each import means. New file `packages/front/src/project-references.ts`; `withApi` can show the checker one file that is only in memory. Branch `tsl/O1-referenced-projects`, on T-P6-542.
- **Why not the referenced project beside it**: with `noUncheckedIndexedAccess` on here and off there, `xs[0]` as a number has no error in the referenced project and is ill-typed in the program that is extracted (a row).
- **What the user sees**: a wrong type in a referenced source is refused at its place. An import that means another file with the options of the referenced project (`paths`, `moduleSuffixes`, `customConditions`) is `TSL-E003` at the import. Another way of making class fields is `TSL-E002`. A package that is not built is named together with its `tsc -b` command. A tsconfig that only references others, or a reference that cannot be read, is `TSL-E003`.
- **TS6059 and TS6307**: left out unless the user's own project reports them at the same file; two rows show that they still count there.
- **Red first**: 18 of the 44 rows fail when the project is opened with its references, the rows of the table among them.
- **The count (instruction 6)**: no figure of ours changes. No tracked `tsconfig*.json` has `references`, and the per-file configurations of the qadi census extend `tsconfig.base.json`, which has none. On qadi itself (read only): the nine `packages/*/tsconfig.src.json` and `features/tsconfig.json` have no error, the same outcomes, and the same hash of all modules before and after. The two tsconfigs that only list references said "strict must be enabled" and now say what is the matter.
- **Cost**: median of five on a loaded machine, a generated project: 50 references and 251 files 76 → 137 ms, 200 references and 1,001 files 159 → 415 ms; on qadi 0.4 to 0.9 s more a project (single runs). It includes the checks that were missing. A project without `references` is opened once, as before.
- **What a project loses**: a referenced project that is imported as a package now counts through its built declaration files, as every package does. Tried with a declaration file that lies: constants, enums, fields and calls from it are refused (`TSL-E213`); only its types are read. A type in a stale file is believed, and no entry of the report says so. That holds for every package today and is not new, but it now holds for these too.
- **Limits**: how class fields are made is the only option about running that is compared. `module` and `verbatimModuleSyntax` of the referenced project are not: every module's writes count anyway, and the constant on an import cycle is T-P6-543, which should not rest on the outer option alone. A file that comes in by neither an import nor `files` is compared by the lists; no real project is known that gets there (TypeScript reports TS2688 first), so those rows use made-up programs.
- **Acceptance**: every box but `pnpm check`. The second and third are met in the sense of the decision: a referenced configuration that cannot be read refuses the project and is named; no source can be reported by nobody, because each is asked in the one program.
- **Evidence**: on 1ecdae921, rebased onto d6991df18: `project-references`, `program-config`, `mutation-scope`, `spec-changes` 124 of 124, tsc 0. The whole front suite ran before the rebase, on 377f8569a: 15,591 of 15,593. The two red: `program-config` (one configuration written by hand in the new test, repaired in 1ecdae921), and the 50,000-field row of `scale-sweep`, over its processor budget because that base had no T-P6-535; on the rebased tree the row passes, and on d6991df18 too. The whole suite was not run again after the rebase.
- **Not run**: `pnpm check` (left to the sentinel, §9.2); Stryker.
- **Next**: review by obj-O6.

### 2026-12-28T19:27Z · obj-O6 (a7fb9eca0ca867727), written down by obj-O1-a091 · review → done
- **Approved** at 25431b1fe, after two rounds.
- **First round, 1ecdae921**: three findings. (A) The question whether a tsconfig may have `references` was asked of the text without its comments, and U+2028, a first line for a shell, or U+0085 before the colon hid the word: a wrong type was extracted. (B) The name with an escape, with U+017F, or in a root that is a list was read as "no references", and the comparison of the class fields was left out. (C) Of two projects that list one file only the last was compared.
- **Repaired in 25431b1fe**: the raw text decides, and nothing is parsed for it; what the reader does not understand is `TSL-E003`; every project that lists a file is compared. 12 of the 60 rows are red on 1ecdae921.
- **Second round**: the 36 programs of the reviewer again. The 22 with a wrong type and the 13 with other class fields end in an error or a refusal; the one of a lost source is extracted under its entry `a:unwritten`.
- **Evidence**: `project-references`, `program-config`, `spec-changes` 136 of 136 on 25431b1fe, tsc 0 (run by the implementer). The front suite runs in the gate.
- **Next**: the gate after the one of T-P6-542. What a false declaration file can do is T-P6-554.
