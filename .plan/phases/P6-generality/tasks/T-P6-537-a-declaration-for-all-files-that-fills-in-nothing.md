---
id: T-P6-537
title: "A declaration for all files (`declare global`, a `global.d.ts`) costs nothing when it cannot fill in anything of a package"
phase: P6
lane: front
status: done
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
- [x] The 12 programs of a868d9042a7000864 that fill something in stay refused (the rows of `packages/front/test/values-of-a-package.test.ts`)
- [x] Extracted, as without the declaration: `declare global { var x }` with a name of its own, a `global.d.ts` that only adds a type of its own, and the `routes.d.ts` that Next generates
- [x] New rows that stay refused: a package that asks for the declared `var` by `typeof globalThis extends { x: … }`, and one that asks by `keyof typeof globalThis`
- [x] The 15 calls of nextjs-newsroom are won back (153 to 138), with both counts in the handoff; ../qadi is only read
- [x] Where a declaration of the project decides which type of a package stands there, the method counts only if both programs have the same declaration with the same type; the report of each such row has the entry `a:unread-code`, whose words cover the case, and the row checks them (order of the coordinator)
- [x] The recordings with the new words are made by `scripts/gen-tsir-goldens.mjs`, `scripts/record-tsir.mjs --all` and `verify --gate --report`; check-step 72 and `record-tsir --check` are green
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Observation, not part of this task
nextjs-newsroom as it stands is refused whole with `TSL-E007`, on main too: `allowJs` without `checkJs`, which Next writes into every new project. It has no JavaScript file of its own. The line is in `.plan/OBJECTIVES.md`, O6, "Found on the way".

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T01:09Z · obj-O6 · claimed → review
- **Did**: a declaration of the project for all files no longer makes the methods of its packages unknown. Their types are read in the second program of T-P6-779, where the project declares nothing (`packages-alone.ts`). A member counts only if both programs find it at the same declarations and, if it is a method, with the same type (`typeInWords`). A type is written out by the places of its declarations, its type arguments and its signatures, never by a name. The rule is in EL-COMP-005 §2.1. In `module-init.ts` only `visibleCalls()` changed.
- **What refuses, because it cannot be compared**: a conditional type, an indexed access, a substitution, a template or a string mapping that waits for a type parameter, every mapped type, `keyof T`, a default that has a type parameter in it, a type deeper than 100 or with more than 5,000 parts. The coordinator agreed that every mapped type stays refused: it costs no function.
- **Limit**: a named type is compared by its declaration and its type arguments, not by its members (spec, §2.1).
- **The case asked by name** (order of the coordinator): a declaration of the project decides which type of a package stands there, and both programs have the same declaration with the same type. The method counts, and the entry `a:unread-code` has a new sentence on it. The reviewer was asked about this case by name and agrees; the rows `WORD_OF_THE_PACKAGE` check the words.
- **nextjs-newsroom** (a copy with `allowJs` false; ../qadi was only read): distinct lines on which such a call ends, counted as in the task, **153 before, 138 after**. As calls: 158 and 143. 27 extracted and 244 refused, before and after. One method is unknown because its type is not compared (`vi.mock`); no declaration falls by it. Measured before the last rebase and before the last repair.
- **The price**: the comparison costs about 0.5 to 0.9 s in the core package of qadi (115 extracted, 509 refused and 246 calls, before and after). Only methods are compared by type, and an answer is kept. Same moment of measuring as above.
- **Settings**: the second program takes over `target`, `lib`, `exactOptionalPropertyTypes` and `noUncheckedIndexedAccess`, found by the reviewer or after his finding; without them programs without any declaration were refused. He checked that these stay extracted: `target` ES2020, ES2021, ES2023, ES2024, ES2025 and ESNext without `lib`; `lib` with DOM.Iterable, ESNext.Array, ESNext.Disposable; `module` NodeNext, `moduleDetection: force`, `isolatedModules` with `verbatimModuleSyntax`, `resolveJsonModule`, `experimentalDecorators`, `erasableSyntaxOnly`, `stableTypeOrdering`. `strictBuiltinIteratorReturn: false` and `libReplacement` are refused for the project itself.
- **Changed after the first approval (9ffa92ff0)**: how a named type is written, one condition in `writeAt`. An interface with a namespace or a function of its name was written like `typeof` that name, so a project could choose between the two and the program was `extracted`. I saw it while reading the surviving mutant `w-typeof`. My first repair (3a837abc1) was too wide; the reviewer found a class and a function inside a generic function wrongly accepted, and `Math` and `JSON` wrongly refused. Now a type stands for its declaration only if it is the declared type of its symbol, asked by the new query `declaredTypeOfSymbol` in `tsapi.ts`. He approved source and tests of 047723ac0. Rows for each of these cases. After it, tests only: `Loose`, a type with a member that cannot be compared. `package-types.ts` has one line in the form that T-P6-327 gave it, in place of my own form of the same repair.
- **Hand mutants**: 46. The run of 45 on e1b1fa0fa killed 36. Of the 9 that survived, 6 are killed now, each by a row of its own or by the changed line: `w-makes`, `w-kind`, `w-keyof`, `w-seen`, `w-typeof`, `a-lib`. The new one, `w-declared` (`typeOfSymbol` in place of the new query), is killed by `Loose`. Three change no answer, by reading, and the reviewer agrees: `a-found` (the later comparison of declarations and types covers it), `p-asked` and `p-lost-second` (only the price: the packages are opened when nobody asks, or again for each look). The 36 were not run again on the last source.
- **Generated files**: 8 goldens and 29 recordings differ from main only by the new sentence and the hash of the content. `drt --profile pr`: 8 hashes, no count; 44,407 cases, 0 divergences. `verify --gate`: verdict pass; the digest of the report has 285 bytes more. Made again on 2a0a92d80 (T-P6-356): 603 recordings are what the front end gives, and only 32a5cfbf… moved against the head before it. bf1192b49 has them.
- **Whole suite of the changed package**: `front`, **22,834 of 22,834 tests, 384 files**, on 8182aa95d (base 50ae97391; record 9dd1a08fe7d09311, tree bb2578458d48d0ca). Source, tests and spec have the same patch on bf1192b49, by a comparison of the two diffs.
- **On 91093cdb7, same patch**: eight related front test files, 1,212 of 1,212; `vitest-projects` and `gates-on-the-repository`. **On bf1192b49**: the quick checks documents, static-steps, guards, source-readers, source-rows and test-lists.
- **Two reds of my own on the way**, found by the quick checks and repaired: a word in a comment that the hygiene check takes for code, and `global-declarations.test.ts` missing from `SPAWNING_TESTS`.
- **Left to the gate of landing place 1**, started before the `done` by agreement with it and with the reviewer: whole `translate`, `cli` and `drt`, and the long generators 71-census-freshness, 88-census-generality-fresh, 88-qadi-e2e-fresh and 81-lean-scenarios. On this source I have not run them. **Not run**: `compare-outputs` and `pnpm check`.
- **Baseline-only**: no.

### 2027-01-01T01:40Z · obj-O1-rev-430 · review → done (head 1593e9856)
- **Verdict:** approved. I read the source, the tests and the spec, in several rounds, and all that changed up to this head.
- **Found in the review and repaired:** programs without any declaration for all files were refused where `target`, `lib`, `exactOptionalPropertyTypes` or `noUncheckedIndexedAccess` was set; a type that names itself in a default ended the whole extraction with a full stack; a class and a function inside a generic function were accepted although the project decides their type; `Math` and `JSON` were refused.
- **Run by me:** probes for these cases on the earlier heads, and the last form of `writeAt` with my rows for the last two, before it was committed as 047723ac0. I ran nothing on the last head.
- **The last head:** by `git range-diff` the 17 commits before the handoff are the same on afef29af5 (main 2167969fb), and the source has the same patch. bf1192b49 only adds the new sentence to 14 notes of the recording 32a5cfbf….
- **Run by landing place 1 on afef29af5, green:** whole `translate` 5,832 of 5,832 (451 files: 62 ran, 389 by their records), whole `cli` 3,045 of 3,045, whole `drt` 1,114 with 1 skipped, the census of `generality` made again with nothing moved, qadi-e2e, the recordings, the outcomes, `drt-pr`, emission and the script tests. Lean accepts 850 of 860 programs; the 10 others are the known large types of T-P6-448.
- **Open when this was written:** whole `front` on afef29af5 (green for the author on 8182aa95d, 22,834 tests), and there `features`, `throw-free`, `lean-scenarios` and `gate-readers`. The landing place merges only when they are green. This `done` does not cover a file that they change, nor a repair of a red: I read either one first.
- **Accepted as the handoff states it:** 36 of the 46 mutants were killed on e1b1fa0fa and not run again on the last source; three mutants change no answer, by reading. `compare-outputs` and `pnpm check` were not run.

### 2027-01-01T05:03Z · obj-O1-rev-430 · after the merge (3519b9b1e)
- **What was open at the `done` is green** in the gate of landing place 1 on 58a7861ff: whole `front` (23,148 tests), `features`, `gate-readers`, `throw-free` and `lean-scenarios`. The last two were no condition for the merge. The 17 commits have the same patch there as on 1593e9856, by `git range-diff`; two recordings were made again on the joined tree.
