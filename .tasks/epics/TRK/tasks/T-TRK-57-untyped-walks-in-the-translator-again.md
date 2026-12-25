---
id: T-TRK-57
title: "The three untyped walks over TSIR that the translator grew outside program.ts go through walk.ts, and the walk guard catches their spelling"
phase: TRK
lane: translate
status: claimed
owner: wf157-impl-T-TRK-57
claimed_at: 2026-12-25T01:45Z
size: S
priority: normal
depends_on: [T-P6-163]
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/unknown-match.ts"
  - "packages/tsir/test/walk-guard.test.ts"
  - "packages/translate/test/typed-walks.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05]
findings: [C02.1]
fulfils: []
relates: [T-TRK-EXIT]
---

# T-TRK-57 — The three untyped walks over TSIR that the translator grew outside program.ts go through walk.ts, and the walk guard catches their spelling

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by the T-TRK-EXIT implementer (wf154-impl-T-TRK-EXIT), T-TRK-EXIT §6(a). It is filed in TRK because REF's epic exit is `done` (V3). T-TRK-EXIT depends on it. It waits for T-P6-163, which edits `stmt.ts` (V10).

## Goal
`packages/translate/src` walks TSIR as untyped JSON in one place, `program.ts`, as D-05 requires. The three walks added since read the tree through `packages/tsir/src/walk.ts`, and the guard fails on their spelling.

## Why
C02.1 is the finding on untyped JSON walkers in the translator. D-05's Verification section has the structural gate "`Object.values(view)` / JSON walks over TSIR in `packages/translate/src`: only in `program.ts`'s enumeration". `REF-exit.md` measured one hit on 2026-10-04. On `main` `025382c6a`:

| Site | What it asks | Added by |
|---|---|---|
| `stmt.ts:172` `names` | does the node name the local `id` anywhere | T-P2-36 (770069d17, 2026-12-01) |
| `unknown-match.ts:81` `writes` | does the node assign a place rooted at the local `id` | T-P0-76 (d83dfc375, 2026-12-15) |
| `unknown-match.ts:119` `readsNarrowed` | does the node read the local `id` at one narrowed kind | T-P0-76 (d83dfc375) |

They came back unseen for two reasons. The exit's `rg` pattern looks for `Object.values(view|value)` and a `JSON.stringify` replacer, and these use `Object.entries(node as …)` and `Object.entries(o)`. The guard `packages/tsir/test/walk-guard.test.ts` wants the closing bracket right after the variable name, so a cast hides `node`, and `o` is not in its list.

These walks ask about locals, not about declarations, and no wrong output is known. The risk is the one `walk.ts` names: an untyped walk has no compile-time link to the schema, so a new kind of node or place is read by accident or not at all.

## Findings addressed
- C02.1: the D-05 gate holds again, and a test keeps it.

## Decision
- D-05, Verification, first structural gate. `walk.ts` (T-P0-33, T-P0-38) is the total traversal to use.

## Read first
- `packages/tsir/src/walk.ts` (`walkStmts`, `walkExpr`, `stmtParts`, `exprParts`, `placeExprs`); `packages/tsir/test/walk-guard.test.ts` (`RULES`).
- `stmt.ts:135-177` (the definitely-written `let`) and `unknown-match.ts:60-128` (the constructor match).

## Deliverables
- The three functions use the visitors of `walk.ts`. Their answers do not change.
- `walk-guard.test.ts` gains a rule that catches `Object.keys`, `Object.values` and `Object.entries` over a TSIR node under a cast or a short name in `packages/translate/src`, with `program.ts` as the one exempted file. Each of the three removed lines is a planted case that is red.
- `packages/translate/test/typed-walks.test.ts`: a table for each function over hand-built TSIR.

## Instructions
1. Write the table first, with the answers of the current code.
2. `names` must keep every place an id can stand in: a read, an assignment target, a closure, a binder. `walkStmts` announces statements and expressions, so read the binder and the target from the statement itself.
3. Convert one function at a time; `gen-corpus-lean --check` stays byte-identical after each.

## Tests replaced (deleted / moved)
- **New at the interface:** `typed-walks.test.ts`; the new guard rule and its planted cases.
- **Deleted:** none.
- **Kept unchanged (regression guards):** the definitely-written `let` rows and the unknown-match rows of `packages/translate/test`.

## Acceptance criteria
- [ ] `rg -n 'Object\.(keys|values|entries)\((node|o|value|view)\b' packages/translate/src -g '!program.ts'` → only the comment at `facade.ts:455`
- [ ] `npx vitest run packages/tsir/test/walk-guard.test.ts packages/translate/test/typed-walks.test.ts packages/translate` → exit 0; the guard is shown red on the three removed lines (handoff)
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` and `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` → exit 0 (byte-identical)
- [ ] `pnpm typecheck:packages` → exit 0
- [ ] `TSL_CHECK_PROFILE=ci pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- `names` is conservative on purpose: "yes" for a string that only looks like the id costs a placeholder, a wrong "no" changes meaning. A typed version that forgets a position is worse than the untyped one.
- `readsNarrowed` skips the `type` field but reads the type of the `var` node it finds.

## Out of scope
- The untyped walks of the front end (`lower/module.ts`, `types/context.ts`, `adapters/effect.ts`, `specs.ts`): D-05 is about the translator, and the older ones predate the programme. They are a card for the next review (T-TRK-EXIT, FINAL.md §6(b)).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
