---
id: T-P6-252
title: "A refusal names a local by the id its emission uses (`some#0`, `x#2`), which the source does not contain"
phase: P6
lane: translate
status: claimed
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
- [ ] `npx vitest run packages/translate/test/refusal-names-the-source-local.test.ts` → exit 0, red before the fix
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The emitted Lean names.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/call.ts`, `expr/rebinding.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.
