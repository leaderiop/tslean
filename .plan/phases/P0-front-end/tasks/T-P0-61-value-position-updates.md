---
id: T-P0-61
title: "Assignments and `++`/`--` at a value position, `**=` and logical assignments stay TSL-E215"
phase: P0
lane: front
status: review
owner: wf39-impl-T-P0-61
claimed_at: 2026-12-03T14:11:27Z
size: M
priority: normal
depends_on: [T-P0-52]
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/context.ts"
  - "packages/front/test/lower-stmt.test.ts"
  - "packages/front/test/fixtures/stmt/**"
  - "packages/translate/test/fixtures/loops/input.ts"
  - "packages/translate/test/loops.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: CCR-EL-283
---

# T-P0-61 — Updates at a value position

> **Status:** `todo` · **Size:** M · **Lane:** front · **Found by:** T-P0-52 (omp-front-58, 2026-09-30).

## Goal

T-P0-52 lowers an assignment, `+=`/`-=`/`*=`/`/=`/`%=` and `++`/`--` whose value is DISCARDED (a statement, a `for` initialiser or update, a comma list there). What remains `TSL-E215`: the same forms at a value position (`const y = x++`, `xs[i++]`, `return ++n`, `while ((k -= 1) > 0)`), `**=` (needs `**`, T-P0-62), and the logical assignments `&&=`, `||=`, `??=`.

## Instructions

1. Lower a value-position update by hoisting it into statements before the enclosing statement ONLY when that keeps JavaScript's evaluation order exactly (the update is the whole initializer / whole returned value / whole right-hand side, or every operand evaluated before it is pure); refuse otherwise. Postfix yields the old value (`let tmp = x; x = x + 1`), prefix the new one.
2. `x ??= e` is `if (x === undefined|null) x = e` (short-circuit: `e` evaluated only then); `&&=`/`||=` likewise on the truthiness the model has (booleans only unless ToBoolean is modelled).
3. Node-vs-Lean rows for each admitted form, including a fraction, NaN and ±Infinity operand.

## Acceptance criteria

- [x] every admitted form has a real-Lean `#guard` row against a fresh Node run; every refused form a negative test
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-03T15:55Z · wf39-impl-T-P0-61 · in-progress → review
- Did: an assignment, a compound assignment (`+= -= *= /= %=`, string `+=`), a logical assignment (`&&= ||= ??=`) or `++`/`--` that is the WHOLE initializer of a declaration, the whole returned value (or arrow expression body), or the whole right-hand side of a plain assignment statement (chains `a = b = c = e`) is hoisted into statements before its statement (`stmt.ts` `lowerUpdateValue`, `lowerReturnValue`). Its value is held by a synthesized immutable temp `l:upd'` (`context.ts` `freshSynthesizedLocal`): postfix `let t = x; x = t ± 1` (old value), every other form `let t = <new>; x = t` (the place is read once, never re-read after the write). A chain reuses one temp. `&&=`/`||=`/`??=` lower (statement or hoisted) to `x = x && e` / `x || e` / `x ?? e` over the short-circuiting `logic` node. `**=` is now `TSL-E215` (it was `TSL-E214` "unsupported binary operator"; it needs `**`, T-P0-62). Spec: CCR-EL-283 (EL-COMP-008 1.65, `TSL-E215` row narrowed; spec README 1.283).
- Refused (TSL-E215, negative tests in `packages/front/test/lower-stmt.test.ts`): an update as an operand (`k + k++`, `(k++) * 2`), in a loop test (`while ((k -= 1) > 0)`), on the right of a compound assignment (`y += k++`: JS reads `y` first), `xs[i++]` (existing `valueUpdate`), a plain assignment whose target has an element index (`xs[i] = i++`: JS evaluates the index first) or a path through an object the update replaces (`x.n = (x = b)`: JS writes the OLD object), an update in a later declarator of a `for` initialiser, `**=`, a bigint at a value position (ToNumeric).
- Deviations, for the reviewer:
  1. Instruction 1 allows hoisting "when every operand evaluated before it is pure"; I admit only the "whole" positions (the instruction's first alternative). An operand position (`a + x++`) needs a purity-plus-no-read-of-written-state analysis (`x + x++` differs even with pure operands); refusing it keeps the Goal and stays inside "refuse otherwise".
  2. Instruction 2 says `&&=`/`||=` "booleans only unless ToBoolean is modelled". The translator does model truthiness for the `logic` node (`valueLogic`/`landedTest`, refusing with TSL-E500 where it cannot), and `x ||= e` is lowered as `x = x || e`, so it admits exactly what `x || e` already admits; Node-vs-Lean rows cover booleans and a number (`numOr`: 0 and NaN falsy).
  3. Touches amended (§6.3): `packages/front/src/lower/context.ts` gains `freshSynthesizedLocal` (the temp needs a fresh id with no source node; `freshLocalId` is private there). No active task touched it (checked at amendment).
  4. A `for` initialiser that hoists an update: the translator emits a loop `init`'s assignments before its `let`s (JS never mixes them), so the hoisted statements are placed just before the loop (`splitHoistedInit`); only when every binding before the last hoisted assignment is a temp (update in the first declarator, or an expression initialiser), else refused. An initialiser that hoists nothing is byte-identical (goldens and corpus unchanged).
  5. The fixture local in `nullishAssign` is `got`, not `v`: found a pre-existing translator bug (the `??` emission with a fallible right side binds `| some v =>`, Lean "mutable variable `v` cannot be shadowed"; repro needs no T-P0-61 form). Filed as T-P2-116 (plan commit on main, 2026-12-03, `plan(tasks): T-P2-116 …`).
- Acceptance:
  - admitted forms vs fresh Node, real Lean: `npx vitest run packages/translate/test/loops.test.ts` → exit 0 (12 tests); new rows `postPre`, `returnPost`, `returnPre`, `fieldPost`, `compoundValue`, `chain`, `setParam`, `forInitUpdate`, `nullishAssign` (short-circuit: x > 0 never reaches `failNum()`), `boolAssign`, `orShort` (short-circuit), `numOr`, `strAppend`, `tempHygiene`, each with a fraction (model `nonIntegral`), NaN and ±Infinity operand where numeric
  - refused forms: `npx vitest run packages/front/test/lower-stmt.test.ts` → exit 0, 44 passed (13 new T-P0-61 tests)
  - `pnpm check` exits 0 → deferred to §9 step 5
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (643 valid, 2 warnings: stale tracker on branch, spec/README.md append-only overlap); `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 51 byte-identical; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 138 byte-identical; spec: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0.
- Pre-review gate: `npx vitest run packages/front` → 120 files, 7598 passed; `npx vitest run packages/translate` → 146 files, 2755 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` → ok for each of 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 88-census-generality-fresh, 70-front-hygiene (one command per step).
- Implementer mutations (mutation → killing test; all in `packages/front/test/lower-stmt.test.ts` unless noted):
  - M1 postfix branch removed (yields the new value) → "postfix: the temp holds the OLD value…" (+2 more)
  - M16 postfix value = new value → "postfix: …"; also loops.test.ts "every loop shape" (Lean rows)
  - M2 index-target refusal removed → "refuses a plain assignment whose target JavaScript evaluates before…"
  - M3 strict-prefix refusal removed → same test (rootOverwrite)
  - M4 chain temp reuse removed → "a longer chain `a = b = c = n` reuses the one temp"
  - M5 `for` init split removed → "an update in the first declarator…"; loops.test.ts (forInitUpdate: Lean unknown identifier)
  - M6 no-temp guard of the split removed → "an initialiser that hoists nothing keeps its assignments in `init`"
  - M7 later-declarator refusal removed → "refuses an update in a later declarator…"
  - M8 logical tokens not assignment targets → "`??=`, `||=`, `&&=` are …"
  - M9 `&&=`/`||=` operations swapped → same; loops.test.ts (boolAssign rows)
  - M15 logical assignment ignores the operation (plain write first) → "`??=`, `||=`, `&&=` are …"
  - M10 `**=` refusal removed (back to TSL-E214) → "`**=` stays TSL-E215…"
  - M11 return/expression-body hoisting removed → "prefix: …", "an expression body …"
  - M12 declaration hoisting removed → "postfix: …" (+5)
  - M14 plain-assignment RHS hoisting removed → "a chain `a = b = n` …" (+3)
  - M13 temp id without `'` → 9 front tests; loops.test.ts (the `for` split no longer recognises the temp)
  - M17 one shared node for every temp read → loops.test.ts ("TSIR node reached at two flow positions")
  - survivors: none. Note: `tempHygiene` alone does not kill M13 (module declarations are referenced by their qualified Lean name, so no capture is possible); the comments state the `'`'s real role (it marks a synthesized id).
- Load: 1-min load 7.5–19 during the gates; one spike to 35 during the Lean mutation runs (waited below 24 before continuing).
- baseline-only: n/a (no implementer full check, §7).
- Open: T-P2-116 (filed). Next: T-P0-62 (`**`) would let `**=` lower like the other compound assignments.
