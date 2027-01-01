---
id: T-P6-826
title: "A name that no file gives: a function beside an import of what only `declare` says is accepted, and Node loads nothing"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2027-01-01T12:35Z
size: M
priority: critical-path
depends_on: [T-P6-821]
human_gate: null
touches:
  - "packages/front/test/code-out-of-a-package.test.ts"
  - ".plan/mutation-scope.json"
  - "docs/getting-started.md"
  - "docs/unsupported-features.md"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/project.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/unlinked-names.ts"
  - "packages/front/test/support/refusal-projects.ts"
  - "packages/front/test/unlinked-names.test.ts"
  - "spec/changes/CCR-EL-845.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "tests/import-layers.test.ts"
  - "tests/mutation-scope.test.ts"
  - "vitest.config.ts"
  - "packages/front/test/fixtures/panic-unlinked-names/**"
  - "packages/front/test/lower-panic-fixtures.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "fixtures/provenance/*panic-unlinked-names*"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: CCR-EL-845
---

# T-P6-826 — A name that no file gives

> **Filed 2027-01-01 under PROTOCOL §16** (O5) by obj-O5, found while the second part of T-P6-821 compared exports with Node. The coordinator ordered it directly after that part and before T-P6-505.

## Goal
No result is about a file of which Node loads nothing because a name that it asks for is not given.

## Why
```ts
// i.ts
export declare const w: number
// a.ts
import { w } from "./i.ts"
export const k = w
export const f = (n: number): number => n + 1
```
TypeScript reports nothing, and `f` is extracted. Node: `SyntaxError: The requested module './i.js' does not provide an export named 'w'`. The same for `declare const w: number; export { w }` in one file, for `export { w } from`, and for a name of `declare global`.

## Instructions
1. The rule by what Node does: each name that a file asks for (import, `export … from`, `export *`, chains, default, cycles) has to be given by what the compiler writes of the other file.
2. A generated test compares pairs and triples of files with Node: `declare` const, function, class, enum and namespace, `const enum`, names of types without `type` (with and without `isolatedModules` and `verbatimModuleSyntax`), two `export *` that give one name, names of `declare global`.
3. A `.d.ts` beside a `.js`, and packages: say what happens when the declaration promises a name that the script does not give. Refuse only where the script is really read; otherwise the documents name the trust.
4. An import that the compiler drops, because only types use it, stays accepted.
5. Before the review: the count of refusals in qadi and the five outside projects. None is expected; each one is a find or a fault of the rule.

## Acceptance criteria
- [ ] The generated test → exit 0, with no difference from Node in either direction
- [ ] Hand-applied mutants of the changed lines are killed
- [ ] `node scripts/record-tsir.mjs --check`: unchanged, or each difference with its reason
- [ ] The count of instruction 5 stands in the handoff
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A module that throws while it loads (EL-COMP-007, T-P6-640).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T14:57Z · obj-O5 · the rule is written, and no real project has a refusal
- **The rule (TSL-E016, `unlinked-names.ts`):** each name that an ES module asks for, and each that it exports, is followed through the JavaScript of the files of the project: import, `export … from`, `export *`, chains and cycles. An import that only types use, and that the compiler drops, stays accepted.
- **Compared with Node:** generated pairs, triples and chains at six sets of options in the test, and sixteen in the search before it; nothing missed. Refused for nothing: a `declare const enum` under `preserveConstEnums`.
- **Declaration files and packages:** what a `.d.ts` promises is believed, as before; docs/getting-started.md names this trust. CommonJS and JSON are right as they are.
- **Counts:** 670 files of qadi and the five outside projects, no TSL-E016.
- **Branch:** tsl/T-P6-826, on top of the second part of T-P6-821 (tsl/O5-second-part), which is not on main yet and lands before it.

### 2027-01-01T15:47Z · obj-O5 · a CommonJS file that an ES module asks, after the review
- **Correction to the entry above:** CommonJS was not right as it was. Where an ES module asks a CommonJS file of the project for a name, Node looks for the names in its text and loads nothing of the asker when one is missing. The rule covers this now, for TypeScript and JavaScript files, as measured with Node 22 and 26.
- **Refused without need, besides the `declare const enum`:** after `export =` or `module.exports =`, a name that Node finds and that does not stand alone at the begin of an object literal (`export = { v() {} }`); and by hand `Object.defineProperty(exports, …)` and `module.exports = require(…)`.
- **Found beside it and open, accepted today:** with `module: esnext` and `moduleResolution: bundler` the compiler writes `export` into a file of a folder whose package.json says `"type": "commonjs"`. Node does not load that file ("Unexpected token 'export'"), not even by itself; a bundler does. TypeScript and ts-lean say nothing. Without a `type` Node loads it.
- **Head under review:** 886229961. Counts unchanged: 670 files, no TSL-E016.

### 2027-01-01T16:00Z · obj-O5 · a new head after a red gate check, and the open point is decided
- **Head:** 742636e7a, one commit on fcb6efef2 (place 1's round with the second part of T-P6-821, T-P6-830 and T-P6-816), takes the place of 886229961. On that one the gate check `source-readers` was red: an array as long as the input was spread into a call. It is a loop now.
- **Decided (coordinator):** a file with `export` in a folder of `"type": "commonjs"` under `bundler` is accepted with an entry in the report, as `paths`: T-P6-835.
- **Refused without need, one more:** a name in quotes with an escape on `exports` in a JavaScript file (`exports["\\u0076"] = 1`).
- **`plan-state` is red in the worktree** for the files of the three tasks underneath alone, which are not on main yet.
- **Review:** yes of a868d9042a7000864 for exactly this head, if its checks are green.

### 2027-01-01T16:55Z · obj-O5 · a red panic row, and what it found
- **Red on 742636e7a:** `lower-panic-fixtures`, 3 of 372. An import of an `interface`, as in any project, asked the checker whether the name is a value, and a panic there ended the extraction. The list of the sweep lacked the questions of this rule.
- **Repaired in 171a655fb:** an interface or a type that a file exports under its own name is known by the syntax, and nothing is asked. The questions that remain are asked while the project is opened, and a panic ends the extraction, as for declared-twice.ts and script-files.ts (T-P6-679, T-P6-687); the fixture `panic-unlinked-names` and its row reach each of them.
- **Found by that row:** one question was asked without `certain`, and a panic was caught together with "the alias leads nowhere". Both are apart now (`CheckerPanicError.missing`).
- **Lands with** T-P6-835 and T-P6-842, which stand on it, as one branch of three commits.
