---
id: T-P6-861
title: "A declaration file says that a name is one of ours, and the code beside it is something else"
phase: P6
lane: front
status: claimed
owner: obj-O9
claimed_at: 2027-01-01T22:09Z
size: M
priority: critical-path
depends_on: [T-P6-859]
human_gate: null
touches:
  - "packages/front/src/handed-on.ts"
  - "packages/front/src/lower/shown-exports.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/tsapi.ts"
  - "fixtures/provenance/packages_front_test_fixtures_effect-releases_4.0.0-rc.117.json_4.1.2.json_4.2.3.json.md"
  - "packages/front/src/imported-files.ts"
  - "fixtures/provenance/packages_front_test_fixtures_effect-releases.md"
  - "spec/components/005-tsir-v0.md"
  - ".reports/tsl/**"
  - "fixtures/golden/tsir/**"
  - "packages/translate/test/support/recorded-program.ts"
  - "packages/tsir/test/rest-migration.test.ts"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/src/goldens.ts"
  - "packages/cli/src/corpus.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/front/src/declared-types.ts"
  - "packages/front/src/adapters/effect-release.ts"
  - "packages/translate/test/recorded/**"
  - "spec/traceability.md"
  - "spec/invariants.md"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "packages/front/src/adapters/effect-copies.ts"
  - "packages/front/test/**"
  - "packages/cli/src/assumption-families.ts"
  - "packages/cli/test/**"
  - "tests/fixtures/gate0/**"
  - "spec/components/011-effect-adapter.md"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/**"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "tests/import-layers.test.ts"
  - "tests/mutation-scope.test.ts"
  - ".plan/mutation-scope.json"
  - "vitest.config.ts"
  - "docs/getting-started.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-861
---

# T-P6-861 — A name that a package hands on

> **Filed 2027-01-01** by obj-O9 on the order of the coordinator, found beside T-P6-859. An edge of T-P6-316. Objective O9. Reviewer a92d7a85af4dcdf1b.

## Goal
No theorem that is false in Node stays PROVEN without a located entry because a declaration file gives a name of ours to other code.

## Why
`kit/index.d.ts` says `export { Effect as Fx } from "effect"`, and `kit/index.js` says `export const Fx = { succeed: Effect.succeed, map: (self, f) => self }`. With the published release alone installed, `second_2` of `t30-a-second-copy-of-effect` is PROVEN (the model gives 2), and Node 22.22.0 gives 1. No entry of the theorem says that the code of `kit` was not checked.

## Decision (coordinator, 2027-01-01)
1. First the whole, with one program for each in Node, before any repair. Which names have a model of ours (Effect, `Map`, `Date`, `Math`, modules of Node, whatever the front end recognises by its declaration)? By which ways can a declaration say "this is that one" while the code is something else: a re-export, `export *`, `typeof Effect.map`, `export declare const M: typeof Map`, `export =`, an alias of a namespace, a declaration file beside own JavaScript of the project, `paths` in the tsconfig, a `declare module` block?
2. A located entry at every theorem that uses such a name, short on the screen. It goes away only where the code itself was read and shows the plain hand-on. What is computed, unread or not understood keeps it.
3. Where the code was read and shows something else, it is a refusal and no entry.
4. The variant of `t30` is a row of `OPEN` in `tests/fixtures/gate0/rows.mjs`. The theorems of our corpus, of qadi and of the outside projects that get the entry are counted, and the processor time is measured.

## Acceptance criteria
- [ ] A table of names and ways with what Node gives for each, and a test row for each line
- [ ] The entry, the refusal, and the plain hand-on that needs neither
- [ ] The row of gate 0 is green
- [ ] The two counts are in the handoff log
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Which copy of `effect` runs: T-P6-859.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
