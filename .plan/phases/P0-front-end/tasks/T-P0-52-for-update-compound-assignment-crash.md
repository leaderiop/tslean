---
id: T-P0-52
title: "A compound assignment in a `for` update crashes extraction instead of lowering or refusing"
phase: P0
lane: front
status: done
owner: omp-front-58
claimed_at: 2026-09-30T14:50Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/lower-containment.test.ts"
  - ".plan/phases/P0-front-end/tasks/T-P0-61-value-position-updates.md"
  - ".plan/phases/P0-front-end/tasks/T-P0-62-exponentiation.md"
  - ".plan/phases/PS-smt/tasks/T-PS-16-smt-name-injective.md"
  - "packages/front/test/lower-stmt.test.ts"
  - "packages/front/test/fixtures/**"
  - "packages/translate/test/fixtures/loops/input.ts"
  - "packages/translate/test/loops.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/fixtures/oracle/**"
kpis: [TSL-S1, TSL-C1]
adrs: []
evidence: []
ccr: CCR-EL-164
---

# T-P0-52 — A compound assignment in a `for` update crashes extraction instead of lowering or refusing

## Goal

`for (let i = 0; i < n; i += 1) { … }` extracts: the update lowers exactly like the statement `i += 1` (assign + arithmetic), and `i++` in the update position lowers the same way instead of being refused with `TSL-E215`. No input makes `extractProgram` throw.

## Why

Found by T-PS-10 while building the SMT differential fixture (2026-09-29). With

```ts
export function f(n: number): number {
  for (let i = 0; i < 3; i += 1) { if (i === 1) return n }
  return 1
}
```

`extractProgram` **throws** `TypeError: node.getStart is not a function` (`span.ts:42`, from `lowerAssignment` ← `lowerExpressionStatement` ← `lowerForLoop`, `packages/front/src/lower/stmt.ts:468`): the for-update path hands `lowerAssignment` something that is not a node (a synthesized desugaring), so the whole program's extraction dies, not just this declaration. The same loop with `i = i + 1` extracts; with `i++` the declaration is refused `TSL-E215` ("postfix update desugars at statement level"), although the update clause is a statement position. `for (…; …; i++)` is the most common loop shape in real code, so it also costs coverage (TSL-C1) and SMT reach (TSL-C6).

## Read first

- `packages/front/src/lower/stmt.ts`: `lowerForLoop` (≈ line 468), `lowerExpressionStatement`, `lowerAssignment`
- `packages/front/src/lower/expr.ts`: `desugarCompoundAssignment`
- `packages/front/src/span.ts:42`

## Deliverables

- The for-update clause lowers `x += e`, `x -= e`, `x *= e`, `x++`, `x--`, `++x`, `--x` through the same statement-level desugaring as a standalone expression statement.
- Anything the update cannot lower is a located diagnostic on the declaration; `extractProgram` never throws on user input.
- Tests in `packages/front/test/lower-stmt.test.ts` for each update form, and one that asserts the crash shape above extracts.

## Acceptance criteria

- [x] the function above extracts, its loop `update` is `[{ k: "assign", target: { k: "local", local: "l:i" }, value: <i + 1> }]`
- [x] `i++` in the update position extracts the same TSIR
- [x] `pnpm check` exits 0

## Scope added at the T-P2-32 merge (from the dropped duplicate T-P0-55)

T-P0-55 (filed by omp-translate-32 during T-P2-32) described the same crash; it is dropped as a duplicate and its extra findings belong here:

1. **Statement-level `k++;` / `k--;` / `++k;` / `--k;`** are refused `TSL-E215` too (not only in the `for` update): lower them like `k = k ± 1`. Update expressions at VALUE position (`a[i++]`) stay `TSL-E215`.
2. **Label stack.** `LabelState.loopStack` is pushed only by `lowerForLoop` (never popped there) and popped by `lowerLabeled` for every labelled loop (`while`, `do…while`, `for…of` never push), so `outer: while (c) { for (…) {…} continue outer }` is refused `TSL-E237` although `outer` is the innermost loop at the `continue`. Push/pop symmetrically for every loop kind.
3. **`TSL-E237` / `TSL-E235` and the amended ADR-EL-010.** The translator now carries `break`/`continue` of any enclosing loop and `return` across loops and `try` (`TsLean.Loop.run` outcomes; ADR-EL-010 amendment approved by the owner 2026-09-30). Decide, and record in EL-COMP-008 under a CCR, whether `TSL-E237` (`continue outer` from a nested loop — the T-P2-32 reviewer probe `deepBreak`/`ofContinue` hit it) is retired. Reviewer finding (T-P2-32 review probe): a `switch` case that ends in `continue`, `break L` or `continue L` is refused `TSL-E235` ("fall-through") although it cannot fall through — treat those as case terminators like `break`/`return`/`throw`.
4. Once a `for (let i = 0; i < n; i++)` extracts, add Node-checked rows for it (and for a `continue outer`/`case …: continue` shape if item 3 admits them) to the T-P2-32 loop fixture (`packages/translate/test/fixtures/loops/input.ts`, `loops.test.ts`).

Acceptance (added): the three probes of item 1–3 extract (`status: extracted`, no `TypeError`), `pnpm vitest run packages/front/test/lower-stmt.test.ts packages/translate/test/loops.test.ts` passes.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · omp-smt · created
- Filed from T-PS-10 (not an SMT soundness issue: extraction crashes, so nothing reaches the analyzer). Repro: the snippet above in a fresh tsconfig project, `extractProgram(tsconfig, { repoRoot })`.

### 2026-09-30 · omp-reviewer · scope extended
- Merged T-P0-55's extra findings (statement-level `x++`, the label stack, the `TSL-E237` decision, the loop-fixture row) and the T-P2-32 review's `TSL-E235` finding into this task; T-P0-55 is `dropped` (duplicate). Size S → M; touches extended accordingly (the loop fixture, EL-COMP-008 + spec/README for the CCR if a code changes meaning).


### 2026-09-30T16:20Z · omp-front-58 · in-progress → review
- **Branch is stacked on `tsl/T-P0-58-bare-block-scope`** (5ede26b) — merge T-P0-58 first (spec/README revision 1.165 follows T-P0-58's 1.164; `module.ts` keeps T-P0-58's `beginDeclaration` before `containFailure`).
- Crash: `lowerForLoop` lowered the head through stand-in nodes (`syntheticVariableStatement`/`syntheticExpressionStatement`, no `getStart`), and `lowerAssignment` took `span(node)` of the stand-in on the compound path. Removed: a `for` initialiser lowers with `lowerDeclarationList(list, list)`, an initialiser/update expression with `lowerExpressionAsStatement(expr)` (the statement lowering calls the same function), so every refusal is located at a real node. Robustness: `containFailure` (`module.ts`) wraps each top-level declaration: any exception refuses that declaration with a located `TSL-E241` (message names the failure), rolls back functions/constants/externals/assumptions it pushed, resets the label state, `genDepth` and the local scope; the next declaration lowers cleanly. The post-lowering well-scopedness check still fails the extraction (internal error by design, T-P0-54).
- Admitted (value discarded: statement, `for` init/update, comma list there): `x++`, `x--`, `++x`, `--x` → `assign x = x ± 1` (the `1` typed like the source literal, so `i++` and `i += 1` lower to identical TSIR); `*=`, `/=`, `%=` besides `+=`/`-=` (result typed `num`, it was the right operand's type — a literal type for `x += 1`); comma lists. Refused `TSL-E215`: value positions (`xs[i++]`, `const y = x++`), a non-`number` place or operand (ToNumeric: `k++` on a bigint), `**=`, logical assignments → T-P0-61. Exact JS: ToNumeric of a number is itself, so `++` is `JsNum.add _ 1`: NaN → NaN, ±Infinity → itself, a fraction → the model's `nonIntegral` failure (documented `model` rows).
- **Found and fixed (silent, not in the task):** `a ** b` lowered to TSIR `floorDiv` (`2 ** 3` = `Math.floor(2/3)` = 0 in Lean and SMT, 8 in Node; probe in scratch `p52pow/`). Now `TSL-E214` (test `power`); modelling it is T-P0-62.
- Labels: `inLoop` pushes/pops the label (or null) and the depth for every loop kind (`for` pushed and never popped; `while`/`do`/`for…of` never pushed; `lowerLabeled` popped the loop stack for every labelled loop). `continue L` is admitted for any enclosing labelled loop; `TSL-E237` retired (registered, never produced — EL-COMP-008 row says so). Switch: a case that cannot complete normally (ends in `break`/`continue`, labelled or not, `return`, `throw`, or an `if` whose branches all leave) is not a fall-through (`TSL-E235` narrowed); a `break` in a switch outside any loop was `TSL-E230 break outside a loop` (found by T-P0-58) — `switchDepth` fixes it.
- Node-vs-Lean (real compiler, fresh Node per row; `packages/translate/test/loops.test.ts`, 34 new rows / 11 functions, all agree): forPlusEq(7)=7; sumUpTo(5)=10, (0)=0, (NaN)=0, (2.5)=3 → model nonIntegral; countDown(4)=37, (0)=33; meet(6)=3, (7)=4, (0)=0; compound(5)=0, (-4)=-3, (1)=1, (NaN)=NaN, (Infinity)=NaN; bump(1)=2, (-1)=0, (0.5)=1.5 → model nonIntegral, (NaN)=NaN, (Infinity)=Infinity, (-Infinity)=-Infinity; skipRows(3)=104, (0)=0; labelStack(5)=35, (0)=0; firstPairs([1,4,2,3])=4, ([1,2])=200, ([])=0; caseJumps(2)=22, (5)=34, (0)=0; caseThrow(1)=10, (7)=7, (0)=throws Zero.
- Oracle differential (T-P4-02 native fixture oracle, `oracle.test.ts` "`++`/`--`, compound assignment…"): six functions (sumUpTo, stepDown, compound, bump, skipRows, caseJumps) × 16 seeded ints (seed 1592606834 = 0x5eed4020 ^ 0x52, logged) + NaN, ±Inf, -0, 0.5, -2.5: 117 agree, 12 `outside:fail:nonIntegral` (fractions), 3 `outside:div?` (sumUpTo(+Inf) and the like diverge on BOTH sides: `i++` stops changing at 2^53; Node timeout asserted), 0 disagree.
- Failing-first on main (a5712ac): the new loop fixture makes `extractProgram` throw `node.getStart is not a function` (all declarations lost); without `forPlusEq` main refuses sumUpTo/countDown/compound/bump/skipRows/labelStack/firstPairs/caseJumps `TSL-E215`, meet `TSL-E204`, caseThrow `TSL-E235`; `hasContinueOuter` was `TSL-E237`. The containment test fails with the `TypeError` when `containFailure` rethrows (checked by patching it).
- Census: TSIR goldens and the Lean corpus are byte-identical (no corpus function uses these forms); the qadi census (`scripts/tsl-census.mjs`) needs the external qadi checkout and was not run.
- Acceptance: `pnpm vitest run packages/front/test/lower-stmt.test.ts packages/translate/test/loops.test.ts` → 34 passed; `lower-containment.test.ts` → 1 passed; oracle native fixture → 6 passed; `pnpm check` → exit 0 (3966 + 7 tests; load 7–16); `pnpm tsc -p packages/tsconfig.json` → 0; generators `--check` ×2 → 48 / 129 byte-identical; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests tsl-oracle` → 0; `check-lean-axioms` ×4 → clean; spec gates → 0 (161 CCRs); `check-plan` → 0.
- Deviations: touches extended (`expr.ts` for `**`, `module.ts`, `diagnostics.ts`, the containment test/fixture, oracle fixture/test, three follow-up task files). The containment test mocks `stmt.ts` with `vi.doMock` + `vi.resetModules()` scoped to the test (the suite runs `isolate: false`) and triggers only on a marker comment.
- Follow-ups filed: T-P0-61 (updates/assignments at a value position, `**=`, logical assignments), T-P0-62 (model `**`: TSIR op + `JsNum.pow`), T-PS-16 (`smtName` not injective; from the T-P0-58 audit).

### 2026-09-30T04:00Z · omp-reviewer · review → done (approved, merged)
- Rebased with `git rebase --onto main 5ede26b` (T-P0-58 had merged rebased; its old commits dropped): change-history cells renumbered — spec/README **1.166** (1.165 is T-P0-58's), EL-COMP-008 **1.20** (1.19 is T-P3-11's; the README entry cites 1.20). CCR-EL-164 unique. Goldens, corpus, sample regenerated: byte-identical to `main`.
- (a) Containment. **Rollback was incomplete — fixed by the reviewer** (`module.ts` `containFailure`, test "rolls back everything the failed declaration registered…", fixture `containment-rollback/a|b`): a declaration whose body lowered for real and then threw left (1) the record type it had mapped lazily (`RecordLeftRight`) in the module's `types`, (2) a shifted assumption counter (`after`'s cast became `a:cast.2`, `a:cast.1` without the failed declaration), (3) its partial diagnostics. Worse by construction: the type mapper's union transaction (`types.ts`, `ctx.ids.set` before pass 2) restores only on a refusal, so a throw inside it left a type id with no declaration for every later declaration. Now the snapshot covers `ctx.types` (decls, ids, aliases, refusedEnums, namedAliases, expanding, typeBindings, diagnostics), `assumeCounter` and `ctx.diagnostics`; the test asserts the module equals the extraction of the same file without the declaration (spans aside) and fails on the unfixed code. Validator still fatal: `assertWellScoped` runs in `extractProgram` after `buildProgram`, outside `containFailure` (scope tests "…l:elsewhere" and "…bound twice in one declaration" reject the extraction). `bug()` raised inside a declaration's lowering is now contained as `TSL-E241` (message kept); state is restored, so no other declaration sees it.
- (b) Updates vs Node (reviewer harness, real Lean, fresh Node): `incUnsafe(5)`=1, `(NaN)`=NaN, `(Infinity)`=NaN (∞−∞), `(2^53)` → model `unsafeNumber` (Node 0: rounding; never a value); `decr(10)`=9, `(-Infinity)`=-Infinity; `modAssign(-5,3)`=-2, `(5,-3)`=2, `(0,5)`=0, `(5,0)`=NaN, `(7,7)`=0; `divAssign(6,3)`=2, `(0,0)`=NaN, `(7,2)` → `frac` (3.5, value-erased), `(1,0)` → model `signOfZero`; `mulAssign(0,-1)` (1/−0) → model failure, `(2,3)` → `frac`; `incOwn([1,2])`=15; comma lists in a `for` head (`commaOrder(4)`, `(0)`) agree. Refused, as required: `i++`/`i*=2`/`i+=5` after a closure captured `i` → `TSL-E302` (late capture write), `n++` inside a lambda on a captured `n` → `TSL-E302`, `o.n++` on a local record → `TSL-E314`, value positions (`const y = x++`, `xs[i++] = 1`) and `bigint` `x++` → `TSL-E215`, `**=`/`??=`/`||=`/`&&=`/`<<=`/`>>>=`/`&=` → `TSL-E214`.
- (c) Jumps vs Node (own shapes, all agree): switch inside a labelled `for…of` + inner `for` with `continue outer` from a case (`[1,2,3]`, `[]`), `break` in a switch outside any loop (0, 1, 9), `continue outer` from a `while` in a `for…of`, `break outer` (5, 2), `do…while` with `continue` (5, 0), switch in `while` with `break` and `continue` cases (7, 0), a case ending in `throw` (3). Genuine fall-through still refused `TSL-E235` (`fallThrough`, and `ifFallThrough`: a case ending in an `if` with one branch falling through). The 34 implementer rows and the oracle differential pass in `pnpm check`.
- (d) Operator audit (front-end mapping read against ECMA-262 + probes): `+` num/num → `add`, string-involved → `strConcat`, else refused; `-` `*` `/` `%` → `sub` `mul` `div` `mod` (num only; `%` sign = dividend's, probed); `<` `<=` `>` `>=` num only; `===`/`!==` → num `eq`/`ne` (NaN ≠ NaN, 0 = −0, probed) or identity-checked `eq`; `&&` `||` `??` → value-returning `logic`; unary `-` → `neg`, `!` → `not`; `typeof` → `typeTest`. Refused: `**` (was `floorDiv`: fixed here), `==`/`!=` (E200), `in` (E201), `void` (E203), comma in value position (E204), unary `+`, `~`, `>>>`, `>>`, `<<`, `&`, `|`, `^`, `delete`, `instanceof`, every other compound assignment (E214). No other operator maps to a wrong TSIR op. Loud translator gaps found (not silent): `&&`/`||`/`!` on numbers and `"x" + 1`/`s += 1` (number-literal part) do not elaborate → **T-P2-41**; `typeof` as a value → `TSL-E500`.
- `**` also closes **T-P0-60** (filed on `main` by omp-smt-2 for the same miscompilation, instruction 1's "or refuse it"): `pow`/`powAssign` refused `TSL-E214`, so the declaration never reaches the analyzer (no BOUNDED). T-P0-60 dropped as absorbed; modelling `**` stays T-P0-62 (the `lib:es/Math#pow` lowering is an option there).
- Gates (rebased branch + reviewer fix): `pnpm check` → exit 0 (4016 + 7 tests, ≈ 9 min; load 11 → 53 → 8.6, unrelated processes); `pnpm tsc -p packages/tsconfig.json` → 0; `gen-tsir-goldens --check` ×2 → 48 byte-identical; `gen-corpus-lean --check` ×2 → 129 byte-identical; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests tsl-oracle` → 0 (233 jobs); `check-lean-axioms` TsLean/TsLeanCorpus/TsLeanCorpus.Oracle/TsLeanProofs → clean; `check-registries`/`check-links`/`check-ccr` (162)/`check-dod-table` → 0; `check-plan` → 0; per-module `lake build TsLeanCorpus.Apps.<M>` → 47/47.
