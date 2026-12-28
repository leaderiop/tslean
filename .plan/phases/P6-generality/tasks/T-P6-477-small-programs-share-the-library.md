---
id: T-P6-477
title: "Every small program of a test pays for the check of TypeScript's own library, and for a checker process of its own"
phase: P6
lane: front
status: claimed
owner: obj-O3-375
claimed_at: 2026-12-28T06:51Z
size: M
priority: critical-path
depends_on: [T-P6-393]
human_gate: null
touches:
  - "packages/front/test/alias-chains.test.ts"
  - "packages/front/test/annotated-pattern.test.ts"
  - "packages/front/test/assumption-lint.test.ts"
  - "packages/front/test/augmented-class.test.ts"
  - "packages/front/test/augmented-functions.test.ts"
  - "packages/front/test/checker-memory.test.ts"
  - "packages/front/test/class-heritage.test.ts"
  - "packages/front/test/class-member-kinds.test.ts"
  - "packages/front/test/computed-key-of-a-class.test.ts"
  - "packages/front/test/deep-flow-relations.test.ts"
  - "packages/front/test/destructuring-declarations.test.ts"
  - "packages/front/test/destructuring-defaults.test.ts"
  - "packages/front/test/destructuring-parameters.test.ts"
  - "packages/front/test/diagnostics.test.ts"
  - "packages/front/test/externals-from-lowered-calls.test.ts"
  - "packages/front/test/externals-params.test.ts"
  - "packages/front/test/extract-cache.test.ts"
  - "packages/front/test/extract-type-valid.test.ts"
  - "packages/front/test/flag-dependent-types.test.ts"
  - "packages/front/test/flow-relations-below.test.ts"
  - "packages/front/test/foreign-calls-in-cycles.test.ts"
  - "packages/front/test/front-hygiene.test.ts"
  - "packages/front/test/generic-union-mapped-once.test.ts"
  - "packages/front/test/instance-into-optional-member.test.ts"
  - "packages/front/test/internal-error-sweep.test.ts"
  - "packages/front/test/kept-functions.test.ts"
  - "packages/front/test/lib-anonymous-param.test.ts"
  - "packages/front/test/library-callback-facts.test.ts"
  - "packages/front/test/merged-class-constructor.test.ts"
  - "packages/front/test/merged-class-records.test.ts"
  - "packages/front/test/module-state-chosen-this.test.ts"
  - "packages/front/test/module-state-doubt.test.ts"
  - "packages/front/test/mono.test.ts"
  - "packages/front/test/mutation-specs-effects-specs.test.ts"
  - "packages/front/test/named-default-export-class.test.ts"
  - "packages/front/test/object-entries-records.test.ts"
  - "packages/front/test/object-prototype-field.test.ts"
  - "packages/front/test/optional-call-lowering.test.ts"
  - "packages/front/test/overload-function-types.test.ts"
  - "packages/front/test/overload-implementations.test.ts"
  - "packages/front/test/overloaded-declaration.test.ts"
  - "packages/front/test/overloaded-functions.test.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/front/test/ownership-realm.test.ts"
  - "packages/front/test/program-config.test.ts"
  - "packages/front/test/project-outside-root.test.ts"
  - "packages/front/test/project.test.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/front/test/record-class-argument-unobservable.test.ts"
  - "packages/front/test/record-class-literal-extra-members.test.ts"
  - "packages/front/test/record-class-wider-value.test.ts"
  - "packages/front/test/record-plain-map-lowering.test.ts"
  - "packages/front/test/record-wider-value-plain.test.ts"
  - "packages/front/test/recursive-type-of-another-module.test.ts"
  - "packages/front/test/refused-class-record-row.test.ts"
  - "packages/front/test/refused-writers.test.ts"
  - "packages/front/test/result-annotated-variant.test.ts"
  - "packages/front/test/scale-sweep.test.ts"
  - "packages/front/test/scope.test.ts"
  - "packages/front/test/specs-scratch.test.ts"
  - "packages/front/test/specs-wiring.test.ts"
  - "packages/front/test/src-memo-order.test.ts"
  - "packages/front/test/support/extracted-types.ts"
  - "packages/front/test/support/kept-checker.ts"
  - "packages/front/test/support/members-handed-on.ts"
  - "packages/front/test/support/program-config.ts"
  - "packages/front/test/sweep-program-reuse.test.ts"
  - "packages/front/test/switch-clause-exits.test.ts"
  - "packages/front/test/t-p5-15-effect-version-policy.test.ts"
  - "packages/front/test/t-p5-17-effect-sequential-assumption.test.ts"
  - "packages/front/test/t-trk-49-map-read.test.ts"
  - "packages/front/test/tag-of-the-target.test.ts"
  - "packages/front/test/thrown-type-long-chain.test.ts"
  - "packages/front/test/ts-nocheck.test.ts"
  - "packages/front/test/type-arguments-inferred-once.test.ts"
  - "packages/front/test/type-decl-spans.test.ts"
  - "packages/front/test/type-map-checkpoint.test.ts"
  - "packages/front/test/unbuilt-class-initialiser.test.ts"
  - "packages/front/test/unchecked-index-names.test.ts"
  - "packages/front/test/unchecked-index-uses.test.ts"
  - "packages/front/test/wider-record-literals.test.ts"
  - "packages/front/test/wider-record-parts.test.ts"
  - "packages/front/test/write.test.ts"
  - "packages/front/test/empty-list-below-an-operator.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-477 — A small program of a test costs what it asks, not what the library costs

> **Filed 2026-12-28T06:51Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order (the dearest test files first).

## Goal
A test that writes many small programs pays once for what they share, and gives the same answers to the same questions.

## Why
When nearly all test files run, 50 of about 970 take 55 % of the processor time. In `module-state-doubt` 108 of 125 processor seconds are the TypeScript checker, for 271 programs of a few lines. Measured on 2026-12-28 (processor seconds, whole process tree, the machine busy):
- One opening of a one-line program with the default library: 0.53. With `skipDefaultLibCheck`: 0.22. Without `DOM` in `lib`: under 0.10. 85 test files write a `tsconfig.json` without the option; run all together they cost about 3,600.
- Those tests make a new directory per program, and the kept checker process (T-P6-383, T-P6-393) serves one directory only. One process for all of them parses the library once: 40 different programs gave the same 40 results.
- Both, on seven real files, every row green, today against both: `module-state-doubt` 162 → 34, `internal-error-sweep` 113 → 52, `alias-chains` 80 → 53, `ts-nocheck` 42 → 11, `foreign-calls-in-cycles` 40 → 30, `kept-functions` 32 → 20 (only the process), `scale-sweep` 238 → 216. These trials used `skipLibCheck`.

T-P6-393 found that a shared process saves about 13 % for different programs. The check of the library, which every program repeated, probably hid the rest.

## Read first
- `packages/front/test/support/kept-checker.ts`, the logs of T-P6-383 and T-P6-393.

## Instructions
1. `skipDefaultLibCheck`, never `skipLibCheck`: the second hides an error in a `.d.ts` of the test itself. Four kinds of wrong program (an own `.d.ts`, a wrong merge with a library interface, two clashes of a global) give the same errors with the first as without it.
2. The kept process serves programs of several directories. The program before is closed when the next one is open, so that the parsed library stays. The same project twice in a row is a case of its own: closed and opened in one step it comes back empty.
3. For every file moved: the TSIR, the outcomes and the errors of every program, before and after, are equal byte for byte. A file where one differs stays as it is.
4. First the files of the front end, by cost. Then the files of `cli` and of `tests/` that open small programs, with their own touches. Then the four `lower-panic` files (about 650 together), which use the kept process already: say what they repeat.
5. No row goes away.
6. No program sees anything of the one before: the programs of a file also in reverse and in a shuffled order; a row where a program declares a global of its own, and the next must not see it.
7. A guard: a test of the front end that writes its own `tsconfig.json` without the shared helper turns red, but for a short list with reasons. At least one test checks the library in full. The files that had `skipLibCheck` move too.

## Acceptance criteria
- [ ] The same rows as before in every file, by name
- [ ] The comparison of instruction 3, with the number of programs
- [ ] A row for two directories in one process, for the same project twice, and for a changed file; `TSL_TEST_FRESH=1` still gives each its own process
- [ ] Hand mutants of the changed lines of `kept-checker.ts`, when the owner has answered about them
- [ ] Processor seconds of each file before and after
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- What the product asks the checker for a user's project.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
