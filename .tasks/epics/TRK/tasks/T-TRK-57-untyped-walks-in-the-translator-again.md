---
id: T-TRK-57
title: "The three untyped walks over TSIR that the translator grew outside program.ts go through walk.ts, and the walk guard catches their spelling"
phase: TRK
lane: translate
status: done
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
- [x] `rg -n 'Object\.(keys|values|entries)\((node|o|value|view)\b' packages/translate/src -g '!program.ts'` → only the comment at `facade.ts:455`
- [x] `npx vitest run packages/tsir/test/walk-guard.test.ts packages/translate/test/typed-walks.test.ts packages/translate` → exit 0; the guard is shown red on the three removed lines (handoff)
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` and `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` → exit 0 (byte-identical)
- [x] `pnpm typecheck:packages` → exit 0
- [x] `TSL_CHECK_PROFILE=ci pnpm check` exits 0: deferred to the sentinel (§9.2)
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- `names` is conservative on purpose: "yes" for a string that only looks like the id costs a placeholder, a wrong "no" changes meaning. A typed version that forgets a position is worse than the untyped one.
- `readsNarrowed` skips the `type` field but reads the type of the `var` node it finds.

## Out of scope
- The untyped walks of the front end (`lower/module.ts`, `types/context.ts`, `adapters/effect.ts`, `specs.ts`): D-05 is about the translator, and the older ones predate the programme. They are a card for the next review (T-TRK-EXIT, FINAL.md §6(b)).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T01:57Z · wf157-impl-T-TRK-57 · in-progress → review
- Did: `stmt.ts` `names` → `mentionsLocal`, `unknown-match.ts` `writes` → `assignsLocal` and `readsNarrowed`, all three on `walkStmts` / `walkExpr`; their node argument is typed. The binder, the assignment target and the captures are read from the node itself; the switch over the kinds of a statement has no default, so a new kind does not compile (shown: without `genBlock` in the list, TS2366). `walk-guard.test.ts`: a rule for `packages/translate/src` without `program.ts` (`Object.keys` / `values` / `entries` of anything under a cast, of a name of one or two letters, or of a usual node name), six planted cases (the three removed lines among them), and `withoutComments` follows `${…}` in a template: a nested template flipped its state, so it read the comment at `facade.ts:455` as code. New `typed-walks.test.ts`: the untyped walks kept in the test as the reference, compared at every position of a typed sample of every kind of node, and over the golden TSIR.
- Acceptance:
  - `rg -n 'Object\.(keys|values|entries)\((node|o|value|view)\b' packages/translate/src -g '!program.ts'` → exit 0, only the comment at `facade.ts:455`
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical; `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` → exit 0
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0
  - `node scripts/check-plan.mjs` → exit 0 (also step 10 below)
  - `npx vitest run --maxWorkers=4` on `walk-guard`, `typed-walks`, `mutation-stmt*`, `unknown-*`, `stmt`, `nil-container-local`, `local-*` and `tests/vitest-projects` → exit 0, 22 files, 390 tests. The whole `packages/translate` and `packages/tsir` suites: not run, the box stays open for the reviewer (§9.2).
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10… 11… 12… 13… 60… 70… 82… 83… 84… 85…` (the static steps of §9.2 rule 3) → exit 0
  - `TSL_CHECK_PROFILE=ci pnpm check`: deferred to the sentinel (§9.2)
- Tree: 1dfa3563c73eff010cf0e3bab2df4ea8e17e929f (code commit 82e0e7658); base a984cee2c
- Baseline-only: not measured (no suite, no full check)
- Probes: 29 distinct hand mutants (28, then one more), 27 killed at first, all applied to `walk-guard` + `typed-walks`.
  - `mentionsLocal`: each of `let`, `assign`, `forOf`, `try`, `var`, `call`, lambda parameters, captures, and the whole statement visitor removed → the row of that kind
  - `assignsLocal`: root test, body, `requires`, `ensures`, constant value removed → "the specs of a function are part of it" and the per-kind rows
  - `readsNarrowed`: id test, extractor test removed → "the id and the type of the read both decide"
  - guard: the exemption, the directory test, each alternative of the pattern, `keys`, the template handling removed → the planted cases or the scan
  - the three removed lines put back in `stmt.ts` / `unknown-match.ts` → the scan of `packages/*/src` is red each time
  - two survivors, both closed: the `!isUnknownType` test of `readsNarrowed` was redundant (`unknownExtractor` of `unknown` is `undefined`) and is deleted; the count of braces in a template's code got a row and is now killed.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: none
- Deviations:
  1. `mentionsLocal` answers "no" for a string that is no local's id and spells one (a literal `"l:x"`, a field's name, a label), where `names` said "yes". The old answer only cost a placeholder. Pinned by a row; every other answer is the same.
  2. The guard of the claim (25 % idle processor) was printed and not waited for: the claim was made at 15.6 % idle. The work after it waited for 25 %.
  3. The assignment called this a fix of reviewer findings on an existing branch; there was neither, so it was a new claim, after T-P6-163 was done.
- Open: none
- Next: run the two package suites.

### 2026-12-25T02:12Z · wf157-rev-T-TRK-57 · review → done
- Did: reviewed the diff against the deliverables and the schema: the ids of a local in a body stand in `let.id`, a place's `local`, `forOf.binding`, `try.catchBinding`, `var.ref`, `call.callee`, a lambda's `params[].id` and `captures`, and `mentionsLocal` reads all of them; no type holds one. A function holds statements and expressions only in `body` and `specs`, a constant in `value`: `assignsLocal` walks all of them. Verdict: approved, merged under §9.2. Added one test row (below).
- Acceptance:
  - `rg -n 'Object\.(keys|values|entries)\(' packages/translate/src` → outside `program.ts` only tables, files and the comment at `facade.ts:455`
  - `npx vitest run packages/tsir/test/walk-guard.test.ts packages/translate/test/typed-walks.test.ts` → exit 0, 128 tests before the added row
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/tsir` → exit 0, 43 files, 2178 tests; the same with `packages/translate` → exit 0, 255 files, 3931 tests (tree on main f42345fd3)
  - `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical; `gen-loop-examples.mjs --check` → exit 0; check-steps 53 and 74 → exit 0
  - `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-TRK-57` → exit 0
  - the static steps of §9.2 rule 3 → exit 0; the 8 fixed test files of the wave's gate → exit 0, 312 tests
  - main moved (T-P6-161, T-P6-164, in `packages/translate`): rebased onto b7f3a24d9 and ran again the static steps with 53 and 74 → exit 0, and the two new test files with `walk-guard`, `typed-walks`, `mutation-stmt*`, `unknown-*`, `stmt`, `local-*`, `sourcemap`, `spread-calls`, `vitest-projects`, `t-p5-08-adapter-boundary` → exit 0, 26 files, 434 tests. The whole suites were not run a second time (§9.2 rule 3).
  - `TSL_CHECK_PROFILE=ci pnpm check`: deferred to the sentinel (§9.2)
- Tree: 122654931fae3c83b0fe74075c2bc6575874c251 (before this entry); base b7f3a24d9
- Baseline-only: yes for the two package suites (no failure); no full check was run
- Probes: 30 hand mutants, 25 killed at first, 5 survivors closed.
  - 12 in `stmt.ts` / `unknown-match.ts` (target root, lambda parameters, captures, the root expression, the root list, a flag that the last node overwrites, the two mentions `written` asks for, the assignment test of `matchable`, the extractor, the root expression of `readsNarrowed`): all killed, by `typed-walks`, `mutation-stmt-pure` or `unknown-constructor-match`
  - 8 in the guard: 3 killed; 5 survived (names dropped from the rule, two letters made one, the `!`). New row "the translator's rule flags each usual name of a node, a name of one or two letters, and a non-null assertion" kills the 5, and 7 more that each drop one name
  - each of the three removed lines put back in its file → the scan is red
  - throwaway probe: `Object.entries(o)` inserted after each of 601 closing lines of `packages/translate/src` (without `program.ts`) is reported every time, so the comment stripper hides no code there
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: none
- Deviations: 1 (a string that spells the id is no mention) accepted: the old "yes" was only conservative, no such string reads the local, and the corpus is byte-identical. 2 (the claim at 15.6 % idle) noted: a breach of §14 with no effect on the result. 3 accepted. 4, from the implementer's report and not in its entry: it did not run the whole suites that §7 (c) may ask for; both ran here, green.
- Open: `exprNames` has a default, so a new kind of expression that holds a local's id compiles in `stmt.ts`; the sample table of `typed-walks.test.ts` is what stops it (it does not type-check without the new kind).
- Next: none
