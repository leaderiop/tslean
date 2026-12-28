---
id: T-P6-464
title: "A defect of the translator in one declaration ends the run for the whole program"
phase: P6
lane: translate
status: claimed
owner: obj-O5
claimed_at: 2026-12-28T04:52Z
size: M
priority: normal
depends_on: [T-P6-462, T-P6-459]
human_gate: null
touches:
  - "packages/cli/src/lean-comparison.ts"
  - "packages/cli/test/a-defect-is-loud.test.ts"
  - "packages/cli/test/analyze.test.ts"
  - "packages/cli/test/lean-comparison.test.ts"
  - "packages/translate/test/support/no-defects.ts"
  - "packages/translate/test/support/planted.ts"
  - "spec/components/010-smt-analyzer.md"
  - "packages/translate/src/translation.ts"
  - "packages/translate/src/funs.ts"
  - "spec/changes/CCR-EL-491.md"
  - "packages/translate/src/refusal.ts"
  - "packages/translate/src/defects.ts"
  - "packages/translate/src/index.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/effect-types.ts"
  - "packages/translate/src/lean-key.ts"
  - "packages/translate/src/expr/type-relations.ts"
  - "packages/translate/src/model-run/statements.ts"
  - "packages/translate/test/call-callee-guard.test.ts"
  - "packages/translate/test/concatenation-of-many-parts.test.ts"
  - "packages/translate/test/mutation-emit-translation.test.ts"
  - "packages/translate/test/mutation-emit-types.test.ts"
  - "packages/translate/test/mutation-expr-s06.test.ts"
  - "packages/translate/test/mutation-model-run-stmts.test.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/lean-names.ts"
  - "packages/translate/test/emission-throw-sweep.test.ts"
  - "packages/translate/test/a-defect-refuses-one-declaration.test.ts"
  - "packages/translate/test/support/**"
  - "packages/cli/src/corpus.ts"
  - "packages/cli/src/commands/translate.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/pipeline/defects.ts"
  - "packages/cli/src/pipeline/target.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/src/pipeline/oracle-build.ts"
  - "packages/cli/test/**"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "vitest.config.ts"
  - "scripts/gen-corpus-lean.mjs"
  - "scripts/gen-loop-examples.mjs"
  - "scripts/check-corpus-sourcemaps.mjs"
  - "scripts/tsl-census-e2e.mjs"
  - "scripts/tsl-census-generality.mjs"
  - "scripts/lib/output-worker.mjs"
  - "tests/compare-outputs.test.ts"
  - "docs/cli.md"
  - "tests/import-layers-translate.test.ts"
  - "tests/tsl-census-e2e.test.ts"
  - "scripts/lib/gate-rules.mjs"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-491
---

# T-P6-464 — A defect of the translator refuses the declaration it is met in, and says so loudly

> **Filed 2026-12-28T03:10Z under PROTOCOL §16** by obj-O5, on the coordinator's order, after T-P6-462.

## Goal
An internal error while one function or constant is emitted refuses that declaration with a code of its own, `TSL-E599`, and its users with `TSL-E507`. The rest of the program is translated as if the declaration were refused for any other reason. Nobody can overlook the code.

## Why
`attempt` in `translation.ts` catches a `TranslatorRefusal` alone. T-P6-462 repaired a throw that a well-typed program reached: one literal, and no declaration of the program was translated.

## Read first
- D-05 (`.tasks/decisions/D-05-translator-linking.md`), "Error modes of `translate`", and its line of T-P6-464
- T-OUT-08: the table of the throws, its correction of T-P6-462, and its decision of no containment, which this task replaces for the emission
- `packages/translate/src/translation.ts` (`attempt`, `emitModule`)

## Instructions
1. One behaviour everywhere: no option, so the tests run what the users do. The test helpers fail on `TSL-E599` by default; a test that wants the code asks for it by name. `emission-throw-sweep.test.ts` expects the code.
2. Loud: on standard error by itself, an exit code that is not 0 also where refusals are allowed, and in the report file. `verify --gate` and `drt` fail on it. The message says that it is a defect of ts-lean and not of the program, and holds the text of the error.
3. What a throw leaves behind (names taken, shapes and helpers begun, caches filled) does not change the rest. Where the state cannot be rolled back, the run ends as today.
4. A stack overflow (`RangeError`) is one of these errors if point 3 holds for it as well; else it ends the run.
5. Not covered, each ends the run as today: the types (`emitTypes`, `collectShapes`), the codecs, the oracle, the passes before the emission (`atKnownVoids`, `atHeldTypes`, `indexProgram`), the layout, the link and the assembly.

## Acceptance criteria
- [ ] A sweep: each emission of the corpus throws once, at several depths; what is left is the text of the program in which that declaration is refused by hand
- [ ] The same sweep with a `RangeError`, or the run ends for it
- [ ] `translate`, `verify`, `verify --gate`, `drt` and `report` on a program with the code: the text on standard error, the exit code, the report
- [ ] A test helper that meets the code fails; a test that asks for it by name does not
- [ ] The front end's overflows have the result of point 4 (asked for by the owner of that slice)
- [ ] compare-outputs: no program changes
- [ ] Hand-applied mutants of each new branch are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The parts of point 5.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
