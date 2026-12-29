---
id: T-P6-252
title: "A refusal names a local by the id its emission uses (`some#0`, `x#2`), which the source does not contain"
phase: P6
lane: translate
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-29T14:26Z
size: S
priority: normal
depends_on: [T-P6-360]
human_gate: null
touches:
  - "packages/translate/src/backward-mode.ts"
  - "packages/translate/src/effect.ts"
  - "packages/translate/src/expr/arguments.ts"
  - "packages/translate/src/expr/call.ts"
  - "packages/translate/src/expr/lambda.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/model-run/expr/call.ts"
  - "packages/translate/src/model-run/expr/var.ts"
  - "packages/translate/src/refusal.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/effect-gen-emission.test.ts"
  - "packages/translate/test/funs.test.ts"
  - "packages/translate/test/mutation-model-run-exprs.test.ts"
  - "packages/translate/test/mutation-stmt-backward.test.ts"
  - "packages/translate/test/mutation-stmt-funs.test.ts"
  - "packages/translate/test/ownership-under-emission-names.test.ts"
  - "packages/translate/test/refusal-names-the-source-local.test.ts"
  - "packages/translate/test/support/backward-module.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-252 — a refusal names the local of the source

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf183-impl-T-P6-246. Older than that task. Loud: only the text of a refusal is wrong.

## Goal
A refusal names a local as the source spells it.

## Why
A declaration is emitted from a function whose local ids were chosen for Lean (`withEmissionNames`), and some refusals print that id. Measured on the module of `packages/translate/test/support/backward-module.ts` with `c` respelled `some`:
- `useTry`: TSL-E505 "the `try` statement assigns `some#0`, declared outside it, …" (`stmt.ts`);
- `bumpShared`: TSL-E501 "writes its parameter `some` (l:some#0), …" (`backward-mode.ts`; `funs.ts` prints the same id).

Read in the code, not measured: two refusals of `expr.ts` print `ctx.lean.local(…)` (the omitted argument of a call, the update of a local in place). A shadowing local is printed `x#2` in the same way.

## Read first
- `packages/translate/src/scoped-names.ts`: `withEmissionNames`
- `packages/tsir/src`: `idName`
- `packages/translate/test/ownership-under-emission-names.test.ts`: its comparison of the refusals reads `some#0` as the plain name

## Instructions
1. Red first: the measured cases, a shadowing local, and the two of `expr.ts`.
2. One helper spells a local in a message; every refusal that prints a local uses it. Find them all by their use of `lean.local` and of a raw id in a message.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/refusal-names-the-source-local.test.ts` → exit 0, red before the fix
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The emitted Lean names.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/call.ts`, `expr/rebinding.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-29T14:38Z · obj-O7-rev-421 · claimed → review
**One helper:** `inSource` in `refusal.ts` spells ids in a message through `idName`; two bindings of one spelling are named once. A parameter is still named by its declared `name`; the id in brackets after it (`(l:some#0)`) is gone.
**Where an id or a Lean name was printed:** the `try` that assigns a local (`stmt.ts`, two refusals); the written, escaping and stray parameters (`backward-mode.ts`); a parameter passed on (`funs.ts`); a call that omits an argument, one whose arguments have no place, one of an `unknown` value (`expr/call.ts`); an update in place (`expr/arguments.ts`); a write-back from a lambda (`expr/lambda.ts`; not in the task text, found by the row that reads every refusal of the backward-mode module); a function value called in an Effect computation (`effect.ts`); three reasons of the model run (`model-run/expr/call.ts`, `var.ts`). `expr/rebinding.ts` prints no local and is not changed.
**Red first:** with the old messages 10 of the 11 rows of the new test are red; the eleventh is the helper's own.
**Ran:** all of `packages/translate`, 405 files: one test red, which quoted the old text; repaired, and its file is green (15). `gen-corpus-lean --check`: 161 files identical. Both test files that were written or reshaped have no type error under the check of T-P6-606.
**Mutants by hand, killed:** each spelling once (2 rows red); the number not removed (10); the prefix not given back in `stmt.ts` (3) and in `expr/lambda.ts` (1).
**Tests that quote a message** were changed to the new text; `respelled` moved from `ownership-under-emission-names.test.ts` to `support/backward-module.ts`, as both tests use it.
**Left as it is:** two refusals of `effect.ts` and `expr/call.ts` print the full id of a DECLARATION (`v:<file>#<name>`), which says the file. Messages of the front end can print a raw local id too ("widening of l:h to …", `predicate-over-a-present-undefined.test.ts`); that is another package and not in this task.
**After the gate part source-readers:** the helper takes a list; as spread arguments an input-sized list went into a call, which `spread-calls.test.ts` refuses (T-CHK-16).

### 2026-12-29T14:44Z · obj-O1-rev-262 · review → done
- **Approved:** 1eedb8976, on `tsl/T-P6-252-reviewed`.
- **Is a place missing?** I searched `packages/translate/src` by myself, for every use of `lean.local` and for every refusal that prints an id, a callee or a name: none left that names a local. The other uses of `lean.local` make Lean text. A name that a refusal takes from `name` (a parameter, a `let`) is the source's own, since `withEmissionNames` changes the ids only.
- **Who reads the old texts?** Outside `packages/translate` nothing quotes or parses them.
- **Agreed:** the id in brackets after a parameter said nothing more than its name; the full id of a declaration stays, as it says the file; the messages of the front end are another task.
- **Ran on 1eedb8976:** the 113 test files of the package that name TSL-E500, E501, E505 or "undecided": 2175 of 2175. The branch joins main without a conflict.
- **Not run by me:** the gate, the rest of the package, `gen-corpus-lean --check`.
