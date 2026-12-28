---
id: T-P6-545
title: "The checker reports nothing in the sources of a referenced project, and they are extracted"
phase: P6
lane: front
status: claimed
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
kpis: [TSL-S2]
adrs: [ADR-EL-006]
evidence: []
ccr: null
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
- [ ] The rows of the table are refused, each at the place of its error, and the same projects without the error are extracted as before
- [ ] A referenced project that cannot be opened refuses the project and is named
- [ ] A source that no opened project reports refuses the project: a row
- [ ] A reference that no file imports from refuses nothing: a row
- [ ] The count of instruction 6 is in the handoff, from result files
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)


## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
