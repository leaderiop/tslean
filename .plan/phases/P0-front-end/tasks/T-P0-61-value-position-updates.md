---
id: T-P0-61
title: "Assignments and `++`/`--` at a value position, `**=` and logical assignments stay TSL-E215"
phase: P0
lane: front
status: done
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
  - "packages/front/test/fixtures/hardening/input.ts"
  - "packages/front/test/hardening.test.ts"
  - "packages/translate/test/fixtures/loops/input.ts"
  - "packages/translate/test/loops.test.ts"
  - "lean/TsLean/Examples/EmittedLoops.lean"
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
- [x] `pnpm check` exits 0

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

### 2026-12-03T15:55Z · wf39-rev-T-P0-61 · review → in-progress (changes requested)
- Step 1 (diff): diff inside `touches` (context.ts amendment justified, §6.3); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deviations 1, 3, 4, 5 accepted (1: operand positions refused, "refuse otherwise" holds; 4: reproduced, `labeled` probe below). Deviation 2 is NOT accepted as stated: see F1.
- Step 2 (acceptance, re-run): `npx vitest run packages/front/test/lower-stmt.test.ts` → exit 0, 44 passed; `npx vitest run packages/translate/test/loops.test.ts` → exit 0, 12 passed (real Lean).
- Step 3 (independent probes): throwaway fixture through `extractTypeValid` + real Lean `#guard` vs a fresh Node run (deleted after). Agree with Node: `s ||= "d"` on a string (value position), `n &&= 5` (3, 0, NaN), `return a = b = x + 1`, `try { return k++ } finally { k = 100 }`, a labeled `for (let i = k++; …)` with `continue outer`, `let a = 1, c = (a = x), d = a++`, `k = k++`, `const y = --k` in a `case` block; `o.n = o.n ?? 7` on an optional field. DISAGREE: F1.
  Reviewer mutations (all killed by `packages/front/test/lower-stmt.test.ts`): index-target refusal disabled (1 failed); strict-prefix test reduced to the recursive arm (1 failed); `splitHoistedInit` `before` off by one (1 failed); `skipParentheses` removed (5 failed); compound right side hoisted like a plain one (1 failed).
- Steps 4/5: not run (bounce).
- Findings:
  - [ ] **F1 — `??=` / `||=` on an optional field fail the model where Node assigns.** With `interface Opt { n?: number }` and `exactOptionalPropertyTypes` (the loops fixture's config): `let o: Opt = {}; o.n ??= 7; return o.n ?? -1` → Node 7, Lean `.error (.model .unsupported)`; same for `o.n ||= 7` (Node 7) and `const w = (o.n ??= 9)`. The explicit `o.n = o.n ?? 7` gives 7 in Lean, so the logical assignment does NOT admit what `x ?? e` admits (deviation 2 / the spec text). Cause: `lowerAssignment` builds the `logic` node's left operand from `target.read`, the read-back `placeOf` types with `typeAt(view.left)`, i.e. the property's WRITE type (`number`, no `undefined`); the emission then unwraps the field with `getDM (failModel unsupported)` and the `nullish` node over a non-option left side never reaches `e`. Fix: give the left operand the READ type (lower `view.left` as an expression, as `x ?? e` does, or retype the read-back with the property's read type), or refuse a logical assignment whose place's read and write types differ; then add Node-vs-Lean rows in `loops.test.ts` for `o.n ??= e` and `o.n ||= e` with the field absent and present (statement and value position), and a front test pinning the left operand's option type.
  - [ ] After the fix: re-run the pre-review gate (front and translate suites, 71/72/73/74/75 check-steps) and the mutations touching `lowerAssignment`'s logical branch.
- baseline-only: n/a (no full check, bounce).

### 2026-12-03T16:40Z · wf39-impl-T-P0-61 · in-progress → review
- Did (F1): `lowerAssignment`'s logical branch takes its left operand from the new `logicalLeft` (`packages/front/src/lower/stmt.ts`): a field read whose property symbol is `optional` (a property access, or `o["n"]` through its key's symbol) is retyped with the property's declared (read) type, `typeOfSymbol` through `mapType` (`number | undefined` → `option num undef`), exactly as the plain read in `o.n = o.n ?? 7` is typed; every other read-back is unchanged; an unmappable declared type refuses `TSL-E215`. Probe before the fix reproduced F1 (`o.n ??= 7`, `o.n ||= 7`, `const w = (o.n ??= 9)` → `.error (.model .unsupported)`); after it, real Lean vs Node agree on absent/present for all three and `o["n"] ??= 7`; `o.b &&= false` on an optional boolean now gets the translator's loud TSL-E500 (`&&` over an option and a literal), where it was a wrong model failure — the same as what `o.b = o.b && false` admits, so deviation 2 now holds. Spec: the EL-COMP-008 1.65 entry (same CCR-EL-283) states the left operand's read type.
- Touches amended (§6.3): `packages/front/test/fixtures/hardening/input.ts` (+`fillOptional`) and `packages/front/test/hardening.test.ts` (its pinned function list). Reason: `lower-panic.test.ts` (T-CHK-04 rule 3) requires every new `certain` read to be reached by a swept fixture; `hardening` is swept and has `exactOptionalPropertyTypes`. No claimed/in-progress/review task touches either (grep of active task files).
- Tests: `packages/front/test/lower-stmt.test.ts` "a logical assignment to an optional property reads it with its READ type…" (fixture `optionalLogical`: `??=`, `o["n"] ||=`, required `o.m ||=` kept `num`, value position temp); `packages/translate/test/loops.test.ts` rows `optNullishAssign` / `optOrAssign` (field present/absent, statement and value position, 0, NaN, ±Infinity).
- Commands and results:
  - `npx vitest run packages/front/test/lower-stmt.test.ts packages/translate/test/loops.test.ts` → exit 0, 57 passed (real Lean)
  - `npx vitest run packages/front/test/lower-panic.test.ts packages/front/test/hardening.test.ts` → lower-panic green (the 2 new `certain` sites reached); hardening green after the pin update (in the front suite below)
  - Pre-review gate: `npx vitest run packages/front` → exit 0, 120 files, 7602 passed; `npx vitest run packages/translate` → exit 0, 146 files, 2755 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` → exit 0 for each of 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus (one command per step)
  - Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (643 valid, 2 warnings: stale tracker on branch, spec/README.md append-only overlap with T-P6-33); `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-corpus-lean.mjs --check` → 138 byte-identical; `check-registries && check-links && check-ccr` → exit 0
  - `pnpm check` exits 0 → deferred to §9 step 5
- Implementer mutations on the logical branch (`packages/front/test/lower-stmt.test.ts` + `packages/translate/test/loops.test.ts`):
  - M18 `logicalLeft` returns the write-typed read-back → "…READ type…" (front) + "every loop shape agrees with Node" (Lean: optNullishAssign/optOrAssign)
  - M19 the element-access key not looked through (`o["n"]`) → "…READ type…"
  - M8 logical tokens not assignment targets → 5 failed ("`??=`, `||=`, `&&=` are …", "…READ type…", 3 loops tests)
  - M9 `&&=`/`||=` swapped → 3 failed (same + loops rows)
  - M15 logical assignment writes `e` unconditionally → 3 failed
  - Survivors, equivalent on every reachable input: M20 (the `optional` guard removed: a required property's declared type is the type the checker gives the target — read and write types coincide and the checker does not narrow a compound target, observed: `u: number | string` after `o.u = 2` read back as the union; the `m` assertion pins it unchanged), M21 (the field-only guard removed: only an optional PARAMETER is an `optional` local symbol, and its read-back is already its declared `option` type — probed `(n?: number) => { n ??= 3 }`), M22 (the unmappable-declared-type refusal kept as `read`: reachable only if the mapper maps the write type `T` but refuses `T | undefined`; no such `T` is known — defensive refusal, not a tested path).
- Load: 1-min load 6.6–10 throughout.
- baseline-only: n/a (no implementer full check, §7).
- Open: none new. Next: reviewer §9.

### 2026-12-03T18:33Z · wf39-impl-T-P0-61 (continued by wf41-impl-T-P0-61 after the 2026-12-03 reboot) · in-progress → review
- Did: no implementation change. Deleted the dead review's untracked probe files (`packages/translate/test/probe-rev61.test.ts`, `packages/translate/test/fixtures/probe-rev61/`, never committed) and the stray `.lake/.lake` copy artefact. Rebased onto `main` (b1fbafeb, 26 new commits: T-P4-15, T-P2-83/84, T-P3-17 and T-BLT-37 claims, T-P2-116 filing). One conflict: the `spec/README.md` Change History cell (append-only, §8) against CCR-EL-284 (T-P4-15, revision 1.283); kept both, this task's CCR-EL-283 entry on top renumbered to revision 1.284 and the Revision field bumped to 1.284. No other file conflicted; `main`'s new commits touch no `packages/front` file and only translate test files (`mutation-expr-s01/s02.test.ts`).
- Commands and results (rebased tree):
  - acceptance: `npx vitest run packages/front/test/lower-stmt.test.ts packages/translate/test/loops.test.ts` → exit 0, 57 passed (real Lean)
  - pre-review gate: `npx vitest run packages/translate` → exit 0, 148 files, 2808 passed; `npx vitest run packages/front` → exit 0, 120 files, 7602 passed. Check-steps 71–75 not re-run: no input of theirs changed since the last entry (the rebase brought no front/translate source change); their generators' `--check` forms below are green.
  - cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (644 valid, 4 warnings: stale tracker on branch, append-only `spec/README.md` overlap with T-P6-33, a T-P3-17/T-P6-33 overlap not involving this task); `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-corpus-lean.mjs --check` → 138 byte-identical; `check-registries && check-links && check-ccr` → exit 0
  - `pnpm check` exits 0 → deferred to §9 step 5
- Load: 1-min 1.5–7 for the gates, 34 at the start of the front suite (an external spike; the suite passed).
- baseline-only: n/a (no implementer full check, §7).
- Open: none. Next: fresh reviewer §9 (F1 fix of the 16:40Z entry not yet reviewed).

### 2026-12-03T17:40Z · wf41-rev-T-P0-61 · review → in-progress (changes requested)
- Scope: second review (after F1), on the branch as rebased by the implementer (base b1fbafeb; `main` is now 000069ec, plan commits only). §9 steps 1–3 for the new diff; steps 4/5 not run (bounce).
- Step 1 (diff): every changed file is inside `touches` (hardening amendment justified, §6.3); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. The `spec/README.md` rebase renumbering (CCR-EL-283 at 1.284 above CCR-EL-284 at 1.283) follows the §8 append-only rule. Deviations 1, 3, 4, 5 stand as accepted by the first review. Deviation 2 ("a logical assignment admits exactly what `x op e` admits") still does NOT hold for every admitted place: see F2.
- Step 2 (acceptance, re-run): `npx vitest run packages/front/test/lower-stmt.test.ts packages/translate/test/loops.test.ts` → exit 0, 57 passed (real Lean; load 27.8).
- Step 3 (independent probes; throwaway fixture with the loops tsconfig, `extractTypeValid` → real Lean `#guard` vs a fresh Node run, deleted after):
  - agree with Node: `o.n ||= 5` returned at a value position (present 3, present 0, absent); `a = (o.n ??= 3)` (present, absent); `o.n ||= 4` inside `if (o.n !== undefined)` (0, 2, absent); `k = k++`; `let a = k, b = k++, c = k`; `const y = ((k = k * 2))`; `const y = k++` in `try`/`finally`; explicit controls `o[k] = o[k] ?? 7` (absent 7, present 3).
  - refused loudly by unrelated pre-existing paths (not this task): `o.p.n ??= 7` and its explicit control `o.p.n = o.p.n ?? 7` (TSL-E314); `xs[i] ??= 9` (TSL-E314); `r["a"] ??= 9` on a `Record` (TSL-E214); `n?: number | null` (TSL-E103); a union of two record types with `n?` (translator refusal, explicit control refused the same way).
  - DISAGREE: F2.
- Reviewer mutations (all killed by `packages/front/test/lower-stmt.test.ts`, 1 failed each): `logicalLeft` key not looked through (`keyNode = left`); the `optional` test inverted; the `read.k !== "field"` guard inverted; the `logic` node's left operand back to `target.read`.
- Findings:
  - [ ] **F2 — `??=` / `||=` on an optional property reached through a NON-literal element key still fail the model where Node assigns (F1 is closed only for `o.n` and `o["n"]`).** Repro (loops tsconfig, `exactOptionalPropertyTypes`): `interface Opt { n?: number; m: number }`, `const k = "n"; let o: Opt = present ? { n: x, m: 1 } : { m: 1 }; o[k] ??= 7; return o.n ?? -1` with `(3, false)` → Node 7, Lean `some (Except.error (JsFault.model ModelError.unsupported))`; `const y = (o[k] ||= 7); return y` with `(3, false)` → Node 7, Lean the same model failure. The explicit `o[k] = o[k] ?? 7` gives 7 in Lean, so the logical form admits less than `x ?? e` does. Cause: `logicalLeft` (`packages/front/src/lower/stmt.ts`) takes the symbol at the element access's KEY node; for `o["n"]` that is the property symbol, but for an identifier key it is the `const k` symbol, which has no `optional` fact, so the write-typed read-back is kept (the F1 path). Fix: resolve the PROPERTY symbol, not the key's (e.g. look `read.name` up on the base expression's type through the adapter, or take the symbol of the access expression itself), or refuse TSL-E215 a logical assignment to an element access whose key does not resolve to the property symbol; then add Node-vs-Lean rows in `loops.test.ts` for `o[k] ??= e` and `o[k] ||= e` with `const k = "n"` (field absent and present, statement and value position) and a front test pinning the left operand's `option` type for that key form.
  - [ ] After the fix: re-run the pre-review gate on the rebased tree (`npx vitest run packages/front`, `npx vitest run packages/translate`, check-steps 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus one at a time), the cheap gates, and a mutation of the new key resolution with its killing test.
- Load: 1-min 24.5–38 during the review (external load; no test failed).
- baseline-only: n/a (no full check, bounce).

### 2026-12-10T21:40Z · wf39-impl-T-P0-61 (continued by wf43-impl-T-P0-61) · in-progress → review
- Did (F2): `logicalLeft` (`packages/front/src/lower/stmt.ts`) no longer takes the symbol of an element access's KEY node; the new `logicalProperty` resolves the written property on the RECEIVER's type by its exact name (`adapter.properties(typeAt(receiver))` + `exactPropertyName(adapter, ctx.types, …)`), so `o[k] ??= e` / `o[k] ||= e` with `const k = "n"` read the optional property's read type (`option num undef`), exactly as `o.n` and `o["n"]` do (F1). A property access keeps `symbolAt(access)`. A key naming no property of the receiver's type refuses `TSL-E215` (defensive, see survivors). The previous agent's uncommitted work was this resolution; kept, with one bug fixed: it compared names with `exactPropertyName(adapter, undefined, …)`, which cannot resolve a computed declaration name, so `o[K] ??= e` for `interface S { [K]?: number }` (`const K = "\uD800"`) was refused `TSL-E215` while the explicit `o[K] = o[K] ?? 7` extracts and agrees with Node; it now passes `ctx.types` (probe: refused before, Lean = Node after).
- Place-shape audit (throwaway fixture, loops tsconfig, `extractTypeValid` → real Lean `#guard` vs fresh Node, present/absent × 3/0; deleted after):
  - agree with Node: `o[\`n\`] ??= 7`, `o["n" as const] ??= 7`, `o[K.N] ??= 7` (const enum), `type` alias receiver (`.n ??=`, `p[k] ||=` value position), `Partial<{ n: number }>` (`.n ??=`, `[k] ??=`), intersection `{ m } & { n? }` (`[k] ??=`), `n?: number | string` with `??= "d"`, computed `[K]` key (after the fix); locals: `v ??= x` from `undefined`, `v ??= 7` on a narrowed-`number` local, `v ||= 5` (statement and value position), `const w = (v ??= 5)`, with explicit controls `v || 5`, `v = v || 5`.
  - refused before this branch's code is reached (unchanged): `o[k]` with a parameter `k: "n"` (TSL-E214, key not a program constant, same for the explicit form); class field (TSL-E205); `o.p.n ??= 7` and `xs[0] ??= 7` (TSL-E314: interior / element writes).
  - an element place (`xs[i] ??= e`) has the same mismatch as F1 (read type `T | undefined` under `noUncheckedIndexedAccess`, write type `T`); today TSL-E314 refuses every element write and the translator has no element-write emission (probed with `keepReceiverMutation`: the explicit `xs[0] = xs[0] ?? 7` does not elaborate either). `logicalLeft` now refuses a logical assignment to an element `TSL-E215` (statement and value position) instead of reading it with the write type, so lifting TSL-E314 cannot reopen F2 there.
  - a local's read-back keeps the checker's target type, the local's DECLARED type, which contains every narrowed read type (sound; an optional parameter's is its `option`, M21).
  - one disagreement, NOT this task's: `let q: number | undefined = …; q ??= 7; const w = (q ||= 5)` does not elaborate in Lean ("Application type mismatch … Bool … expected Prop … @ite"): the `||` truthiness test over the option local, after `q := some (TsLean.Logic.nullish …)`, as a monadic `if` condition. Reproduced with no T-P0-61 form (`q = (q ?? 7) as number | undefined; const w = q || 5`), renaming the local (not T-P2-116's binder) does not help. Loud (the module does not elaborate), never a wrong value. Filed as T-P2-117 (plan commit 1497fc68 on main, `plan(tasks): T-P2-117 …`, depends on T-P2-116, same `truthiness` site).
- Spec (same CCR-EL-283): EL-COMP-008 1.65 entry and the `TSL-E215` row name the key forms and the element refusal (`xs[0] ??= 7`); the spec README CCR-EL-283 entry names the element refusal and T-P2-117.
- Tests: `packages/front/test/lower-stmt.test.ts` "through a non-literal element key…" (fixture `optionalLogicalKey`: `o[k] ??=`, required `o[j] ||=` kept `num`, value position), "a property declared with a computed name…" (`optionalLogicalComputedKey`), "refuses a logical assignment to an element…" (`elementLogical`, `elementLogicalValue`); `packages/translate/test/loops.test.ts` rows `optKeyNullishAssign`, `optKeyOrAssign` (present/absent, 0, NaN, ±Infinity; statement and value position), `optComputedKeyAssign` (present/absent, 0, NaN). `packages/front/test/fixtures/hardening/input.ts` `fillOptional` gains `o[k] ||= x` so the T-CHK-04 panic sweep (`lower-panic.test.ts`) reaches the two new `certain` reads (it failed on them in the first front run).
- Commands and results (rebased onto main 3543e53b):
  - acceptance: `npx vitest run packages/front/test/lower-stmt.test.ts packages/translate/test/loops.test.ts` → exit 0, 60 passed (real Lean)
  - pre-review gate: `npx vitest run packages/front` → exit 0, 120 files, 7606 passed (after the hardening fix; the run before it: 1 failed, `lower-panic.test.ts` unreached sites, fixed); `npx vitest run packages/translate` → exit 0, 148 files, 2809 passed (on 3543e53b, after T-BLT-37 landed); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` → exit 0 for each of 71-census-freshness (before the last rebase; main's new commits change no front/translate source), 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus (one command per step, on 3543e53b)
  - cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (645 valid, 4 warnings: stale trackers on the branch, append-only `spec/README.md` overlaps, T-P3-17/T-P6-33 digest overlap); `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-corpus-lean.mjs --check` → 138 byte-identical; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
  - `git diff --name-only main...HEAD` → only `touches` paths and this task file; trackers untouched
  - `pnpm check` exits 0 → deferred to §9 step 5
- Implementer mutations (mutation → killing test):
  - M23 element access resolved by the key node's symbol again (the F2 bug) → lower-stmt "through a non-literal element key…", "a property declared with a computed name…"; loops "every loop shape agrees with Node"
  - M24 `exactPropertyName(…, undefined, …)` (no type-map context) → lower-stmt "a property declared with a computed name…"; loops (the fixture's `optComputedKeyAssign` refused)
  - M25 element refusal removed → lower-stmt "refuses a logical assignment to an element…"
  - M27 property access resolves no symbol → lower-stmt "…READ type… (review F1)"
  - survivor M26 (`?? null` → `?? undefined`: a key naming no property keeps the write-typed read instead of refusing): equivalent on every type-valid input — `recordElementKey` only yields a key of a declared record field, or of a union holder, where an element key absent from some member is a checker error (TS7053) that extraction refuses first; kept as a defensive refusal.
- Load: 1-min 17–33 (external); every heavy step waited for < 24 before starting.
- baseline-only: n/a (no implementer full check, §7).
- Open: T-P2-117 (filed). Next: reviewer §9 (F2 fix).

### 2026-12-10T23:10Z · wf43-rev-T-P0-61 · review → review (approved (train))
- Scope: third review (F2 fix). §9 steps 1–4 for the new diff, then step 5 as the merge train's pre-merge gate (this wave names the train, §9.1; not a solo exception: no §7 (a)/(b) path, not an exit task, priority normal).
- Rebase: onto `main` 04bdf86c (T-FLOW-37: `packages/translate/src/{funs,lean-names,scope}.ts`, translate tests, `scripts/check-regeneration.mjs`); clean, no conflict. All results below are on the rebased tree.
- Step 1 (diff): `git diff --name-only main...HEAD` → only `touches` paths and this task file; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. F2 fix read: `logicalProperty` resolves an element key's property on the receiver's type by exact name (with `ctx.types`, so a computed `[K]` declaration resolves); a property access keeps `symbolAt`. Deviations judged: the element refusal (TSL-E215, `logicalLeft` `read.k === "index"`) is accepted: it keeps F1's read/write-type mismatch from reopening on elements when TSL-E314 is lifted, is inside touches, and the spec row/entry state it; the hardening `fillOptional` extension is accepted (already in touches by the earlier §6.3 amendment); T-P2-117 is on `main` (`.plan/phases/P2-translator/tasks/T-P2-117-option-truthiness-if-condition.md`). Survivor M26 (`?? null` → `?? undefined`) accepted as equivalent on type-valid input (a key absent from the receiver is a checker error refused earlier).
- Step 2 (acceptance, re-run): `npx vitest run packages/front/test/lower-stmt.test.ts packages/translate/test/loops.test.ts` → exit 0, 60 passed (real Lean).
- Step 3 (independent probes; throwaway rows added to the loops fixture/test, real Lean vs fresh Node, restored after, `git status` clean):
  - agree with Node: `o[k] ??= 7` on an optional property INHERITED from a base interface (`interface RevDer extends RevBase`, present/absent); `const w = (o[k] ||= 5)` on the same (present 3, present 0, absent); `Partial<Record<"n" | "m", number>>` with `o[k] ??= 7` (present/absent).
  - fails loudly, not this task's: a NUMERIC property name (`interface { 0?: number }`) does not elaborate in Lean ("unexpected character; expected decimal number"), and the explicit control `o[z] = o[z] ?? 7` (no T-P0-61 form) fails the same way: pre-existing translator gap in numeric field names, never a wrong value. Combining `o[k] ??= 7; const w = (o[k] ||= 5)` on one place gives the T-P2-117 Bool/Prop `ite` error (already filed).
  - Reviewer mutations on `packages/front/src/lower/stmt.ts` (each killed by `packages/front/test/lower-stmt.test.ts`): R1 `logicalProperty` returns the receiver's first property (1 failed: "through a non-literal element key…", the required `m` kept `num`); R2 element refusal disabled (1 failed: "refuses a logical assignment to an element…"); R4 receiver type taken from the element node instead of its `expression` (3 failed); R5 the element/property branch inverted (3 failed); R6 name comparison inverted (3 failed). Test mutation: hardening `fillOptional`'s `o[k] ||= x` replaced by `o.n ||= x` → `packages/front/test/lower-panic.test.ts` 1 failed ("every contained read and certain wrap … is reached"). Survivors: none.
- Step 4 (cheap gates): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (645 valid, 4 warnings: stale tracker on branch, append-only `spec/README.md` overlaps, T-P3-17/T-P6-33 digest overlap); `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-corpus-lean.mjs --check` → 138 byte-identical; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0.
- Step 5 (pre-merge gate, rebased tree): R4: the task lists no regenerated artifact and both generators' `--check` are byte-identical, so nothing to regenerate. `npx vitest run packages/front` → exit 0, 120 files, 7606 passed; `npx vitest run packages/translate` → exit 0, 149 files, 2815 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` → exit 0 for each of 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus (one command per step).
- `pnpm check` exits 0 → left to the merge train's full gate (§9.1 step 4 ticks it).
- Load: 1-min 14–18 throughout.
- baseline-only: n/a (no full check here; the train runs it).
- Observation for the owner (not filed here): numeric property names (`{ 0?: number }`) do not elaborate in the translator's Lean output (see step 3).
- Verdict: approved (train)
train: ready

### 2026-12-10T22:31Z · wf43-train-2 · review → in-progress (changes requested: merge train wf43-train-2 full gate red)
- Train wf43-train-2 (§9.1): stack on main 1a0e995f = T-P2-111 then T-P0-61, cherry-picked cleanly (top c607d748). R4: no regenerated artifact listed, nothing regenerated.
- Full gate: `pnpm check` on the stack top → **exit 1**, aborted at `53-loop-examples`: "gen-loop-examples: lean/TsLean/Examples/EmittedLoops.lean differs from the emission of packages/translate/test/fixtures/loops/input.ts; run: node --experimental-strip-types scripts/gen-loop-examples.mjs, then re-check the proofs in lean/TsLean/Examples/EmittedLoopProofs.lean".
- Bisect (targeted, `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 53-loop-examples`): prefix main+T-P2-111 → exit 0; prefix +T-P0-61 → exit 1. Culprit: this task's change to `packages/translate/test/fixtures/loops/input.ts` (new records `Counter`, `OptN`, `SurrogateN`, a `\u{D800}`-named record, `EnumXY`, …), which `scripts/gen-loop-examples.mjs` emits into `lean/TsLean/Examples/EmittedLoops.lean` (regeneration probe: 813 insertions, 470 deletions; discarded).
- Changes requested:
  - [ ] Either regenerate `lean/TsLean/Examples/EmittedLoops.lean` with `node --experimental-strip-types scripts/gen-loop-examples.mjs` (a §6.3 touches amendment: the file is not in touches and not in the D-11 regenerated class) and confirm `lean/TsLean/Examples/EmittedLoopProofs.lean` still builds (check-steps 52 and 53 green), or keep the new rows out of the loops fixture that feeds the emitted examples (e.g. a separate fixture) so EmittedLoops.lean stays byte-identical.
  - [ ] Add `53-loop-examples` (and 52 if the Lean file changes) to the pre-review gate list in the handoff; it is a check-step whose input this diff changes.
- Steps after 53 were not reached (the gate aborts on the first failed step). Load at bisect: 5.59 8.76 11.38.
- No main-side failure: the prefix without this task passes step 53.

### 2026-12-10T22:45Z · wf39-impl-T-P0-61 (continued by wf43-impl-T-P0-61) · in-progress → review
- Did (merge-train bounce, check-step 53): rebased onto `main` 7993f0ba (one conflict, `spec/README.md` append-only Change History: T-P3-17's CCR-EL-285 took revision 1.284, so this task's CCR-EL-283 entry is now revision 1.285 on top; no other conflict). Regenerated `lean/TsLean/Examples/EmittedLoops.lean` with `node --experimental-strip-types scripts/gen-loop-examples.mjs` (the first option of the train's finding: the new loops-fixture rows are this task's Node-vs-Lean acceptance and the generator exists to keep the emitted examples in step with that fixture).
- Touches amended (§6.3): `lean/TsLean/Examples/EmittedLoops.lean` (generated from `packages/translate/test/fixtures/loops/input.ts`, which this task changes; not in the D-11 class, so not caught by R1). No claimed/in-progress/review task touches it (grep of both roots at amendment); `node scripts/check-plan.mjs` → 645 valid, no new warning.
- Regeneration content: 23 new `def`s (the new fixture rows), none removed; all 470 deleted lines are fresh-name counter renumbering only (`git diff` of the file with `_[0-9]+` normalised: 0 removed lines without an identical added line). `lean/TsLean/Examples/EmittedLoopProofs.lean` is unchanged and still builds. Two new `unusedVariables` linter warnings (the `k` local of `optKeyNullishAssign`/`optKeyOrAssign`, emitted as written in the fixture) are warnings, not errors.
- Acceptance:
  - `npx vitest run packages/front` → exit 0, 120 files, 7700 passed
  - `npx vitest run packages/translate` → exit 0, 150 files, 2855 passed (includes `loops.test.ts`, real Lean vs fresh Node, and `discarded-expression-statement.test.ts`, which reads the generator)
  - `pnpm check` exits 0 → deferred to §9 step 5
- Pre-review gate (one command per step, `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`): exit 0 for each of 52-lake-tslean-examples (builds `TsLean.Examples` incl. `EmittedLoopProofs`, axiom audit clean), 53-loop-examples (byte-identical regeneration + the Node checks of every proved statement), 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus. Before the regeneration, 53 failed on the rebased tree exactly as the train reported.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (645 valid, 2 warnings: stale tracker on the branch, append-only `spec/README.md` overlap with T-PS-25); `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-corpus-lean.mjs --check` → 138 byte-identical; `gen-loop-examples.mjs --check` → exit 0; `node scripts/check-lean-axioms.mjs TsLean.Examples` → clean; spec `check-registries && check-links && check-ccr` → exit 0.
- Determinism: `gen-loop-examples.mjs` run twice → byte-identical (`cmp`).
- Implementer mutations: no guard, branch, refusal or fallback added or changed in this round (a regenerated file and a touches line); the step-53 staleness check itself is the guard, and it failed before the regeneration (shown above).
- Note for the reviewer: an existing file under `lean/TsLean/**` now changes; §9's DRT-mutation exception does not apply (this task's acceptance has no `drt-mutation.mjs` run).
- Load: 1-min 7–11 throughout.
- baseline-only: n/a (no implementer full check, §7).
- Open: none. Next: reviewer §9 / merge train (add 52 and 53 to the gate list).

### 2026-12-10T23:58Z · wf43-rev-T-P0-61 · review → review (approved (train))
- Scope: fourth review, after the merge-train bounce (wf43-train-2, check-step 53). §9 steps 1–4 for the new diff (`4f840933..eaf495c0`: the regenerated `lean/TsLean/Examples/EmittedLoops.lean`, the touches amendment, the handoff), then step 5 as the train's pre-merge gate (this wave names the train; not a solo exception: `lean/TsLean/**` is not a §7 (a)/(b) path, not an exit task, priority normal).
- Rebase: the branch already sits on `main` 7993f0ba (merge-base = `main` HEAD), nothing to do. The `spec/README.md` Change History renumbering (CCR-EL-283 at revision 1.285 above T-P3-17's CCR-EL-285 at 1.284, Revision 1.285) follows the §8 append-only rule.
- Step 1 (diff): `git diff --name-only main...HEAD` → only `touches` paths and this task file; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deviations judged: the §6.3 amendment adding `lean/TsLean/Examples/EmittedLoops.lean` is accepted (the file is the generated emission of `packages/translate/test/fixtures/loops/input.ts`, which this task changes; check-step 53 gates it; no claimed/in-progress/review task in either root names it, grep). Regeneration content reproduced independently: diff vs `main` with `_[0-9]+` normalised → 0 deleted lines without an identical added line (470 deleted, all fresh-name renumbering); 23 new `def`s, all the new fixture rows (and their helpers `SURROGATE`, `failNum`, `failBool`, `upd`), none removed. Owner field `wf39-impl-T-P0-61` kept per the earlier "continued by" precedent: accepted.
- Step 2 (acceptance, re-run): `npx vitest run packages/front/test/lower-stmt.test.ts packages/translate/test/loops.test.ts` → exit 0, 60 passed (real Lean vs fresh Node).
- Step 3 (independent probes): `gen-loop-examples.mjs --check` with `def returnPre` renamed in the committed file → exit 1 (killed); with `main`'s `EmittedLoops.lean` restored → exit 1 (killed, the train's failure); generator run twice → byte-identical to the committed file both times (`cmp`); file restored, `git status` clean. No implementation code changed in this round (the earlier rounds' reviewer mutations stand: R1–R6 and the hardening test mutation, all killed). Survivors: none.
- Step 4 (cheap gates): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (645 valid, 2 warnings: stale tracker on the branch, append-only `spec/README.md` overlap with T-PS-25); `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-corpus-lean.mjs --check` → 138 byte-identical; `gen-loop-examples.mjs --check` → exit 0 (Node agrees / diverges as stated for every proved statement); `node scripts/check-lean-axioms.mjs TsLean.Examples` → clean; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0.
- Step 5 (pre-merge gate, tree = `main` 7993f0ba + branch): R4: no D-11 regenerated artifact listed (`EmittedLoops.lean` is outside the class; its generator is verified above), nothing to regenerate. `npx vitest run packages/front` → exit 0, 120 files, 7700 passed; `npx vitest run packages/translate` → exit 0, 150 files, 2855 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` → exit 0 for each of 52-lake-tslean-examples, 53-loop-examples, 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus (one command per step).
- `pnpm check` exits 0 → left to the merge train's full gate (§9.1 step 4 ticks it).
- Load: 1-min 8–14 throughout.
- baseline-only: n/a (no full check here; the train runs it).
- Verdict: approved (train)
train: ready

### 2026-12-11T00:50Z · wf43-train-3 · review → done
- Merge train §9.1 wf43-train-3 (carried T-P2-111, T-P0-61 in that order; stacked by cherry-pick on main 0f368d9b; R4: no carried task lists a D-11 regenerated artifact, nothing regenerated).
- full gate: train wf43-train-3, `pnpm check` on the stack top 8dc6f6c7 → exit 0, "run-check: all steps passed"; vitest 440 files passed, 14984 tests passed, 3 failed = the 3 known-baseline KNOWN-FAILURE evaluate-decision.differential tests (baseline-only); load at start 4.27, peak 1-min about 32 during the run. `main` did not move during the gate.
- The `pnpm check` exits 0 acceptance line is ticked from that run. Status done; merged --ff-only by the train.
