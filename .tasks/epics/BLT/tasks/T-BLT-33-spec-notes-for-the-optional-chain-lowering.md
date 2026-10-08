---
id: T-BLT-33
title: "Spec notes for the optional-chain lowering: the in-chain `!` is a recorded assumption that does not fail the model, and the TSL-E500 refusals of T-BLT-12 (two, for a chain call) and T-BLT-15 (two, for a nested option and an array of `T | null`) are in the spec 008 trigger list"
phase: BLT
lane: translate
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-BLT-12, T-BLT-15, T-BLT-25]
human_gate: null
touches:
  - "spec/components/016-construct-coverage.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "packages/translate/test/nonnull-in-chain.test.ts"
  - "packages/translate/test/fixtures/nonnull-in-chain/**"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve in the claim commit (normative spec text changes): `grep -rhoE 'CCR-EL-[0-9]+' .tasks .plan spec | sort -u | tail -3`, plus 1
decision: [D-03]
findings: [C03.40]
fulfils: []
relates: [T-BLT-12, T-BLT-15, T-BLT-19, T-BLT-31, T-CHK-06, T-FLOW-05]
---

# T-BLT-33 — Spec notes for the optional-chain lowering and the T-BLT-12 / T-BLT-15 refusals

> **Filed 2026-10-08 under PROTOCOL §6 step 5 / §6.5** from the T-BLT-12 reviewer's "Open" item 3 and the implementer's item 4 (merged on `main` @ 7b41ee7e; `[claude-gapfiller2]`). **Checked first:** `rg -n "nonNull|in-chain|optional-chain receiver" spec` finds the `NonNullExpression` row of spec 016 (one line, no chain case), spec 008's conversion paragraph (the plain `x!` is "a model failure on `none`") and no mention of the two refusals T-BLT-12 added; `rg -n "optional-chain|nonNull" .tasks/epics/*/tasks/*.md` finds no open spec-doc task (T-BLT-19 is the `tsir/0.3` text, T-CHK-28 is spec 011). Two documentation items, one CCR, so one task.

> **Amended 2026-10-08 (PROTOCOL §6.5, `[claude-gapfiller3]`, task still `todo` and unclaimed) from the T-BLT-15 reviewer's "Open" item 1** (merged on `main` @ c1f16e31): T-BLT-15 added two more `TSL-E500` refusals (an expression of type `Option (Option _)`; a read of an array whose elements are `T | null`) and its implementer left the spec 008 trigger-list clause to this task ("it owns 008's E500 notes for the chain lowering"). Same CCR, same two spec files, so they join Goal 2, Deliverable 2, the test and the probes below; no new task. `depends_on` gains T-BLT-15 (done), whose refusals the clause describes. **Checked first:** `rg -n "nested option|Option \(Option|elements are" spec/components/008-tsl-diagnostics.md` finds no mention; EL-COMP-014 1.9 §3 "Element options" (CCR-EL-224) states the join, not the refusals.

## Goal
1. Spec 016's `NonNullExpression` row (and the sentence under the table that explains it) says what `x!` does in each position: for a plain operand it is `assumeCast` with a `nonNull` assumption and the Lean model **fails** on `none` (spec 008's conversion paragraph); **inside an optional chain** (`o?.a.find(f)!.toFixed()`) it is the same recorded assumption, but the chain plumbing absorbs it: a present chain whose member returns `undefined` yields `none` in Lean where Node throws a `TypeError` on the next member access. The assumption is the user's (`a:nonNull` in the report), the divergence is exactly the assumption being false, and the Lean result is `undefined`, not a model failure.
2. Spec 008's `TSL-E500` trigger list names the four refusals T-BLT-12 and T-BLT-15 added. T-BLT-12's: a method call through an optional chain whose receiver is a tuple (the array members do not apply to a product; this is the existing "array method on a tuple receiver" trigger, now also stated for the chain spelling), and an optional-chain call whose recorded type is neither an option nor `undefined`/`void`/`null` (the chain's value cannot be anything else; reachable only from hand-built TSIR). T-BLT-15's: an expression (or an array element) whose type is an option of an option, `Option (Option _)` (JavaScript has one `undefined`, so the model has one absent value per type; the front never records one, reachable only from hand-built TSIR), and a read (`xs[i]`, `xs.at(i)`, `xs.find(f)`) of an array whose elements are `T | null`, because `null` is not the missing index and a join would conflate the two (the front already refuses `T | null | undefined`, `TSL-E123`; `(T | null)[]` reads as an opaque external for `.at()`).
3. A test pins the documented behaviour so the sentence cannot go stale.

## Why
- Verified on `main` @ 4db179b9 (scratch, `extractProgram` + `translate()`): `o?.a.find((x) => x > t)!.toFixed()` emits the chain `match`, then `-- assumeCast a:nonNull.1` as a comment, then the second `match chain_3 with | none => pure none | some v => toFixed v`: no `getDM`. The plain `xs.find((x) => x > t)!.toFixed()` emits `findM_9.getDM (failModel ModelError.unsupported)`. So the two positions differ, and nothing says so. Sound as an assumption (a `nonNull` assumption is a claim by the author, recorded in the register), but a reader of the spec would assume the plain `x!` rule and be wrong.
- Why not make the in-chain `!` a model failure: the chain's single `Option` carries both "the chain was absent" (`o` is `undefined`: `undefined` flows through the `!` to the end, ECMA-262 §13.3.9, the whole expression is `undefined`) and "the member returned `undefined`" (the `!` is false). The Lean carrier cannot tell them apart without a nested option, which T-BLT-15 forbids (one absent value, spec 008 `TSL-E123`). A failure on `none` would make the absent chain fail, which is wrong. The note is the complete answer; the alternative is rejected here, with this reason, not deferred.
- T-BLT-15's two refusals are `expr.ts` `assertNoNestedOption` ("has a nested option type (`Option (Option _)`)") and `elementOptionOf` ("over an array whose elements are `T | null`"); tested by `nested-option.test.ts` ("the structural guard", rows `(1)` to `(3)`) and, like T-BLT-12's, absent from the spec 008 list; the T-BLT-15 reviewer's Open 1 asks for the clause.
- T-BLT-12's two named refusals are in `packages/translate/src/expr.ts` (`emitOptionalChainCall` callers) and tested (`optional-chain-calls.test.ts`), but absent from the spec 008 list; the implementer and the reviewer both said a one-clause addition needs a CCR.

## Findings addressed
- C03.40: closed.

## Decision
- **D-03** (rows decide; the translator plumbs): nothing re-decided. Documentation only, plus a pin test. The wording above is the binding content; the implementer may improve the prose but not the facts.
- PROTOCOL §8: one CCR, reserved in the claim commit (`ccr:`), prepended to the Change History of `spec/README.md`, with a citation in the Change History of at least one other touched spec document (016 and 008).

## Read first
- `spec/components/016-construct-coverage.md` (the `NonNullExpression` and `AsExpression` rows, the `OptionalChain`-related rows, Document Control conventions) and `spec/components/008-tsl-diagnostics.md` (the Translator block, the `TSL-E500` row, the conversion paragraph that names the non-null unwrap).
- `packages/translate/src/expr.ts`: `emitOptionalChainCall`, the `assumeCast` case, the two refusal messages (`rg -n "optional-chain receiver" packages/translate/src`).
- T-BLT-12's handoff (reviewer entry, Open 3 and 4) and `packages/translate/test/optional-chain-calls.test.ts` (the refusal rows `badLib`, `pairLib`, the tuple receivers).

## Deliverables
1. Spec 016: the `NonNullExpression` row extended by one sentence (or a note under the table) with the chain case as in Goal 1; the document's Revision bumped and a Change History entry citing the CCR.
2. Spec 008: the `TSL-E500` trigger list gains the four clauses of Goal 2 (T-BLT-12's two, T-BLT-15's two); Revision bumped and an entry citing the CCR (the table is append-only, the row text is edited in place).
3. `spec/README.md`: a Change History entry `<rev> (<date>): CCR-EL-NNN — T-BLT-33 ...` (forensic narrative), Revision bumped.
4. `packages/translate/test/nonnull-in-chain.test.ts` + `fixtures/nonnull-in-chain/input.ts` (non-spawning: translates and reads the emitted text; imports the fixture in Node for the value rows):
   - `bangFind(o: { a: number[] } | undefined, t: number): string | undefined = o?.a.find((x) => x > t)!.toFixed()`: Node with `o` absent → `undefined`; with a hit → the string; with a miss → throws a `TypeError`. The emitted Lean contains the `-- assumeCast a:nonNull` comment inside the chain's `some` arm and NO `getDM` between the member and the next call (the documented absorption).
   - `bangPlain(xs: number[], t: number): string = xs.find((x) => x > t)!.toFixed()`: the emitted Lean DOES contain `getDM (TsLean.failModel TsLean.ModelError.unsupported)` (the contrast row).
   - The two T-BLT-12 refusals: a tuple chain receiver and a hand-built non-option chain result are `TSL-E500` with the documented wording (hand-built TSIR through `translate-one.ts`, as `optional-chain-calls.test.ts` does).
   - The two T-BLT-15 refusals, same harness: a hand-built expression typed `option(option(num))` and a read of an array whose element is `T | null` (`index`, and the `Array.at` / `Array.find` rows) are `TSL-E500` with the documented wording. `nested-option.test.ts` keeps its own rows (it is the home of the behaviour); these rows pin that the wording the spec quotes is the wording the code emits, so the spec clause cannot drift from `expr.ts`.

## Interface
Documentation plus a pin test; no code interface.

## Instructions
1. Reproduce the two emissions (above) and the Node `TypeError` in a scratch project; write the test first (it passes on `main`: it pins current behaviour; the control is that it fails when the chain plumbing is changed to unwrap with `getDM`).
2. Reserve the CCR in the claim commit; edit 016, 008, README; run the spec gates.

## Tests replaced (deleted / moved)
- **New at the interface:** `nonnull-in-chain.test.ts`.
- **Deleted:** none. **Kept unchanged:** `optional-chain-calls.test.ts`, `assume-cast` tests, the spec gates.

## Acceptance criteria
- [ ] `pnpm exec vitest run packages/translate/test/nonnull-in-chain.test.ts` exits 0.
- [ ] Mutation probes, each recorded KILLED or SURVIVED: (M1) the chain plumbing unwraps the in-chain `!` with `getDM` (the alternative this task rejects) → KILLED by the "no `getDM` in the chain" row; (M2) the plain `x!` loses its `getDM` → KILLED by `bangPlain`; (M3) the tuple-receiver refusal removed for the chain spelling → KILLED by the tuple row; (M4) the non-option chain-result refusal removed → KILLED by the hand-built row; (M5) the `assertNoNestedOption` refusal removed or its message changed → KILLED by the nested-option row (and `nested-option.test.ts`); (M6) the `T | null` element refusal removed or its message changed → KILLED by the `T | null` row.
- [ ] `rg -n "optional chain" spec/components/016-construct-coverage.md` shows the chain sentence; `rg -n "neither an option" spec/components/008-tsl-diagnostics.md` (or the worded equivalent) shows the second refusal clause; `rg -n "nested option|Option \(Option" spec/components/008-tsl-diagnostics.md` and `rg -n "elements are .T \| null" spec/components/008-tsl-diagnostics.md` (or the worded equivalents) show the two T-BLT-15 clauses.
- [ ] `node spec/scripts/check-registries.mjs`, `node spec/scripts/check-links.mjs`, `node spec/scripts/check-ccr.mjs` and `node spec/scripts/check-doc-examples.mjs` exit 0 (cite the exit codes).
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- **Keep every existing Change History entry;** renumber only your own CCR on a rebase conflict (PROTOCOL §8, T-RUN-04 precedent).
- **Do not claim the divergence is a defect to fix.** It is a consequence of a false `nonNull` assumption, recorded; the sentence must say "Lean yields `undefined`", not "fails", and must say Node throws.
- **A change in T-BLT-31 (forms selected on the payload) must not move the pin:** the `!` handling is T-BLT-12's plumbing, independent of whether the call is a `libCall` or an `extCall`; whoever merges second rebases the test.

## Out of scope
- Making the in-chain `!` fail the model (rejected above, with the reason).
- The `tsir/0.3` text (T-BLT-19), spec 011 (T-CHK-28), and any code change in `packages/translate/src`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
