---
id: T-P6-283
title: "A field that nested object literals give twice (`{ ...{ ...o, b: x }, b: y }`) is emitted twice in one structure update, and the module fails in Lean"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2026-12-29T15:25Z
size: S
priority: normal
depends_on: [T-P6-263, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/lower/expr/object.ts"
  - "packages/front/test/field-given-twice.test.ts"
  - "packages/translate/test/field-given-twice.test.ts"
  - "packages/translate/test/fixtures/field-given-twice/**"
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/test/field-given-twice.test.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
  - "spec/changes/CCR-EL-631.md"
  - "fixtures/README.md"
  - "packages/translate/test/recorded/**"
  - "packages/front/test/literal-at-a-union.test.ts"
  - ".reports/tsl/census/qadi-e2e.json"
  - "vitest.config.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-631
---

# T-P6-283 — a field that nested object literals give twice

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by `wf185-impl-T-P6-227`, which met it in a generated probe. It is loud, never a wrong value, and older than T-P6-227.

## Goal
An object literal that spreads object literals is the record JavaScript builds, whatever fields they share.

## Why
```ts
type R = { readonly a: number; readonly b: boolean }
export function i(o: R, x: boolean): R { return { ...{ ...o, b: x }, b: !x } }
export function h(o: R, x: boolean): R { return { ...o, ...{ b: x }, ...{ b: !x } } }
```

Both are extracted and emitted as `{ o with b := x, b := (!x) }`. Lean answers ``field `b` has already been specified``, so the whole module fails. `lowerObjectLiteral` flattens the literals it spreads into one list of sources, and joins the fields of them all in the `fields` of one `spreadUpdate`: a name may come twice. TypeScript refuses the direct form (`{ ...o, b: x, b: y }`, TS1117, and TS2783 for a property a later spread replaces), so only nested literals reach it.

## Read first
- `lowerObjectLiteral`, `collectSources`, `spreadSources` and `isTotalPure` in `packages/front/src/lower/expr.ts`; the `spreadUpdate` and `spreadMerge` cases of `packages/translate/src/expr.ts`; `ExprField` in `packages/tsir/src/schema.ts`

## Instructions
1. Record the failure red: the two functions above, a field given three times, one given before and after the base, and the same in a literal with no other spread (`{ ...{ a: 1, b: x }, b: y }`) and in a `spreadMerge`.
2. A field has one value in TSIR: the last one given, in the place of the first in the key order (ECMA-262 §7.3.7). The value it replaces is still evaluated by JavaScript: drop it only when `isTotalPure` says that nobody can tell, and keep its evaluation, or refuse, when it may fail or throw.
3. Decide whether the validator of TSIR should reject a field name given twice, so that the next producer cannot do this.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/field-given-twice.test.ts packages/translate/test/field-given-twice.test.ts` → exit 0, red before the fix: the TSIR of each form, and Node-vs-Lean rows
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The order of the keys of a record: a Lean structure has none.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T17:59Z · wf190-impl-T-P6-283 · not claimed; plan amendment (PROTOCOL §8.1 rule 3)
- `depends_on` += T-P6-263: it rewrites `lowerObjectLiteral`, the function this task changes, and this task is built on it. It was in review, and both shares of the hub `packages/front/src/lower/expr.ts` were taken at the end (T-P6-263, T-P6-293), for the two hours this agent waited.
- A finished draft, on cfa0e1123 (the branch of T-P6-263): `/home/yopu/.local/state/tslean-drafts/T-P6-283/all.patch` (code, tests, fixture), `docs.py <ccr number>` (EL-COMP-005 §6, `spec/README.md`, `fixtures/README.md`), `claim-283.sh` and the mutants `mut.py`. Its tests pass there; it is not reviewed, and not run on `main`.
- The claim adds to `touches`: `packages/tsir/src/schema.ts`, `packages/tsir/test/field-given-twice.test.ts`, `spec/components/005-tsir-v0.md`, `spec/README.md` (instruction 3: yes, every decoder refuses a list of fields that gives a name twice), and reserves a CCR.
- The order of the fields of an `object` is read as that of the keys (`JSON.stringify` of a literal), so the last value takes the place of the first, except where that moves an evaluation somebody can see: then the literal is a `spreadMerge` of several `props` groups.
- T-P6-287 changes the same function and depends on T-P6-263 too: whichever of the two is claimed second needs an edge to the other. This draft builds new `when` sources (`joinedProps`, `withoutReplaced`), and the draft of T-P6-287 finds the conditional of one by its identity (`SPREAD_CONDITIONALS`): the second to land carries the entry over.

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/object.ts`, `expr/total-pure.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.

### 2026-12-29T15:25Z · obj-O5 · claimed, with T-P6-287 in one branch (PROTOCOL §16)
- On the coordinator's order while T-P6-490/533 wait. Branch `tsl/O5-literal-spreads`, worktree `../tsl-O5-changed-built-in`.
- `object.ts` and `object-type.ts` are also in the `touches` of T-P6-371 (obj-O2), which moves imports in nearly every file of the front end. This task changes the literals only, and whichever lands second rebases.
