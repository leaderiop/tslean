---
id: T-CHK-39
title: "TSL-E218 refuses only a declaration the checker cannot answer for: not a literal key type it can read, and not in front of an older refusal cause"
phase: CHK
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-CHK-35, T-CHK-38, T-CHK-37, T-CHK-13, T-CHK-26, T-CHK-29, T-CHK-30, T-P5-05]
human_gate: null
touches:
  - "packages/front/src/literal-range.ts"
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/diagnostics.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "packages/front/test/numeric-literal-range.test.ts"
  - "packages/front/test/fixtures/numeric-literal-range/**"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve in the claim commit (spec 008 text changes)
decision: [D-09]
findings: [C09.40, C09.41, C09.42]
fulfils: []
relates: [T-CHK-35, T-CHK-37, T-CHK-38]
---

# T-CHK-39 — The E218 guard is exact, ordered after the older causes, and worded right

> **Filed 2026-10-10 under PROTOCOL §6.5** ([claude-filer-flow17-chk35-gaps]) from the T-CHK-35 reviewer's report (gaps found and not filed). **Checked first:** `rg "firstNonFiniteLiteral|TSL-E218" .tasks` finds T-CHK-35 (done) and T-CHK-38/T-CHK-37 (neighbours); none covers the width of the guard. `depends_on` T-CHK-35 (the guard it narrows), T-CHK-38 and T-CHK-37 and T-CHK-13 (same files: `types.ts`, `lower/module.ts`, `adapters/effect.ts`; V8).

## Goal
`TSL-E218` is reported exactly when the checker cannot answer for the declaration, and under the right cause. (1) A literal as a key type in a position the checker reads without a panic does not refuse the alias. (2) A declaration that is refused for an older, syntactic cause keeps that cause. (3) The refusal wording names what it found, and spec 008 states the truth about its negative test.

## Why
Three defects of one guard (`firstNonFiniteLiteral`, `literal-range.ts`, applied syntactically to the whole declaration subtree before any checker query). All reproduced 2026-10-10 with `extractProgram` (throwaway scripts in the scratchpad); "before" is the tree at `89e69aa7~1` (T-CHK-35's parent, in a detached worktree), "now" is main at 54e86f71.

(1) **Spurious refusal (A2, C09.40).** `interface I { a: number; b: string }` plus:

| alias | before T-CHK-35 | now | wanted |
|---|---|---|---|
| `type T4 = Omit<I, 1e999>` | `typeOnly` (extracted) | refused `TSL-E218` | extracted as before |
| `type T5 = { [k in 1e999]: number }` | `typeOnly` | refused `TSL-E218` | extracted as before |
| `type T2 = Record<1e999, number>` | whole-project THROW (checker panic) | refused `TSL-E218` | refused `TSL-E218` (correct) |
| `type T1 = I[1e999]` | refused `TSL-E100` | refused `TSL-E218` | decided by the query (see 2) |
| `type T3 = Pick<I, 1e999>` | refused `TSL-E101` | refused `TSL-E218` | decided by the query (see 2) |

The guard is wider than the failure: it refuses every declaration that spells a non-finite literal anywhere, including positions (an `IndexedAccess` index, a mapped-type constraint, the key argument of `Omit`) whose answer the checker gave on main. Decide in step 1 between (a) a query-driven guard (ask first, refuse `TSL-E218` only on the infinite-literal panic, which `tsapi.ts#certain` already classifies), keeping the syntactic walk only as the pre-filter for positions known to panic, and (b) exempting the key positions by kind. Prefer (a): the walk is a hypothesis about the checker and (b) re-introduces it per position.

(2) **Masked older cause (A3, C09.41).** Declarations refused before the checker is asked now report `TSL-E218` first. Before, now: `export class C { x = 1e999 }` `TSL-E121` to `TSL-E218`; `export function* g() { yield 1e999 }` `TSL-E238` to `TSL-E218`; `export async function af() { return 1e999 }` `TSL-E241` to `TSL-E218`; `export const o = Option.some(1e999)` `TSL-E401` to `TSL-E218`; `I[1e999]` `TSL-E100`, `Pick<I, 1e999>` `TSL-E101` likewise (a `declare function` is `TSL-E243` and is unchanged: the guard does not reach it). The new code is true (the literal is there) but it hides the cause that decides what the user must do (a class is not extractable whichever literal it holds). The verdict is the same (refused), the diagnostic is not. Wanted: the older, deterministic cause wins; `TSL-E218` is reported when it is the reason, or in addition (decide and document in spec 008).

(3) **Wording (A4, C09.42).** (a) `export const o = { 1e999: 1 }; export type K = keyof typeof o` is refused `TSL-E218` with the fixed text "a constant, type alias, parameter, member or call result typed by `1e999`" at a use site that spells no literal at all, so the message cannot be matched to the source; the dependent refusal should name the declaration that carries the literal (`o`). (b) Spec 008, under the expression table: "each row has a negative test in `packages/front/test/lower-expr.test.ts`" (`spec/components/008-tsl-diagnostics.md` about line 163) is false for `TSL-E218`, whose negative tests are in `packages/front/test/numeric-literal-range.test.ts`.

## Findings addressed
- C09.40, C09.41, C09.42: closed.

## Decision
- D-09 (the front refuses what it cannot do, by the cause that decides it, and no wider). T-CHK-35 stays correct where it is correct: `Record<1e999, X>`, a literal as a value, a literal as a type of a parameter, member, return, `case` label.

## Read first
- `packages/front/src/literal-range.ts` (`firstNonFiniteLiteral`, `isPropertyName`), `types.ts` `collectTypeDeclsOnce` and the retry loop, `lower/module.ts` `nonFiniteDeclaration` and `containFailure`, `tsapi.ts` `InfiniteLiteralTypeError`/`certain`, `diagnostics.ts` `TSL-E218`.
- T-CHK-35 handoff; `numeric-literal-range.test.ts` and its fixture.

## Deliverables
- The guard changed as decided in step 1; for each row of the tables, the wanted outcome, pinned in `numeric-literal-range.test.ts` (new rows in the fixture; the T-CHK-35 rows stay).
- The older cause reported for the five masked shapes; spec 008 says how `TSL-E218` composes with them.
- The message of a dependent refusal names the declaration that holds the literal (`o`).
- Spec 008: the sentence fixed (`TSL-E218` -> `numeric-literal-range.test.ts`), the new composition rule, change history (CCR reserved at claim); `spec/README.md` change history.

## Instructions
1. Reproduce both tables on main and on the parent of T-CHK-35 (record both); decide (a) or (b).
2. Red first on `Omit<I, 1e999>` and the mapped alias; then the five masked shapes; then the wording.
3. Mutation: guard widened back, key exemption dropped, E218 emitted before the class/generator/async refusals, message back to the fixed text: each fails a named test; report killed/survivors.
4. Front suite, five generators `--check`, census `cmp`; every changed golden or corpus byte justified.

## Tests replaced (deleted / moved)
- **New at the interface:** rows in `numeric-literal-range.test.ts` + fixture.
- **Deleted (waste):** none expected; a T-CHK-35 row that pinned `TSL-E218` for a shape that now keeps its older code is rewritten, not layered.
- **Kept unchanged (regression guards):** the T-CHK-35 refused/dependent/extracted lists for the shapes that are still `TSL-E218`.

## Acceptance criteria
- [ ] `Omit<I, 1e999>` and `{ [k in 1e999]: number }` are extracted as on `89e69aa7~1`; `Record<1e999, number>` is refused `TSL-E218` and never throws.
- [ ] The five masked shapes report their older code (or both, as the spec says).
- [ ] The dependent message names the declaration holding the literal; spec 008 sentence is true.
- [ ] Mutations as in step 3 each fail a named test.
- [ ] Goldens, corpus and census unchanged or justified; generators `--check` exit 0; `node scripts/check-plan.mjs` exits 0.

## Out of scope
- Service-port types (T-CHK-38); sibling declarators (T-CHK-37); lowering `1e999` as `Infinity`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
