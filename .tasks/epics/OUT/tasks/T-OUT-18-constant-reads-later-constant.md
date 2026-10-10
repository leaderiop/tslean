---
id: T-OUT-18
title: "A module constant that reads a constant declared after it (`export const C = LATER; export const LATER = 5`) is emitted although Node throws a ReferenceError at module load"
phase: OUT
lane: translate
status: done
owner: impl-out18
claimed_at: 2026-10-10T20:41Z
size: S
priority: critical-path
depends_on: [T-OUT-15]
human_gate: null
touches:
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/test/constant-calls-function.test.ts"
  - "packages/translate/test/fixtures/constant-calls-function/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-232
decision: [D-05]
findings: [C10.15]
fulfils: []
relates: [T-OUT-15, T-OUT-13, T-OUT-16, T-OUT-17]
---

# T-OUT-18 — A constant that reads a constant declared after it

> **Filed 2026-10-10 under PROTOCOL §6.5** from the T-OUT-15 review (`[reviewer-out15]`). Soundness: Lean accepts a module that Node refuses to load. Pre-existing on `main`; T-OUT-15 closed only the through-a-function half.

## Goal
A module constant whose initialiser reads (directly, or through a chain of constants and total pure functions) a constant of the same module that starts after it is a located refusal (`TSL-E502`, detail naming the later constant and the temporal dead zone), because JavaScript throws a `ReferenceError` when the module loads. Constants read in declaration order are unchanged.

## Why
- Reproduced on `main` (verified 2026-10-10, scratch probe: `extractProgram` + `translate` + real Lean + Node):
  - `export const C: number = LATER; export const LATER: number = 5` -> Node: `ReferenceError: Cannot access 'LATER' before initialization` (load exit 3). The front end does not refuse (TS2448 is not a refusal), `translate` emits both (`C:emitted,LATER:emitted`), real Lean elaborates (exit 0).
  - `export const C = LATER; export const D: number = C + 1; export const LATER = 5` -> the same, with `D` following `C`.
  - Control, declaration order `LATER`, `C`, `D`: Node loads (exit 0), all emitted.
- T-OUT-15's TDZ rule lives in `funs.ts#evaluationBlocker`, which (a) runs only for a constant whose emission needs bindings, so `C = LATER` (a pure term) never reaches it, and (b) states "Constants it reads are not followed", so `D = C + 1` is judged on its own. It refuses only a constant that reaches a later declaration through a function. The direct constant-to-later-constant read, and the chain, need the same rule.
- T-OUT-13's `emitOrder` (`program.ts`) puts every constant that reaches a function after the functions and orders constants callee-first, which hides the TDZ: Lean accepts what Node rejects. The refusal must therefore use the SOURCE order (`span.start`), not the emit order.

## Findings addressed
- **C10.15**: closed by Deliverables.

## Decision
- **D-05:** the check belongs in the translator next to `emitOrder`/`evaluationBlocker` (the front end has no refusal for it and the TSIR holds the spans). Where exactly (a walk in `emitConstant` that runs for every constant, before the bindings branch; or a `ProgramIndex` query beside `emitOrder`) is the implementer's, recorded in the handoff. A constant that is refused makes every declaration that reads it `TSL-E507`, as for any refused constant.

## Read first
- `packages/translate/src/funs.ts#evaluationBlocker` (the `declared after` rule and the `decl.kind === "constant"` skip), `#emitConstant`; `packages/translate/src/program.ts#emitOrder`; the T-OUT-15 handoff (finding (2), TDZ) and review (gap (a)); `packages/translate/test/constant-calls-function.test.ts` (`late-constant`, `late-function`).

## Deliverables
1. The rule, applied to every constant (pure-term or binding initialiser): refuse when the initialiser reaches, over `call`/`value` edges and through constants and functions, a constant of the same module whose span starts after the reading constant. Cross-module reads cannot be in a dead zone (import cycles are `TSL-E511`).
2. Tests in `constant-calls-function.test.ts` + fixtures, Node vs real Lean: the direct read, the chain `D = C + 1`, a read through a function (still refused as before), the declaration-order control (emitted, Lean value equals Node's), a self-read (`export const S = S + 1`, Node: ReferenceError; refusal or `TSL-E500`, whichever exists today stays). Each refused fixture is asserted to fail to load in Node.
3. Interplay: a hoisted `function` declared below stays T-OUT-16's; do not change that rule here.

## Instructions
1. Reproduce (above). 2. Test first (the fixtures must fail on `main`), then the fix. 3. `pnpm exec vitest run packages/translate`; the five `scripts/gen-*.mjs --check`; `pnpm check` once. 4. A new spawning test file would need `vitest.config.ts` SPAWNING_TESTS: this task extends the already registered test file instead.

## Tests replaced (deleted / moved)
- **New at the interface:** the rows above in `constant-calls-function.test.ts`. **Kept:** the T-OUT-15 rows (`late-constant`, `late-function`, `cycle`).

## Acceptance criteria
- [x] The refused shapes fail to load in Node and are `TSL-E502` located at the reading constant; the control agrees with Node in real Lean — `pnpm exec vitest run packages/translate/test/constant-calls-function.test.ts`.
- [x] Mutation proof, KILLED/SURVIVED, at least 10 (span comparison `>` vs `>=`, the chain step, the pure-term path, the cross-module exemption).
- [x] Corpus and TSIR goldens byte-identical or each change justified; DRT `pr` 0 divergences.
- [x] Sweep: `main` vs branch over the fixture projects; every newly refused constant is shown to be a Node load failure.
- [x] `pnpm check` exits 0
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- Do not judge by emit order: `emitOrder` is callee-first on purpose (T-OUT-13) and would make every case look fine.
- If spec 008's `TSL-E502` wording must change, amend `touches` and `depends_on` per §6.3 first (spec 008 and `spec/README.md` are touched by other open tasks; V8).

## Out of scope
- The hoisted-function exemption (T-OUT-16); model failures (T-OUT-17); over-refusal of library-using callees (T-OUT-19).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-10T21:10Z · impl-out18 · claimed (plan amendment, PROTOCOL §6.3)
- Why: the check refuses a pure-term constant (`C = LATER`) that the `TSL-E502` row of spec 008 does not describe (it speaks of a fallible initialiser), so the row must change: `spec/components/008-tsl-diagnostics.md` and the `spec/README.md` Change History are added to `touches`, and CCR-EL-232 is reserved (CCR-EL-231 is T-CHK-16's). `program.ts` stays listed but is not expected to change (the check lives in `funs.ts`).

### 2026-10-10T23:25Z · impl-out18 · in-progress → review
- Did: `deadZoneBlocker` in `packages/translate/src/funs.ts`, called by `emitConstant` for EVERY constant (after `emitExpr`, before the pure-term return, so a pure term and a binding initialiser are judged alike). Placement decision (recorded as asked): `funs.ts`, beside `evaluationBlocker`, not `program.ts` (`ProgramIndex.references` has no position or lambda information; the check needs both, and `program.ts` is unchanged). It is a position-aware walk of the TSIR (`exprParts`/`stmtParts`) of what RUNS at load, judged by `span.start` of the later constant against the reading constant (never `emitOrder`, which is callee-first): a variable read counts wherever it sits (operand, record field, array item); a lambda only stored (the value itself, a record field, an array item, a conditional branch) is deferred (`F = (x) => x + LATER` loads); everything in argument/receiver position of a `call`/`libCall`/`extCall` is eager (lambdas and module declarations there are walked in full), the callee of a `call` is walked in full; a literal `true`/`false` test of a conditional walks only the taken branch. Declarations walked in full are followed through functions and constants (`C = f(); f` reads `D`; `C = FS.map(f => f(1))`, `FS = [lambda]`), with the first hit named ("reached through `f`"). Cross-module declarations are skipped (imports first; cycles E511); the constant itself is skipped (E500 is raised earlier, a self-read stays `TSL-E500`). Only a later declaration of kind `constant` is a hit: a later function is T-OUT-16's (hoisted exemption unchanged) and the pure-term read of a later arrow `const` function is a new gap, T-OUT-20 (C10.17). The T-OUT-15 rule in `evaluationBlocker` is untouched (it keeps its wording where it still fires, e.g. a later function).
- Probe (Node vs front+translate, 50 shapes): refused now (all Node load failures): direct, chain (D is E507 because C), record field, array item, operand `1 + LATER * 2`, string template, via function body, via function -> constant chain (`viaD` reads `D`), `F(1)` where `F`'s lambda reads `LATER`, lambda passed to `map`/to a module function, function passed to `map`, `FS.map(f => f(1))`. Still accepted (Node loads): declaration order, lambda only stored (alone, in a record, behind an alias), function not called at load, function alias, hoisted function value, untaken literal branch (`true ? 1 : LATER`), reads inside lambda params shadowing, cross-module, `typeof LATER` type position. The front refuses first (nothing reaches the translator): destructuring `const {a} = ...` (TSL-E230/E213), `let`/`var` (TSL-E231), a class and static initialisers (TSL-E205/E121), an immediately-invoked lambda and a call of a function-valued field (TSL-E213), enums (Node cannot run them under strip-types). `S = S + 1` stays `TSL-E500`.
- Spec: 008 `TSL-E502` row + Change History (rev 1.42) and `spec/README.md` (rev 1.230): CCR-EL-232 (reserved by a plan commit on `main`; `touches` amended per §6.3 to add both files).
- Acceptance:
  - `pnpm exec vitest run packages/translate/test/constant-calls-function.test.ts` -> exit 0, 34 passed (12 new fixtures `dead-*`: direct, chain, record, array, operand, function-body, function-chain, lambda-called, lambda-mapped, lambda-passed, lambda-stored, function-argument refuse + `dead-self`, `dead-cross`, `dead-deferred`, `dead-ok` controls; each refused fixture asserted to fail in Node, the control compared with Node in real Lean).
  - Control that the tests fail without the change: mutation M01 (call disabled) KILLED by dead-direct, dead-chain, dead-record, ... (they fail on `main`).
  - Mutations (20 run, `.tmp/probe/mut.py`, each on `funs.ts` then restored): 18 KILLED, 2 SURVIVED, both EQUIVALENT: M03 `>` to `>=` and M04 `>=` plus dropping the `target === id` guard (a self read is `TSL-E500`, raised before `emitConstant`, so the equal-start case never reaches the walk). KILLED: M01 check removed; M02 `>` to `<`; M05 cross-module exemption removed; M06 no chain following; M07 stored lambdas always walked; M08 lambdas never walked; M09 libCall args not eager; M10 call args not eager; M11 callee not deep; M12 literal-condition handling removed; M13 literal-condition wrong branch; M14 function bodies not walked; M15 statements not walked; M16 functions flagged too (hoisted exemption); M17 constant value not walked when chained; M18 `via` suffix; M19 visited set; M20 variable read ignored.
  - Sweep main vs branch (`.tmp/probe/sweep.ts`, check disabled by M01 for `main`): the 154 tsconfig projects of `packages/{front,translate,cli}/test` (2700 declarations) and `fixtures/generality/{compare-versions,zod}` + `fixtures/tsconfig.json` (252): E502 21 -> 21, E507 12 -> 12, E500 22 -> 22; one declaration changes (late-constant `EARLY`, already `TSL-E502`, new wording); generality projects byte-identical. No newly refused valid program in any project. The 47 corpus modules: `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` -> 129 corpus files byte-identical; `gen-tsir-goldens --check` -> 48 goldens byte-identical; `gen-lean-grids`, `gen-lean-tokens` --check ok; `gen-loop-examples --check` ok. No regenerated artifact changes, so no digest rerun.
  - `pnpm typecheck:packages` -> exit 0; spec `check-registries`/`check-links`/`check-ccr` -> exit 0 (226 CCR cited).
  - ONE full `pnpm check` on the final code tree (worktree `../tsl-T-OUT-18`) -> exit 0, "run-check: all steps passed", exactly the 3 KNOWN-FAILURE evaluate-decision lines (`Tests 3 failed | 9272 passed`, `Test Files 1 failed | 284 passed`); no load-only timeouts occurred, so §11.10 was not needed. baseline-only: yes. DRT `pr` is a check step (passed). Trackers are stale on the branch by design (advisory form).
- Known conservative (not unsound, not new for programs Node loads in practice): a non-literal conditional or `&&`/`||`/`??` operand that mentions a later constant in a branch not taken at run time is refused (a branch may be the one taken); a function walked in full counts a lambda in its body even if never applied; `G = F` where `F`'s stored lambda reads a later constant is accepted (correct). The pure-term read of a later arrow `const` function remains accepted: filed as T-OUT-20 (C10.17, soundness, depends on T-OUT-16 and T-OUT-18; T-OUT-19 now waits for it).
- Open: reviewer merge. The Lean emission of `export const G = F` (alias of a function-valued constant) writes an `ε` that is not bound (seen in a probe, not elaborated; same family as C10.10/C10.11), outside this task.

### 2026-10-11T00:10Z · rev-out18 · review → done
- Verdict: approved after one in-task fix. DEFECT FOUND AND FIXED: constants declared in ONE statement (`export const C = LATER, LATER = 5`, also `C = f(), L = 1` with `f` reading `L`) share a span, so the `span.start` comparison `>` never fired and Node's `ReferenceError` module was emitted. `deadZoneBlocker` now breaks a start tie by the place in `module.constants` (source order, verified: left to right). New fixtures `dead-declarators`, `dead-declarators-function` (each fails to load in Node, refused `TSL-E502`) and the control `E1 = 1, E2 = E1 + 1` in `dead-ok` (real Lean `#guard`s). `constant-calls-function.test.ts`: 36 passed. Spec 008 `TSL-E502` row names the same-statement declarator.
- Independent sweep against Node 22 load-time ground truth (~120 generated shapes, each module loaded in a fresh Node and translated): operand, template, spread, array/record item, computed key, call argument, default parameter, comma, `typeof` (Node THROWS for a later `const`; the translator refuses it too: TSL-E502/E500, so the implementer's "typeof still accepted" is only about type position), property access, method call, optional chain, `??`, `&&`, ternary, `-x`/`!x`, `as`/`!`/`satisfies`, `map`/`filter`/`reduce`/`sort`/`some`/`find` callbacks, named function as callback, a lambda passed through a module function or through a constant, recursion, mutual recursion, switch/loop/try/while bodies in a called function, function above and below, constant chains: every shape Node rejects is either refused by the translator or dropped by the front end before it reaches the translator (IIFE, getter read, class static, destructuring, tagged template, `void`/`in`/`instanceof`, default params, `String(x)`, call of a field; the front reports those). Only the same-statement declarators escaped (fixed). Deferred cases that Node loads and stay accepted: stored lambda alone/in record/in array/behind alias, `false ? LATER : 1`, untaken literal branch, function never called, `F`/`G = F` alias.
- Conservative over-refusals (Node loads, translator refuses E502; cost only): a non-literal conditional or `if` branch not taken at run time that mentions a later constant (`condFn`), a `try { return LATER } catch`, `1 ? 2 : LATER` (non-boolean literal test), a function that merely returns a lambda reading a later constant, then called (`f()` stored), a lambda passed to a function that only stores it. Sweep main vs branch reproduced (check disabled for `main`): 154 projects, 2700 declarations, E502 21/21, E507 12/12, E500 22/22; the single changed declaration is late-constant `EARLY` (reworded only).
- Pre-existing, unchanged: arrow `const` below read as a pure term (`H = laterArrow`, any arity) is still emitted (T-OUT-20 filed and ordered after T-OUT-16 and T-OUT-18: correct, reproduced). `export const G = F` (alias of a function-valued constant): elaborates in real Lean (exit 0 including a call `G(1)`), the auto-bound `ε` is accepted, so no defect and nothing to file; the implementer's probe error in `dead-deferred` is the record-with-block-lambda field `REC` (T-OUT-14, already filed).
- Mutations: the implementer's 20 plus 24 own on `funs.ts` against `constant-calls-function.test.ts` (runner scratch `mut18.py`): 22 KILLED, 2 SURVIVED, both EQUIVALENT (self-exemption `target === id` removed, and the visited set not seeded with the constant itself: a constant is never "later" than itself, and the walk stops at it). KILLED: `>=` for `>`; tie-break off; tie-break reversed (the last two failed only after the new fixtures); cross-module exemption off; pure-term path skipped; lambdas always/never walked; literal conditional not decided / branch swapped; call arguments not walked; libCall arguments not walked; never follow; constants not followed; function bodies not followed; callee not reached; var reads shallow; start eager; statements skipped; refusal code E500; call args deferred; operands deferred; only-`constant` guard dropped.
- Gates: see the merge commit message; five `gen-*.mjs --check`, `check-ccr` (CCR-EL-232 unique), one full `pnpm check` on the rebased tree.
