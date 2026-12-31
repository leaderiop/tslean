---
id: T-P11-22
title: "Generics that read fields, compare or call generics: an explicit dictionary"
phase: P11
lane: translate
status: todo
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P11-21, T-P6-360]
human_gate: null
touches:
  - "packages/front/src/mono.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/expr/call.ts"
  - "packages/translate/src/expr/lambda.ts"
  - "packages/front/test/generic-dictionaries.test.ts"
  - "packages/front/test/fixtures/generic-dictionaries/**"
  - "packages/translate/test/generic-dictionaries.test.ts"
  - "packages/translate/test/fixtures/generic-dictionaries/**"
  - "fixtures/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P11-22 — Generics that read fields, compare or call generics: an explicit dictionary

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
`T extends { id: string }` gets a getter, `===` gets JavaScript's equality.

## Why
`NaN` differs from Lean's equality, so an instance of `BEq` is not enough without its law.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.4
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/mono.ts`
- `packages/translate/src/funs.ts`
- `packages/translate/src/expr.ts`

## Instructions
1. The dictionary has only what the body uses. It holds functions, never a claim about `T`'s other fields.
2. Polymorphic recursion works: the dictionary is an argument.
3. Overloads: one definition whose result type depends on the chosen signature, checked for each.

## Acceptance criteria
- [ ] a generic that calls a generic, one with a callback and one with a bound equal Node at three types
- [ ] `npx vitest run packages/front/test/generic-dictionaries.test.ts packages/translate/test/generic-dictionaries.test.ts` → exit 0, red before the change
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

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/call.ts`, `expr/lambda.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-31T20:23Z · obj-O7 · measurement (no change of the criteria)
- **Known instances are served by copies.** A call with known type arguments, and a call of a generic in its own body (T-P6-327), get a copy for each instance. The dictionary must give the same values as such a copy.
- **A call of another generic is still refused (TSL-E122)**, also where the instance of the caller is known. The first criterion is not met by the copies.
- **Handing the caller's instance on frees no function today.** A trial on 197898452 (not committed) gave the called generic an instance for each instance of its caller, in chains too. Functions that are not refused by the front end, before and after: qadi core 486 and 486, zod 143 and 143, tempo 163 and 163, std-semver 62 and 62, compare-versions 11 and 11. luxon is refused whole.
- **Why.** In qadi core 7 generics can be reached from a known instance; in zod and the others none. The bodies of the 7, written without type parameters and with known types, are refused for other reasons: `walk` and `foldTreeBy` TSL-E113, `foldTree` TSL-E217 (it calls `walk`), `encodeSpan` TSL-E230, `annotateQuestion`, `annotateAnswer` and `catchPortDefect` TSL-E401. So these come first; the threshold for a task of its own was 3 functions.
- **A condition for the handoff, from the coordinator.** TypeScript gives `t && b` the type of `b` for a `t` of type `T`, so the test on `t` is easily lost. Functions with `...(t && { k })` that go through a second generic are refused only by TSL-E122 today. When this task lets them in, run them against Node, together with the other generic programs of the same author: `gaps/s790-first.mjs`, `gaps/s790-tests.mjs`, `gaps/g-cross.mjs` and `gaps/g-kinds.mjs` (with `CALLS=1`), `locals-and-order/s-generic.mjs` in `/home/yopu/Project/Perso/tsl-O1-programs/`. T-P6-790 has to be in the tree, or the translator refuses most of them. Look at the number of refused functions too: 0 wrong values say nothing when nothing is accepted.
