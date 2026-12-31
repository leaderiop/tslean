---
id: T-P6-779
title: "Every way in which a project declares a name for all files is counted, so a package's type that comes from there is not taken for the package's word"
phase: P6
lane: front
status: claimed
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
No call of what a package gives back counts as a call of the package's own method where the project can say what type the package has there.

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

## Acceptance criteria
- [ ] each way that is counted has a row that changes the state in Node and is refused, red before the change, and its pair without the declaration, which stays extracted: `npx vitest run packages/front/test/declared-for-all-files.test.ts` → exit 0
- [ ] each way that was looked at stands in the handoff with what was seen
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- To count less than today: T-P6-537.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T11:41Z · obj-O6 · filed and claimed
- Branch `tsl/T-P6-779`, on main. The number and the matter are in no other task or branch.
