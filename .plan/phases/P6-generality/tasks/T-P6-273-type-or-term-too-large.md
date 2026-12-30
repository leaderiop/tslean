---
id: T-P6-273
title: "A type of some 250 members, or a term nested to the limit of the source, is emitted and rejected by Lean"
phase: P6
lane: translate
status: claimed
owner: obj-O6
claimed_at: 2026-12-30T11:51Z
size: M
priority: normal
depends_on: [T-P6-234, T-P6-227, T-P6-242, T-P6-360, T-P6-698]
human_gate: null
touches:
  - "packages/translate/src/elaboration.ts"
  - "packages/translate/src/translation.ts"
  - "packages/translate/src/large-types.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/test/declaration-too-large.test.ts"
  - "packages/translate/test/core-name-guard.test.ts"
  - "packages/translate/test/support/core-heads.ts"
  - "packages/translate/test/fixtures/declaration-too-large/**"
  - "fixtures/README.md"
  - "packages/translate/test/recorded/**"
  - "vitest.config.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-273 — a type or a nested term too large for Lean fails the whole module

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf182-impl-T-P6-234, from its probes. Loud: the whole module fails in Lean.

## Goal
A type of any number of members, and a term nested as deep as the front end reads, is Node's value in Lean, or a refusal located at its declaration.

## Why
T-P6-234 made the forms that TypeScript writes on one level, and the chains of `+` and `? :`, terms whose depth does not grow. Two families are left (Lean 4.34.0, `maxRecDepth` 512; the module fails at each of the second column):

| Form | Passes | Fails | Lean's reason |
|---|---|---|---|
| a record of n fields, declared only | 250 | 300 | recursion depth, in its `structure` |
| a tuple of n members, built or read | 250 | 300 | recursion depth: the product nests |
| a union of n tagged variants | 200 | 250 | the tag of a constructor is too big for the compiler |
| `!!…!b`, n times | 140 | 180 | recursion depth |
| `c ? (c ? (…) : y) : y`, n levels of source | 180 | 220 | recursion depth |

`funs.ts#elaborationDepth` counts the elements of a `do` block, not the depth of a term in one of its lines, and nothing measures a type.

## Read first
- `packages/translate/src/funs.ts`: `tooDeep`, `elaborationDepth`
- `packages/translate/src/type-decls.ts`; `packages/translate/src/unions.ts`
- `packages/translate/test/concatenation-of-many-parts.test.ts`: the control that emits unchecked

## Instructions
1. Record each row red, and the neighbours: a type alias of a function of many parameters, `JSON.stringify` of a tuple, `===` of records, a member read at the end of a tuple.
2. Prefer an emission Lean takes. Where there is none, refuse the declaration, with one estimate of the depth of a term for every declaration, a pure constant included, and its dependents by the usual code.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/declaration-too-large.test.ts` → exit 0, red before the fix, with a row below and above each limit
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rules are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A list literal of many elements (T-P6-256).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/emit.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-30T13:42Z · obj-O6 · plan amendment (PROTOCOL §6.3), with the coordinator's decision on the emission
- The one file that needs it allows Lean more depth (`set_option maxRecDepth`), by the size of what it holds and with an upper bound; two limits of Lean's compiler, 244 variants and 256 fields, are located refusals. `touches` names the modules where this is written: `elaboration.ts`, `translation.ts`, `large-types.ts`, `oracle.ts`.
- `depends_on` += T-P6-698: the branch stands on it.
