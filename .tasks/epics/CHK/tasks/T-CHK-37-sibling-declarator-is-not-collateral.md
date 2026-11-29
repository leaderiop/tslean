---
id: T-CHK-37
title: "A refused or panicked declarator never takes its sibling declarators of the same statement with it (lowering and trust scan)"
phase: CHK
lane: front
status: in-progress
owner: wf4-impl-T-CHK-37
claimed_at: 2026-11-29T17:47:54Z
size: S
priority: normal
depends_on: [T-CHK-35, T-CHK-25, T-CHK-23, T-OUT-09]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/trust.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/sibling-declarators.test.ts"
  - "packages/front/test/fixtures/sibling-declarators/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.38]
fulfils: []
relates: [T-CHK-35, T-CHK-20, T-CHK-23]
---

# T-CHK-37 — A sibling declarator is not collateral

> **Filed 2026-10-10 under PROTOCOL §6.5** (`[claude-filer-chk35-gaps]`) from the T-CHK-35 implementer's handoff, "Open" (b), and extended by two reproductions run on main at 73cad51f. **Checked first:** `rg "sibling declarator|collateral" .tasks .plan` finds only the T-CHK-35 handoff; T-CHK-23 owns `refuseUnanswered` but its goal is two mutation survivors, and it does not touch `lower/module.ts`. `depends_on` T-CHK-35 (it adds the per-declarator guard in `lowerModuleConst` and the `trust.ts` change this task generalises; same files), T-CHK-25 (open, lists `lower/module.ts`), T-CHK-23 and T-OUT-09 (both list `extract.ts`; T-CHK-23 also removes or pins the `refuseUnanswered` outcome-holder branch this task edits) so that V8 holds.

## Goal
In `export const a = 1, b = <refused or panicking>, c = 3` the declarators the lowering could handle are extracted, and only the offending declarator is refused, with a diagnostic located at it and naming it. This holds in both places that today decide per statement: the lowering's panic containment (`containFailure` in `packages/front/src/lower/module.ts`) and the trust scan's holder test (`refuseUnanswered` in `packages/front/src/extract.ts`, fed by `scanAnyTypedValues` in `packages/front/src/trust.ts`).

## Why
**Completeness plus a wrong name (sound refusal, wrong declaration).** Both defects are one cause: a statement with several declarators has one span and one contained-failure boundary, so a failure in any declarator is charged to the statement.

(1) **Lowering.** `containFailure` wraps `lowerTopLevel` per STATEMENT. When the lowering of one declarator throws, everything the statement pushed is rolled back and a single refusal is returned for `declarationName(statement)`, the FIRST declarator. Reproduced 2026-10-10 on main at 73cad51f with `extractProgram` (throwaway scripts in the scratchpad, nothing committed), a module holding:

| source | outcomes today | wanted |
|---|---|---|
| `export const m = 1, e: [] = [], n = 3` | only `m` is listed, `refused TSL-E241` (the statement's span); `e` and `n` have NO outcome row and no constant | `m` extracted, `e` refused `TSL-E241` located at `e`, `n` extracted |
| `export const e: [] = [], k = 2` | only `e` listed, refused; `k` has no outcome row and no constant | `e` refused, `k` extracted |
| `export const t1: number = 1, bad = [].concat, t2 = 3` (control) | `t1` and `t2` extracted, `bad` refused `TSL-E116` | unchanged (an ordinary refusal of one declarator is already per declarator) |

`[]` is the T-CHK-20 shape (the checker panics on the type of the empty-tuple expression), so this is a real TypeScript input, not a fault injection. Two defects at once: the clean declarator `m` is reported refused with a message about a panic it did not cause, and `e`/`n` vanish from the outcomes with no diagnostic (a consumer that lists outcomes never learns they exist). T-CHK-35 fixed the same shape for the infinite-literal case only, by a per-declarator check before the first checker query; the general case stays.

(2) **Trust scan.** `refuseUnanswered` holds a declaration by an unanswered node when the declaration's span contains the node's span. The extracted constants of a multi-declarator statement all carry the STATEMENT's span (`ok1` and `ok2` of `export const ok1 = 1, ok2 = 2` both have span 0..29), so an unknown in one declarator holds its clean siblings. Reproduced on main with `probeNativeReads` (the test seam of `lower-panic.test.ts`) throwing at one contained read of `trust.ts` over `export const ok1 = 1, ok2 = 2` + `export const z = 9`: for each of the 9 reads that land on a node of the first statement (indices 0-8 of the 16 `trust.ts` reads), both `ok1` and `ok2` are refused `TSL-E241` "the checker could not answer the type of a value at line 1 of …, so ok1 is not trusted as free of `any` values", although at most one declarator holds the unknown (a fault in the initializer `2` refuses `ok1` too), and the message talks about `any` values for a value that is a plain `number`. Once (1) is fixed, the same `[]` input as above reaches this path naturally: `m` and `n` are extracted by the lowering and then refused by the scan because `e`'s `[]` sits inside the shared statement span. Fix (1) alone is therefore not enough, which is why they are one task.

## Findings addressed
- C09.38: closed.

## Decision
- D-09 (a contained checker panic refuses the one declaration, never anything else, and never silently). Decide in step 1 where the per-declarator boundary lives: (a) `lowerModuleConst` contains each declarator separately (the shape T-CHK-35 gave its infinite-literal check), and the scan records the declarator an unknown sits in (a name on the `unknowns` entry) so `refuseUnanswered` compares by declarator for a constant, or (b) the constants carry a per-declarator span. (b) changes every multi-declarator constant's `span` in the TSIR goldens and the corpus; if it is chosen, say why (a) does not do and justify every regenerated byte.

## Read first
- T-CHK-35 handoff, "Did" (the `module.ts` `nonFiniteDeclaration` / per-declarator check, the `trust.ts` change) and "Open" (b).
- `packages/front/src/lower/module.ts` `containFailure`, `lowerModuleDeclarations` (`span(ctx, statement)` on every outcome), `lowerModuleConst`, `declarationName`/`statementKindLabel` (the regex that names only the first declarator).
- `packages/front/src/extract.ts` `refuseUnanswered` and `packages/front/src/trust.ts` `scanAnyTypedValues`; T-CHK-20 and T-CHK-23 for what the unknown path pins today.

## Deliverables
- The per-declarator containment (or an equivalent) in `lowerModuleConst`: a throw while lowering declarator `d` rolls back `d` only, refuses `d` `TSL-E241` located at `d` and naming it, and the other declarators lower; a refused declarator whose siblings were lowered earlier keeps them (the rollback marks are per declarator).
- The trust-scan holder test compares per declarator for a constant: an unknown is held by the declarator whose subtree contains it, and a sibling is not refused. Function and outcome-holder logic unchanged.
- `packages/front/test/sibling-declarators.test.ts` + fixture `fixtures/sibling-declarators/`: the first two rows above, the control, a declarator that is a destructuring pattern between two clean ones, the `ok1`/`ok2` scan case (fault injection through `probeNativeReads`, restricted to `trust.ts` reads, every index), and an innocent declaration AFTER the statement. Each asserts the exact outcome rows (every declarator listed, with its status and code) and that the message names the offending declarator, not the first.

## Instructions
1. Reproduce the rows above (both scripts are described in "Why"); record the outcomes; decide (a) or (b).
2. Fix the lowering side; red first on the first row.
3. Fix the scan side; red first on the `ok1`/`ok2` case and on the natural `[]` case after step 2.
4. Front suite, five generators `--check`, census `cmp` (report `../qadi` writes, T-TRK-16).

## Tests replaced (deleted / moved)
- **New at the interface:** `sibling-declarators.test.ts`.
- **Deleted (waste):** none expected; if a T-CHK-20 or T-CHK-35 case pinned the collateral behaviour (a sibling refused with the statement), it is rewritten, not layered.
- **Kept unchanged (regression guards):** the T-CHK-20 `empty-tuple` tests, the T-CHK-35 `numeric-literal-range` tests, goldens and corpus.

## Acceptance criteria
- [ ] The three rows of the table produce the wanted outcomes; every declarator of a multi-declarator statement has an outcome row.
- [ ] A fault on one declarator's node in the trust scan refuses that declarator only (every `trust.ts` read index of the `ok1`/`ok2` fixture).
- [ ] Mutation: containment back to per statement, name the first declarator, hold by statement span, drop the declarator name from the unknown: each fails a named test; report killed/survivors.
- [ ] Goldens, corpus and census unchanged, or each change justified (R3); generators `--check` exit 0; `node scripts/check-plan.mjs` exits 0.

## Out of scope
- The `TSL-E241` wording for a refused `any` scan in general (the message still names `any` values when the node is a real unknown).
- Destructuring declarators (`TSL-E230`, already per declarator).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
