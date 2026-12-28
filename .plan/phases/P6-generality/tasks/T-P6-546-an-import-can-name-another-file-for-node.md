---
id: T-P6-546
title: "An import can name another file for the checker than for Node, and the report does not say so"
phase: P6
lane: front
status: claimed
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
  - "tests/vitest-projects.test.ts"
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
- [ ] No row gives a result about another file than Node runs without an entry or a refusal
- [ ] `paths` for files of the project: accepted, one entry; the number of entries on our fixtures, the libraries and `examples/nextjs-newsroom` of qadi (a copy, `allowJs` off) in the handoff
- [ ] Nothing is newly refused in the fixtures and the libraries without a cause: counted
- [ ] `./v.js` for `./v.ts`, with no `v.js` there: no entry
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)


## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
