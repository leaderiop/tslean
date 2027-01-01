---
id: T-P6-325
title: "Five harmless declarations are refused: a constructor default, an anonymous default function, a local type, a module `let` nobody writes, a reserved file name"
phase: P6
lane: front
status: claimed
owner: obj-O1-rev-430
claimed_at: 2026-12-31T18:36Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/default-params.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/written-names.ts"
  - "packages/translate/src/lean-names.ts"
  - "packages/front/test/small-declarations.test.ts"
  - "packages/front/test/fixtures/small-declarations/**"
  - "packages/translate/test/small-declarations.test.ts"
  - "packages/translate/test/fixtures/small-declarations/**"
  - "packages/translate/test/layout-problems.test.ts"
  - "fixtures/provenance/packages_front_test_fixtures_small-declarations.md"
  - "fixtures/provenance/packages_translate_test_fixtures_small-declarations.md"
  - "packages/front/src/adapters/async.ts"
  - "spec/changes/CCR-EL-788.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/013-tsl-report.md"
  - "spec/components/016-construct-coverage.md"
  - "docs/unsupported-features.md"
  - "packages/cli/test/oracle-build.test.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/front/test/fixtures/construct-coverage/codes/front.ts"
  - "packages/front/test/fixtures/construct-coverage/rows/declarations.ts"
  - "packages/front/test/held-early.test.ts"
  - "packages/front/test/overload-implementations.test.ts"
  - "packages/translate/test/mutation-names-lean-names.test.ts"
  - "packages/front/test/fixtures/default-parameter-values/constructor.ts"
  - "packages/front/test/fixtures/default-parameter-values/tsconfig.json"
  - "packages/front/test/regexp-constants.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/destructuring-parameters.test.ts"
  - "vitest.config.ts"
  - "packages/front/test/derived-class-constructor.test.ts"
  - "packages/front/test/fixtures/derived-class-constructor/input.ts"
  - "packages/translate/test/recorded/**"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/census/qadi-e2e.json"
  - ".reports/tsl/census/generality/census.json"
  - "packages/front/src/lower/module-init.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-788
---

# T-P6-325 — Five harmless declarations are refused: a constructor default, an anonymous default function, a local type, a module `let` nobody writes, a reserved file name

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Each of the five extracts, with the value of Node.

## Why
```ts
constructor(n = 7) {}                   // E230: the type is not read from the default
export default function () { … }        // import f from: E213, named `<anonymous>`
function f() { type T = …; … }          // E230: no rule for a statement with no effect
let limit = 10                          // never written: E231
// a file named shapes.ts               // E510: a reserved Lean module name
```

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.3
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/front/src/types/classes.ts`
- `packages/front/src/lower/module.ts`
- `packages/front/src/lower/stmt.ts`
- `packages/front/src/origin.ts`
- `packages/translate/src/lean-names.ts`

## Instructions
1. One commit per form, each red first.
2. A `let` counts as constant only if no assignment to it exists in the project, nor an `export let` a module outside could see written.
3. The Lean module name is escaped as other names are; two files never get one name.

## Acceptance criteria
- [ ] five fixtures equal Node
- [ ] `npx vitest run packages/front/test/small-declarations.test.ts packages/translate/test/small-declarations.test.ts` → exit 0, red before the change
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T18:36Z · obj-O3 → obj-O1-rev-430 · claimed, taken over by order of the coordinator
- obj-O3 waits for T-P6-785 and reviews this task now. The work starts from its interim commit 9136ddcd4, on the branch `tsl/T-P6-325b` and a worktree of its own; `tsl/T-P6-325` stays as it is.
- Open there: the front test and the layout test have never run, the mutants, the type checks, the older tests that expect `<anonymous>` or TSL-E510, and one commit for each form.
- `touches` + the 7 files that the interim commit changes besides.

### 2026-12-31T18:41Z · obj-O1-rev-430 · touches + the older tests and the samples that hold what this task changes
- Tests that expect `<anonymous>` for a nameless default function or `TSL-E510` for a name that gets a `_` now, the samples of the construct coverage, and the page made from them.
- The reviewer is obj-O6, not obj-O3, which wrote most of the code (order of the coordinator).

### 2026-12-31T19:52Z · obj-O1-rev-430 · touches + the panic sweep and one older test
- The types of a constructor's parameters are a new contained read of the checker: a class in the fixture `default-parameter-values` reaches it, with its entry in the sweep.
- `regexp-constants.test.ts` pinned the old refusal of a `let` that nothing writes.

### 2026-12-31T20:41Z · obj-O1-rev-430 · touches + one older test
- `destructuring-parameters.test.ts` pinned the old refusal of a constructor's pattern parameter; it compares it with the same constructor written by hand now.

### 2026-12-31T22:12Z · obj-O1-rev-430 · touches + the list of tests that start a process
- `packages/translate/test/small-declarations.test.ts` builds its functions in real Lean, so `vitest.config.ts` has to name it.

### 2027-01-01T01:01Z · obj-O1-rev-430 · touches + one older test and its fixture
- Whole `front` was red in `derived-class-constructor.test.ts`: it pinned the old refusal of a class with a default or a pattern in its constructor. The comment of its fixture said the same.

### 2027-01-01T04:15Z · obj-O1-rev-430 · touches + the analysis of module state
- `module-init.ts`: it calls a default export without a name `default`, as its declaration is called. Found at landing place 1, with a crash of T-P6-511 that the joined tree showed.
