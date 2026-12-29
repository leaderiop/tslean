---
id: T-P6-287
title: "An object literal that spreads one of two literals (`{ a: 1, ...(x ? { b: x } : { b: false }) }`) crashes the translator"
phase: P6
lane: front
status: done
owner: obj-O5
claimed_at: 2026-12-29T15:25Z
size: S
priority: normal
depends_on: [T-P6-263, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/lower/expr/object.ts"
  - "packages/front/src/lower/expr/object-type.ts"
  - "packages/front/test/conditional-spread-of-literals.test.ts"
  - "packages/translate/test/conditional-spread-of-literals.test.ts"
  - "packages/translate/test/fixtures/conditional-spread-of-literals/**"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
  - "spec/changes/CCR-EL-632.md"
  - "fixtures/README.md"
  - "packages/translate/test/recorded/**"
  - "vitest.config.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-632
---

# T-P6-287 — an object literal that spreads one of two literals

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by `wf185-impl-T-P6-227`, which met it in a generated probe. It is loud, never a wrong value, but it stops the whole translation, and it is older than T-P6-227.

## Goal
An object literal with a conditional spread is the record its position demands.

## Why
```ts
type R = { readonly a: number; readonly b: boolean }
export function f(x: boolean): R { return { a: 1, ...(x ? { b: x } : { b: false }) } }
```

The checker gives the literal the type `{ b: true; a: number } | { b: false; a: number }`: `x` is `true` in the branch taken when it holds. Both members have a literal `b`, so the front end reads the type as a union tagged by `b` (`UnionTrueFalse-…`) and gives it to the `spreadMerge` node, where the position demands `R`. `emitSpreadMerge` then throws `ts-lean internal error: spreadMerge needs a record type`. The same happens with `{ ...(x ? { a: n, b: x } : { a: 1, b: false }), a: 2 }`, returned or assigned. With a variable on one side (`x ? o : { … }`) the type is `R` and the literal is translated.

## Read first
- The end of `lowerObjectLiteral` in `packages/front/src/lower/expr.ts` (`landedType`, `recordContext`, `demandedRecord`); `emitSpreadMerge` in `packages/translate/src/expr.ts`; `packages/translate/test/emission-throw-sweep.test.ts`, which lists the throw

## Instructions
1. Record the failure red: the two forms above, returned, assigned, passed as an argument, held in a list, and in a position that demands nothing (`({ … }).a`).
2. Give the literal the record its position demands whenever its sources fit that record. Where nothing demands one, give it the record of the joined fields, or refuse it with a code of the front end. A literal that lands at a union the program declares keeps its meaning: probe `{ k, ...(x ? { … } : { … }) }` at a tagged union.
3. No TSIR the front end emits may reach the throw.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/conditional-spread-of-literals.test.ts packages/translate/test/conditional-spread-of-literals.test.ts` → exit 0, red before the fix: the TSIR of each form, and Node-vs-Lean rows
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A field that nested literals give twice: T-P6-283.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T15:56Z · wf190-impl-T-P6-287 · not claimed; plan amendment (PROTOCOL §8.1 rule 3)
- `depends_on` += T-P6-263: it rewrites the function this task changes (`literalRecordType`, `demandedRecord`, `writtenTag`), and this task is built on it. It was in review, and the shares of the hub `packages/front/src/lower/expr.ts` were taken, for the two hours this agent waited.
- A finished draft, on cfa0e1123 (the branch of T-P6-263): `/home/yopu/.local/state/tslean-drafts/T-P6-287/all.patch`, with the mutants (`mut.py`) and the claim script (`claim.sh`). Its tests pass there; it is not reviewed, and not run on `main`.
- The claim adds to `touches`: `packages/front/test/spread-with-an-empty-array.test.ts` and `packages/translate/test/fixtures/spread-with-an-empty-array/refused.ts` (T-P6-263 pins `tagSides` and `tagOneSide` as refused; the draft translates them).
- Limits of the draft: T-P6-346 (a property that may fail before the test) and T-P6-347 (a field that both sides give); a tag typed as a union of literals is T-P6-338.

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/object.ts`, `expr/object-type.ts`, `expr/landing.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.

### 2026-12-29T15:25Z · obj-O5 · claimed, with T-P6-283 in one branch (PROTOCOL §16)
- On the coordinator's order while T-P6-490/533 wait. Branch `tsl/O5-literal-spreads`, worktree `../tsl-O5-changed-built-in`.
- `object.ts` and `object-type.ts` are also in the `touches` of T-P6-371 (obj-O2), which moves imports in nearly every file of the front end. This task changes the literals only, and whichever lands second rebases.

### 2026-12-29T17:02Z · obj-O5 · handoff (review)
- **Tree:** as T-P6-283, code 403e5259f. CCR-EL-632, EL-COMP-016.
- **On main the throw was gone** (T-P6-462): the literal became a conditional at the union that the checker makes of the sides, and the translator refused to convert that to the record (`TSL-E512`); in a held literal or a list it was `TSL-E305`.
- **Rule:** a type of the checker that names no record is not the type of the record built (`literalRecordType`), so the record the position demands is asked. Where the position demands a tagged union, `literalAtUnion` builds the member of that union first, and the one of the checker's union only when that gives nothing. The draft lowered the literal once for each side; T-P6-462 does that part already, so little of the draft is left.
- **`satisfies` demands nothing** (`isDemanded`): `const r = { … } satisfies R` keeps the type of the literal. The first version of this change refused it, where main translates it; `satisfiedRecord`, `satisfiedTag` and `satisfiedFixed` are the rows.
- **Stays refused, `TSL-E214`:** a call, a function or an assertion beside a conditional that decides the tag (`tagClosure`, `tagFunction`, `tagAssumed`, `tagOrder` and the `mayFail…` rows): T-P6-462 writes these sources in both arms. The draft of wf190 translated the first four.
- Mutants, tests and what is not run: the entry of T-P6-283.

### 2026-12-29T17:18Z · obj-O1-rev-430 · review → done (head e6bcf5e35)
- **Did:** read the change whole, with T-P6-283; the tree, probes, mutants, commands and what is not run are in the entry there.
- **Acceptance:** the first three boxes are met. The generated literals include conditional spreads at a record, at a tagged union, below a `satisfies` and in a local without a type.
- **`isDemanded`:** a mutant that lets a `satisfies` demand is killed by `satisfiedRecord` in the Lean test; the front test alone does not see it.
- **Limits:** a call, a function or an assertion beside a conditional that decides the tag stays refused (`TSL-E214`), as on main.
- **Valid for:** this head, and one move in which range-diff shows only "=".

### 2026-12-29T23:06Z · obj-O1-rev-430 · confirmed on the base of place 2, done (head 8093b1470)
- The entry of this time in T-P6-283 is for both tasks. **Whole suites: in the gate** (PROTOCOL §9.2).
