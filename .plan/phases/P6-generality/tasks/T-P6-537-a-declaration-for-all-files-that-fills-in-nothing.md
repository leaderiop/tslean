---
id: T-P6-537
title: "A declaration for all files (`declare global`, a `global.d.ts`) costs nothing when it cannot fill in anything of a package"
phase: P6
lane: front
status: claimed
owner: obj-O6
claimed_at: "2026-12-31T11:32Z"
size: S
priority: normal
depends_on: [T-P6-498, T-P6-779]
human_gate: null
touches:
  - "packages/front/src/lower/package-types.ts"
  - "packages/front/src/lower/packages-alone.ts"
  - "packages/front/src/lower/unread-code.ts"
  - "fixtures/golden/tsir/**"
  - "packages/translate/test/recorded/**"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/drt/pr.json"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/front/src/lower/visible-calls.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/global-declarations.test.ts"
  - "packages/front/test/declared-for-all-files.test.ts"
  - "packages/front/test/missing-answers.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/fixtures/panic-visible-calls/**"
  - "packages/front/test/values-of-a-package.test.ts"
  - "spec/components/005-tsir-v0.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: null
---

# T-P6-537 — A declaration for all files that fills in nothing

> **Filed 2026-12-28T17:59Z under PROTOCOL §16** by obj-O6, a slice of O6, on the coordinator's order, from T-P6-498.

## Goal
A project may add a global variable or a type of its own for all its files, and the methods of its packages stay known.

## Why
T-P6-498 lets a method of a package value through (`Effect.succeed(1).pipe(f)`) where the declarations of the package say that it is a method. A package can ask what the project declares (`Register extends { cell: infer C } ? C : never`), so today one `declare global`, one `declare module "…"` or one file that is no module, anywhere in the project, makes every such method unknown (`PackageTypes.fillsIn`). Real projects have such a declaration often, and most fill in nothing.

Measured on `examples/nextjs-newsroom` of qadi (2026-12-28, a copy with `allowJs` set to false, see the observation below):

| | extracted | refused | calls that are not shown |
| --- | --- | --- | --- |
| main at d36611994 | 30 | 241 | no such rule |
| T-P6-498 before its last repair, when only a merged interface counted (402a56d45) | 28 | 243 | 138 |
| T-P6-498 as approved (7e21b1eb6) | 28 | 243 | 153 |

The 15 calls more cost no declaration there, because the other 138 already refuse the same two constants. In a project whose only calls that are not shown are methods of packages it costs declarations. Three files count there: `src/server/processGlobal.ts` and `src/server/runtime.ts` (`declare global { var … }`), and `.next/types/routes.d.ts`, which Next generates.

## Proposal to start from (the coordinator's)
A declaration counts only if its name occurs in a declaration file of a package or of the library that the program reads: an interface or a namespace that is merged, or a name that is asked for (`typeof globalThis extends { X: … }`). It counts always when such a file asks for the names of the global object as a whole (`keyof typeof globalThis`).

Known about it already:
- **The bare name is too wide.** `routes.d.ts` declares `PageProps`, `LayoutProps` and `RouteContext`. Next has types of its own called `PageProps` and `LayoutProps` in a module (`lib/metadata/metadata-resolution-primitives.d.ts`), and a type parameter `PageProps` (`shared/lib/utils.d.ts`). They have nothing to do with the global ones. So the question is whether a use of the name in the package means the global one, not whether the word occurs.
- A package can name a type that only the project declares; the checker then gives no error with `skipLibCheck`. Three of the rows below are that.
- `declare module "x"` has two names, that of the module and those inside; a package that imports `"x"` counts for each.
- The names a package asks of `typeof globalThis` stand inside a type literal, in an index or in a key (`(typeof globalThis)["X"]`), and an alias can stand between.
- Where the program cannot tell, the declaration counts, as today.

## Way taken (obj-O6, 2026-12-31, after T-P6-779)
T-P6-779 opens the packages a second time without the project. So nothing has to be told of what a package can mean: the types of what a package gives are read in that second program, where the project declares nothing. What it would fill in is not there, and what it does not fill in costs nothing. No list of names of the global object, and no reading of what a declaration says. The two other questions of T-P6-779 stay: each import leads to the same files in both programs, and no declaration file of the project stands on the way to the package.

## Instructions
1. Red first: the rows for what must be free.
2. One rule for all three forms of a declaration for all files. No list of names, and no exception for Next.
3. Look at the price: the rule reads the declaration files of packages. Measure the extraction of qadi before and after, and ask only where a member of a package was looked for.

## Acceptance criteria
- [ ] The 12 programs of a868d9042a7000864 that fill something in stay refused (the rows of `packages/front/test/values-of-a-package.test.ts`)
- [ ] Extracted, as without the declaration: `declare global { var x }` with a name of its own, a `global.d.ts` that only adds a type of its own, and the `routes.d.ts` that Next generates
- [ ] New rows that stay refused: a package that asks for the declared `var` by `typeof globalThis extends { x: … }`, and one that asks by `keyof typeof globalThis`
- [ ] The 15 calls of nextjs-newsroom are won back (153 to 138), with both counts in the handoff; ../qadi is only read
- [ ] Where a declaration of the project decides which type of a package stands there, the method counts only if both programs have the same declaration with the same type; the report of each such row has the entry `a:unread-code`, whose words cover the case, and the row checks them (order of the coordinator)
- [ ] The recordings with the new words are made by `scripts/gen-tsir-goldens.mjs`, `scripts/record-tsir.mjs --all` and `verify --gate --report`; check-step 72 and `record-tsir --check` are green
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Observation, not part of this task
nextjs-newsroom as it stands is refused whole with `TSL-E007`, on main too: `allowJs` without `checkJs`, which Next writes into every new project. It has no JavaScript file of its own. The line is in `.plan/OBJECTIVES.md`, O6, "Found on the way".

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
