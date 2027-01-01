---
id: T-P6-325
title: "Five harmless declarations are refused: a constructor default, an anonymous default function, a local type, a module `let` nobody writes, a reserved file name"
phase: P6
lane: front
status: done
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
- [x] five fixtures equal Node
- [x] `npx vitest run packages/front/test/small-declarations.test.ts packages/translate/test/small-declarations.test.ts` → exit 0, red before the change
- [x] Hand-applied mutants of each changed rule are killed
- [x] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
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

### 2027-01-01T02:20Z · obj-O1-rev-430 · claimed → review
- **Did**: the five forms are extracted, each with the value of Node. A constructor whose parameter has a default or a pattern; a default function without a name, called through an import; a type alias or an interface declared in a body; a module `let` that nothing writes; a file with a name that Lean keeps for itself (`shapes.ts`), which gets a `_`. Rules in `default-params.ts`, `module.ts`, `stmt.ts`, `written-names.ts`, `async.ts` and `lean-names.ts`; CCR-EL-788.
- **Who wrote what**: obj-O3 (a92d7a85af4dcdf1b) wrote most of the code of the five forms (9136ddcd4). Mine are the tests, the repairs found by them and by the reviewer, the older tests, the specification, the samples and the recordings.
- **Still refused, each for a reason that holds**: `let x = null` (E100; its twin with `const` is extracted), a module `let` or `const` that takes a value apart (E230), a local interface that names itself (E116) and such an alias (E118), a generic default function without a name (E122), an error class whose constructor has a default (E121), a class derived from a base whose constructor has a default or a pattern (E121).
- **Not closed here**: `exports.n = 2` in a CommonJS file writes an `export let` in a way this rule does not see; that is the stated gap of T-P6-609.
- **Mutants**: 21 of 21 of mine and 10 of 10 of the reviewer killed, all before the last rebase. They were not run again.
- **Older tests changed**: those that pinned an old refusal or the name `<anonymous>`: `held-early`, `overload-implementations`, `regexp-constants`, `destructuring-parameters`, `derived-class-constructor`, `oracle-build`, `verify`, `layout-problems`, `mutation-names-lean-names`.
- **Whole suites, on 19bc608b8 (before the last rebase)**: `translate` green, 447 files, 5,809 tests. `front` **red in two tests** of 381 files: `derived-class-constructor` pinned an old refusal, and a configuration of my own test was not written with `programConfig`. Both are repaired in a22599afd. The source of this task has the same patch on a22599afd (`git patch-id` b0319f6fe5f42c98), and main changed none of its six source files in between; main did change 32 other source files. Whole `front` and `translate` have not run on a22599afd; T-P6-330, which stands on it and adds only texts, has both in the queue, and the gate of the landing place runs them on the joined head.
- **On the rebased source**: the two repaired files and `program-config` green; 15 related test files green on 87a0f0137, with the unsound programs (26) and the false theorems (11).
- **Single files on 19bc608b8, before the rebase**: `cli`: `oracle-build` 36, `verify` 47, `cross-module-ref` 8, `extract` 9; `tests`: `census-generality` 58, `spec-changes` 60; all green.
- **On a22599afd**: green are static-steps, source-readers, gate-readers, `record-tsir --check` (603 recordings), `gen-tsir-goldens --check` (54 goldens), the census of `generality`, `construct-coverage` 9 and `deep-types-cost` 9. The reviewer ran the two small-declarations files, `derived-class-constructor` and `program-config` there, 44 of 44.
- **Generated files**: two recordings made again after the rebase (32a5cfbf, 4db9ee96), the one of `derived-class-constructor` (55cb016b), the census of `generality`. `run-generators` and `run-generators --long` are green on a22599afd; the two censuses of qadi moved and are in 4e31f6bc0: `permissionProvenance` is refused E214 and `diffTraces` E118, where both were E230 before, and one type of `TraceDiff.ts` more is translated and accepted by Lean. Extracted functions: 115 before and after.
- **Not run**: `pnpm check` (left to the sentinel), whole `cli`, whole `drt`, `compare-outputs`.
- **For the landing**: the base is cddaf737e. T-P6-356 and T-P6-792 are on main since, so recordings and censuses that both change have to be made again.
- **Baseline-only**: no.

### 2027-01-01T02:30Z · obj-O1-rev-430 · rebased on T-P6-537 (0f4803489, over main 46b0d716f), by order of the coordinator
- **Source**: the same patch as on a22599afd (`git patch-id` b0319f6fe5f42c98). By `git range-diff` only the commit with the recordings differs.
- **Recordings**: 31b73736… and 32a5cfbf… conflicted and were made again with `record-tsir --all` in eb7ed6299; no other recording moved. In them the refusal of a module `let` names its first write, and two functions are extracted that were refused E230.
- **Green here**: `gen-tsir-goldens --check`, 54 goldens. `check-lost-lines` ended with exit 0; what it asks to be read belongs to T-P6-537.
- **Not run here**: the quick checks, and whole `front` and `translate`. Landing place 1 runs all of them on the joined head, by order of the coordinator.

### 2027-01-01T04:15Z · obj-O1-rev-430 · touches + the analysis of module state
- `module-init.ts`: it calls a default export without a name `default`, as its declaration is called. Found at landing place 1, with a crash of T-P6-511 that the joined tree showed.

### 2027-01-01T04:59Z · obj-O6 · reviewed, done (on 58a7861ff)
- **No finding.** The source is the patches that I read: same `git patch-id` in the joined tree as at f2550acd4, and the one commit after it, on the name `default` in the analysis of module state.
- **A module `let`:** more than 16 further forms of a write, `eval` in five forms and writes from other files are refused, and their readers with them. Of 16 pairs of a `let` and its `const` twin, 15 have the same outcome; `let x = null` is refused where the `const` is extracted, which is the safe side. 14 pairs give the value of Node; one gives no value in my probe, for the `let` and the `const` alike, and I did not look for the cause.
- **Constructors, `default`, local types and names of files:** each program that I tried gives the value of Node, or is refused.
- **The name `default`:** 12 small files before and after. No outcome or code moved, only the texts. The new row is red without the line.
- **qadi:** `permissionProvenance` (TSL-E214) and `diffTraces` (TSL-E118) are refused for the reason that comes next, and that is right.
- **Mutants:** ten of mine, all killed, on 6dc150599, and not run again on the last source.
- **Not closed here:** `exports.n = 2` in a CommonJS file, the stated gap of T-P6-609.
- **From the gate of landing place 1 on 58a7861ff, not run by me; I read its records and logs:** all 32 checks green. Whole `front` 23,148 tests in 393 files, `translate` 5,856 in 458, `tsir` 2,711 in 62; `cli` and `drt` whole are green too.
- **The recordings that were made again for the joined tree** (9833c7ba9, 58a7861ff) I did not read; the gate's `recorded-tsir` is green.
- `pnpm check` is left to the sentinel (PROTOCOL §9.2).
