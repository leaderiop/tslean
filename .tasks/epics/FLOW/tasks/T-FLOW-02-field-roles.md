---
id: T-FLOW-02
title: "FIELD_ROLES: every field of every TSIR node kind is data, operand or a flow rule, checked by the compiler"
phase: FLOW
lane: front
status: done
owner: claude-impl-flow02
claimed_at: 2026-10-04T03:46Z
size: M
priority: normal
depends_on: [T-FLOW-01]
human_gate: null
touches:
  - "packages/tsir/src/flows.ts"
  - "packages/tsir/src/walk.ts"
  - "packages/tsir/src/index.ts"
  - "packages/tsir/test/support/positions.ts"
  - "packages/tsir/test/flows-roles.test.ts"
  - "packages/tsir/test/walk.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02, D-10]
findings: [C01.3]
fulfils: []
relates: []
---

# T-FLOW-02 — FIELD_ROLES: every field of every TSIR node kind is data, operand or a flow rule, checked by the compiler

## Goal
`FIELD_ROLES` in `packages/tsir/src/flows.ts` is a mapped type over every node kind and untagged record, so adding a field or kind fails to compile until it is classified. Each `operand` entry has a one-line justification, the walker derives its children from the table, and the position table becomes per-field.

## Why
Today `walk.ts` (moved by T-FLOW-01) classifies fields only as `child` or `data`. Nothing records whether a child's value lands at a declared type (C01.3). So a new node kind or field that carries a flow compiles silently in `ownership/exact.ts` and in the translator. Review rounds of T-P3-14 and T-P3-15 kept finding such positions:
- `assumeCast`, `throw` and inherited lambda returns;
- narrowed spreads;
- whole-local `assign`, logic operands and array items;
- library arguments.

D-02 Decision 2 moves "which positions are flows" into one compiler-checked table, from which the walker's children are derived. The walk and the flow typing therefore cannot disagree about which fields hold expressions.

## Findings addressed
- **C01.3**, fully. Every field carries its flow role, and a new field or kind is a compile error until classified. The walker derives its children from that table.

## Decision
- **D-02 Decision 2:**
  - `FIELD_ROLES` classifies every field of every `TsirStmt`, `TsirExpr`, `Place`, `ObjectSource`, `ArrayItem`, `ExprField` and `SwitchCase` as `"data" | "operand" | { flow: Rule }`.
  - It is a mapped type over `keyof` with all keys required.
  - `walk.ts` derives "child" (`operand` or `flow`) from it.
  - Every `operand` carries a one-line justification.
- **D-02 Interface sketch:** the `FlowRule` union (`declared`, `place`, `result`, `thrown`, `self`, `castTo`, `slot`, `element`, `parameter`), `FieldRole`, `FIELD_ROLES`.
- **D-10 §2:** `flows.ts` is owned by T-FLOW-02 and T-FLOW-03. `walk.ts` may import `schema` and `flows`, and `flows.ts` may import `schema`, `walk` and `decls`. `index.ts` export lines are append-only.

## Read first
- `packages/tsir/src/walk.ts` (after T-FLOW-01): the `KindTable`/`FieldTable` mapped types, the seven field tables, `stmtParts`/`exprParts`/`sourceParts`/`placeExprs`.
- `packages/tsir/src/schema.ts`: `TsirStmt` (l. ~190–215), `TsirExpr` (l. ~130–190), `Place`, `ObjectSource`, `ArrayItem`, `ExprField`, `SwitchCase`, `ExprMeta`.
- `.tasks/decisions/D-02-flow-positions.md`, "Interface sketch" (the rule comments define each rule's target).
- `packages/tsir/test/walk.test.ts` (moved by T-FLOW-01): the test "`child` fields are exactly what the one-level API exposes" uses `STMT_FIELDS`/`EXPR_FIELDS`, which this task replaces.
- `packages/tsir/test/support/positions.ts`: today one probe position per kind (`exprCases`) plus a hand list (`moreExprPositions`). For example, `cond.else` is reached but `cond.then` only through the extra list, and `logic.r` but not `logic.l` (`op: "and"`).

## Deliverables
- **`packages/tsir/src/flows.ts`** (new):
  - `FlowRule`, `FieldRole` and `FIELD_ROLES`, with the exact classification below;
  - `childFields(kind)` helpers used by `walk.ts`.
- **`packages/tsir/src/walk.ts`:**
  - `STMT_FIELDS`, `EXPR_FIELDS`, `PLACE_FIELDS`, `SOURCE_FIELDS`, `ITEM_FIELDS`, `SWITCH_CASE_FIELDS` and `EXPR_FIELD_FIELDS` are **deleted**.
  - `stmtParts`/`exprParts`/`sourceParts` are computed from `FIELD_ROLES`: the non-`data` fields in the table's literal key order, which is the evaluation order.
  - `assertNever` stays as the runtime guard for unknown kinds.
- **`packages/tsir/src/index.ts`:** one appended line, `export * from "./flows.ts"`.
- **`packages/tsir/test/support/positions.ts`:** `fieldPositions`, derived from `FIELD_ROLES`. It builds one probe placement **per non-`data` field of every kind**, including every field of the untagged records `ExprField` and `SwitchCase` and every `Place`, `ObjectSource` and `ArrayItem` kind. It replaces `exprCases` plus `moreExprPositions` as the source of expression positions.
  - `exprPositions` is kept as the union: first positions plus every other field, so existing consumers keep compiling.
  - `stmtPositions` and `blockHosts` gain the fields they miss today: `loop.init`/`loop.update` as expression holders, `assign.target.field.base` and `assign.target.index.base`, `switch.case.body`, and `try.handler` with a binding.
- **`packages/tsir/test/flows-roles.test.ts`** (new): the role-table contract, described under Tests below.
- **`packages/tsir/test/walk.test.ts`:** its "`child` fields are exactly what the one-level API exposes" test is rewritten over `FIELD_ROLES`. Any non-`data` role must equal what `exprParts`/`stmtParts` expose for a fully populated node. It also gains a traversal-order golden (Instruction 4).

## Interface
```ts
// packages/tsir/src/flows.ts
export type FlowRule =
  | "declared"   // let.init → let.type; a module constant's value → its declared type (constantFlows root, T-FLOW-03)
  | "place"      // assign.value → the place's type (local's declared type · a field place's record slot · an index place's element)
  | "result"     // return.value; a lambda's expression body → the enclosing result (own fn result, or inherited when the lambda's type is not fn)
  | "thrown"     // throw.value → the enclosing function's declared thrown type (lambdas inherit it)
  | "self"       // cond.then / cond.else, logic.r, logic.l (declines when op = "and"), assumeCast.arg → the parent's own `type`
  | "castTo"     // assumeCast.arg → its `to` when it differs from `type` (a second, check-only site on the same value)
  | "slot"       // ExprField.value of object / spreadUpdate / spreadMerge-props → the record slot (optional slot: Option T)
  | "element"    // ArrayItem "item".value → element (tuple: position); ArrayItem "spread".value → the array type itself
  | "parameter"  // call.args → same-program / local function value params; libCall / extCall args → LibraryFlowFacts or an opaque site
export type FieldRole = "data" | "operand" | { readonly flow: FlowRule }
type Roles<N> = { readonly [F in Exclude<keyof N, "k">]-?: FieldRole }
type KindRoles<U extends { readonly k: string }> = { readonly [K in U["k"]]: Roles<Extract<U, { readonly k: K }>> }
export const FIELD_ROLES: {
  readonly stmt: KindRoles<TsirStmt>
  readonly expr: KindRoles<TsirExpr>
  readonly place: KindRoles<Place>
  readonly source: KindRoles<ObjectSource>
  readonly item: KindRoles<ArrayItem>
  readonly exprField: { readonly [F in keyof ExprField]-?: FieldRole }
  readonly switchCase: { readonly [F in keyof SwitchCase]-?: FieldRole }
}
/** One-line reasons for every `operand` entry, keyed "<table>.<kind>.<field>": a test requires one per operand. */
export const OPERAND_REASONS: Readonly<Record<string, string>>
```

**The classification** (binding; the implementer must not re-decide it silently):
- **Meta:** `type` and `span` of every expression are `data`.
- **Statements:**

  | Kind | `data` | `operand` | `flow` |
  |---|---|---|---|
  | `let` | `id`, `name`, `type`, `mutable` | — | `init` (`declared`) |
  | `assign` | — | `target` (its index and base expressions are read to locate the place) | `value` (`place`) |
  | `expr` | — | `expr` (value discarded) | — |
  | `if` | — | `cond` (truthiness), `then`, `else` (blocks) | — |
  | `switch` | — | `scrutinee` (compared), `cases`, `default` | — |
  | `forOf` | `binding`, `label` | `iterable` (the binding takes the element's own type; TS allows no annotation on a for-of binding), `body` | — |
  | `loop` | `kind`, `label` | `init`, `cond`, `update`, `body` | — |
  | `break`, `continue` | `label` | — | — |
  | `return` | — | — | `value` (`result`) |
  | `throw` | — | — | `value` (`thrown`) |
  | `try` | `catchBinding` | `body`, `handler`, `finalizer` | — |
  | `genBlock` | `lib` | `body` | — |
- **Expressions:**

  | Kind | `data` | `operand` | `flow` |
  |---|---|---|---|
  | `lit`, `libConst`, `var` | all fields | — | — |
  | `field` | `name`, `optionalChain` | `obj` (read) | — |
  | `index` | — | `arr`, `index` | — |
  | `call` | `callee` | — | `args` (`parameter`) |
  | `libCall` | `model` | `receiver` (the value the member operates on, at its own type) | `args` (`parameter`) |
  | `extCall` | `ext` | `receiver` | `args` (`parameter`) |
  | `num` | `op` | `args` (numeric operands) | — |
  | `strConcat` | — | `parts` | — |
  | `eq` | `strict`, `negate` | `l`, `r` (compared, never stored) | — |
  | `logic` | `op` | — | `l`, `r` (`self`; `l` declines when `op = "and"`, because `a && b` yields `a` only when it is falsy, a primitive) |
  | `not` | — | `arg` | — |
  | `cond` | — | `test` | `then`, `else` (`self`) |
  | `object` | `decl` | — | `fields` (a container of `ExprField`) |
  | `spreadUpdate` | — | `base` (the spread's key set is R-Exact's spread check, `updateSites`/`realmSixGap`; the translator keeps the base value `{ base with … }`) | `fields` (`ExprField`) |
  | `spreadMerge` | — | `sources` (a container of `ObjectSource`) | — |
  | `array` | — | `items` (a container of `ArrayItem`) | — |
  | `lambda` | `params`, `captures` | — | `body`: `result` when it is an expression; a statement block is a container whose `return`s are `result` sites |
  | `typeTest` | `op`, `value` | `arg` | — |
  | `assumeCast` | `to`, `assumption` | — | `arg` (`self`, plus `castTo` when `to` ≠ `type`) |
  | `yieldStar` | — | `arg` (adapter-owned; the translator refuses it with TSL-E500) | — |
- **Places:**
  - `local`: `local` is `data`.
  - `field`: `base` is `operand`, `name` is `data`.
  - `index`: `base` and `index` are `operand`.
- **Object sources:**
  - `props`: `fields` holds `ExprField`s.
  - `spread`: `value` is `operand`, for the same reason as `spreadUpdate.base`.
  - `when`: `test` is `operand`; `then` and `else` are `operand` containers.
- **Array items:** `item.value` is `flow` (`element`), and `spread.value` is `flow` (`element`, whose target is the array type).
- **`ExprField`:** `name` is `data`, `value` is `flow` (`slot`).
- **`SwitchCase`:** `match` and `fallsThrough` are `data`, `body` is `operand` (a block).

A field that holds a nested container (`object.fields`, `spreadMerge.sources`, `array.items`, `switch.cases`, blocks) is classified by what the walker must reach. The per-element role lives on the element record's own table (`exprField`, `source`, `item`, `switchCase`).

## Instructions
1. **Write `flows.ts`** with `FlowRule`, `FieldRole`, the mapped types, `FIELD_ROLES` (the classification above) and `OPERAND_REASONS` (one sentence per `operand`, quoting the reasons above).
   - Use `as const satisfies` so a missing or extra key is a compile error.
   - Check the compile-time totality: temporarily delete one entry (for example `assumeCast.to`), then run `pnpm tsc -p packages/tsconfig.json`. It must fail. Record the error line in the handoff and restore the entry.
2. **Derive the walker.**
   - Implement `stmtParts`/`exprParts` by iterating the non-`data` keys of `FIELD_ROLES.stmt[s.k]`/`FIELD_ROLES.expr[e.k]` in literal key order, and flattening:
     - arrays of statements, which become one block part;
     - arrays of expressions;
     - `ExprField[]`, via the `exprField` table;
     - `ObjectSource[]`, via the `source` table, recursively;
     - `ArrayItem[]`, via the `item` table;
     - `Place`, via the `place` table: `placeExprs`;
     - `SwitchCase[]`, via the `switchCase` table.
   - Handle `null`/`undefined` optional children the way the current switches do: `let.init === null`, `loop.cond === null`, `try.handler`/`finalizer === null`, `libCall.receiver === null`, `extCall.receiver === undefined`, `switch.default === null`.
   - A `lambda.body` that is an array is a block part; otherwise it is an expression part.
   - Keep `assertNever` for kinds missing from the table at runtime (a foreign TSIR).
3. **Order the literal keys** in each kind's entry in JS evaluation order (the order of today's switches in `walk.ts`: `assign` = place expressions then `value`; `cond` = `test`, `then`, `else`; `index` = `arr`, `index`; …).
4. **Pin the traversal order before switching.** Before replacing the switches, generate a traversal-order golden: for every position builder of `positions.ts` (statement, block-host and expression positions), record the sequence of node kinds `walkStmts`/`walkExpr` visits. Store it inline in `walk.test.ts` as a snapshot. After the switch to the derived implementation, the snapshot must be identical.
5. **Delete the seven `*_FIELDS` tables**, then run `rg -n "_FIELDS\b" packages` and fix every reference (the tests only).
6. **Add the per-field positions** to `positions.ts`:
   - `fieldPositions: readonly { path: string; build: (probe: TsirExpr) => TsirExpr | TsirStmt; role: FieldRole }[]`, derived by iterating `FIELD_ROLES`, with one builder per non-`data` field.
   - Hand-written builders are allowed only as a table keyed by `"<table>.<kind>.<field>"`, whose key set a test checks equals the set of non-`data` fields. A new field therefore fails the test until a builder exists.
7. **Write `flows-roles.test.ts`:**
   - (a) every non-`data` field has a builder in `fieldPositions`;
   - (b) every `operand` has an `OPERAND_REASONS` entry, and no reason exists for a non-operand;
   - (c) for every builder, the probe is reached by `walkExpr`/`walkStmts`, directly and under every `blockHosts` host;
   - (d) the flow rules named in the table are exactly the nine `FlowRule` literals (no unused rule, no unknown rule);
   - (e) `logic.l`'s entry is a `flow` whose rule is `self`. The decline for `op = "and"` is implemented and tested in T-FLOW-03; here, a comment and an `it.todo` naming T-FLOW-03.
8. Run `pnpm check`.

## Tests replaced (deleted / moved)
- **New at the interface:**
  - `packages/tsir/test/flows-roles.test.ts`: the role table is total, justified and reachable;
  - the traversal-order snapshot in `walk.test.ts`.
- **Deleted (waste once the interface tests exist):** the `STMT_FIELDS`/`EXPR_FIELDS`-based assertions in `walk.test.ts` are rewritten over `FIELD_ROLES`, not kept in parallel. `moreExprPositions` is folded into `fieldPositions`; the export name is kept as a derived alias only while consumers still import it, and removed if none does.
- **Kept unchanged (regression guards):**
  - `packages/tsir/test/walk-guard.test.ts`;
  - the front sweeps in `packages/front/test/tsir-walk.test.ts`;
  - every ownership test, which consumes `exprPositions`/`stmtPositions`: the same or more positions, never fewer;
  - `packages/translate/test/widening-flows.test.ts`.

## Acceptance criteria
- [ ] The role table is total — `pnpm vitest run packages/tsir/test/flows-roles.test.ts` → all pass
- [ ] The derived walker visits the same nodes in the same order — `pnpm vitest run packages/tsir/test/walk.test.ts` → all pass, including the traversal-order snapshot recorded before the switch (the snapshot file is unchanged between the two commits)
- [ ] Compile-time totality — the handoff records the `pnpm tsc -p packages/tsconfig.json` failure after deleting one `FIELD_ROLES` entry, and after adding a dummy field to `TsirExpr`'s `cond` type in `schema.ts`. Both are reverted.
- [ ] Old tables gone — `rg -n "\b(STMT|EXPR|PLACE|SOURCE|ITEM|SWITCH_CASE|EXPR_FIELD)_FIELDS\b" packages` → no match
- [ ] No consumer sees fewer positions — `pnpm vitest run packages/front packages/translate/test/widening-flows.test.ts` → all pass; the test count is ≥ `main`'s (record both)
- [ ] TSIR goldens are unchanged — `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → byte-identical
- [ ] Corpus is unchanged — `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → byte-identical
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0

## Pitfalls
- **Import cycle.** `walk.ts` and `flows.ts` import each other. Neither may read the other's bindings at module top level (temporal dead zone under ESM cycles). `walk.ts` reads `FIELD_ROLES` only inside `stmtParts`/`exprParts`. Import each module first in its own test file to catch a top-level read.
- **Evaluation order is observable** to the thrown-type and effect analyses (the header of `walk.ts`: a statement is announced before its children). Deriving parts from key order silently reorders them if a table literal is written in another order. The snapshot in Instruction 4 catches this; do not regenerate it after the switch.
- **More positions can surface real gaps.** `logic.l` with `op = "or"`, `cond.then`, `switch.case.body` and `try.handler` become probe positions for every ownership analysis that uses `exprPositions`/`stmtPositions`. A newly failing ownership sweep is a finding, not a test to relax:
  - if it is a real unsoundness, stop under PROTOCOL §10 and file it;
  - if it is an over-approximation in the test's expectations, fix the expectation with a justification in the handoff.
- **Container fields are not flow sites themselves.** Only element records carry `flow` roles: `object.fields` is a container, `ExprField.value` is the site. Classifying `object.fields` as `flow` would double-count sites in T-FLOW-03.

## Out of scope
- Computing each rule's target type and enumerating sites: T-FLOW-03.
- The `and` decline of `logic.l` as behaviour: T-FLOW-03.
- Any consumer switching to the table: T-FLOW-04 (exactness), T-FLOW-05 (translator), T-FLOW-09 (SMT).
- The new `libCall.form` field of `tsir/0.3`: T-BLT-06 must classify it (`data`) in `FIELD_ROLES`, and the compiler forces it.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T07:35Z · claude-impl-flow02 · claimed → review
- Did: new `packages/tsir/src/flows.ts` (FlowRule, FieldRole, FIELD_ROLES as const satisfies a mapped type, OPERAND_REASONS with 45 entries, FLOW_RULES, flowRules, childFields; types-only imports, so no cycle with walk.ts); `walk.ts` now derives stmtParts/exprParts/placeExprs from FIELD_ROLES in literal key order and the seven `*_FIELDS` tables are deleted (assertNever kept); `index.ts` one appended export line; `positions.ts` gets FIELD_BUILDERS (one per non-data field), fieldPositions, roleFieldPaths, exprPositions derived from them (exprCases and moreExprPositions removed), plus stmt/blockHosts additions assign.target.field.base, assign.target.index.base, try.handler.binding; new `flows-roles.test.ts`; `walk.test.ts` rewritten over FIELD_ROLES with a 141-entry traversal-order snapshot.
- Acceptance: flows-roles + walk tests -> pass (`pnpm vitest run packages/tsir` 327 passed, 1 todo); snapshot recorded from the switch-based walker in commit 53058aca and unchanged in the walker-switch commit 92d33ec9 (walk.test.ts not in its diff); compile-time totality: deleting `assumeCast.to` -> `flows.ts(100,5): TS2741 Property 'to' is missing ... Roles<{k:"assumeCast"...}>`; adding `dummy: number` to the `cond` type -> `flows.ts(93,5): TS2741 Property 'dummy' is missing ... Roles<{k:"cond"; dummy...}>`; both reverted; `rg` for the old `*_FIELDS` names in packages -> no match; `pnpm vitest run packages/front packages/translate/test/widening-flows.test.ts` -> 3453 tests (main: 3331), all pass after fixing the spreadMerge.props probe field name (one first run had flakes under load); gen-tsir-goldens --check -> 48 byte-identical; gen-corpus-lean --check -> 129 byte-identical; `node .tasks/tracker.mjs` -> valid, only the expected active-overlap warning (T-REF-01/T-P2-34, not mine); `pnpm check` -> sole failure tests/differential/evaluate-decision.differential.test.ts (3 tests, baseline), 184/185 files, 4899 passed; check-steps 49-82 run individually -> all OK (70-front-hygiene initially flagged the name `shapeOf` in walk.ts, renamed `containerOf`, then OK).
- Evidence: branch tsl/T-FLOW-02-field-roles; no golden, corpus or digest changes.
- Deviations: (1) FieldRole has an optional `also?: FlowRule`: `assumeCast.arg` is `{ flow: "self", also: "castTo" }`, because all nine rules must appear in the table and a one-rule role cannot name the second check-only site. (2) Container fields (`object.fields`, `spreadUpdate.fields`, `array.items`, `spreadMerge.sources`, `source.props.fields`) are `operand` with a reason, following the Pitfall (only element records carry flows) over the task table's flow column; sites are `exprField.value` (slot) and `item.*.value` (element). (3) `loop.init`/`loop.update` are statement blocks in the schema, covered via blockHosts. (4) exprPositions keeps the legacy position names (`cond`, `cond.then`, `spreadMerge.props`, ...) via LEGACY_NAMES because widening-flows.test.ts selects by name and must stay unchanged; the spreadMerge.props probe field is named `n` for the same reason. Also the Member<U,K> helper makes `break`/`continue` genuinely total. No spec/ change, no CCR.
- Open: none; no ownership sweep failed on the new positions, so no gaps surfaced. The `logic.l` and-decline stays an `it.todo` for T-FLOW-03.
- Next: T-FLOW-03 enumerates sites from FIELD_ROLES; T-BLT-06 must classify `libCall.form` as data (the compiler forces it). Reviewer: re-run the regenerators after rebase (nothing expected to change).

### 2026-10-04T08:50Z · claude-reviewer-flow02 · review → done
- Verdict: approved.
- Walker equivalence: the 141-entry traversal snapshot (re-pinned in 53058aca under the switch-based walker) was re-verified by running the final walk.test.ts snapshot against 53058aca's switch-based walk.ts: passes; the old STMT/EXPR/PLACE/SOURCE/ITEM/SWITCH_CASE/EXPR_FIELD tables' child sets equal the new non-data sets exactly.
- Deviation 1 (`FieldRole.also`): accepted, needed for the nine rules to appear and for assumeCast.arg's two sites. Deviation 2 (containers as `operand`, sites on exprField.value / item.*.value): accepted, it follows the Pitfall and the task table's "a container of ExprField"; no flow position is lost (object / spreadUpdate / spreadMerge-props fields via exprField.value `slot`, array items via `element`, lambda body `result`). T-FLOW-03 must enumerate through the element tables, not the container fields.
- Compile-time totality reproduced: deleting `assumeCast.to` -> flows.ts(100,5) TS2741; adding `dummy` to `cond` -> flows.ts(93,5) TS2741; both reverted, tsc clean.
- `shapeOf` -> `containerOf`: fine. Note: container dispatch in walk.ts (`containerOf`) is by field name, so a future container-typed field of an existing kind would be treated as `exprs` unless flows-roles/walk tests catch it; T-FLOW-03/T-BLT-06 authors should mind that.
- `it.todo` for logic.l and-decline: task Instruction 7(e) prescribes it. widening-flows.test.ts diff vs main: empty.
- Commands: tsir flows-roles+walk 151 passed 1 todo; `rg` old tables no match; front + widening-flows 3453 passed; gen-tsir-goldens --check 48 identical; gen-corpus-lean --check 129 identical; pnpm check after rebase: only the baseline evaluate-decision.differential failure (5049 passed); check-steps 10-82 individually all exit 0.
