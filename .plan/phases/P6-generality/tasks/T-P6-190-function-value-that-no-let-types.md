---
id: T-P6-190
title: "A function in an expression with no local, and a function handed on inside a try that carries locals, are emitted and rejected by Lean"
phase: P6
lane: translate
status: done
owner: wf174-impl-T-P6-190
claimed_at: 2026-12-25T11:10Z
size: S
priority: normal
depends_on: [T-P6-177]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/scope.ts"
  - "packages/translate/src/open-functions.ts"
  - "packages/translate/test/declaration-scope.test.ts"
  - "packages/translate/test/fixtures/open-function-types/input.ts"
  - "packages/translate/test/function-value-in-place.test.ts"
  - "packages/translate/test/fixtures/function-value-in-place/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-190 — a function value that no `let` can type

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf161-impl-T-P6-177`.

## Goal
Each function below is emitted so that Lean accepts it, or refused with a code.

## Why
Extracted and emitted with no refusal, rejected by Lean. Loud, never a wrong value. Measured on T-P6-177's branch, and the same on main before it. T-P6-177 ascribes a local; here no local holds the value, or its type is right and the place asks for another:

```ts
function pos(n: number): number { if (n < 1) throw new Error("p"); return n }
function apply(h: (n: number) => number, v: number): number { return h(v) }
// The error type is open, and no `let` holds the array ("typeclass instance problem is stuck"):
export function inPlace(v: number): number { return [(n: number): number => n].length }
export function iterated(v: number): number { let r = 0; for (const g of [(n: number): number => n]) r = r + 1; return r }
export function sliced(v: number): number { const xs = [pos, (n: number): number => n].slice(1); return xs.length }
// In a `try` that carries a local, a call lifts its result, but a function argument is asked for at the block's own error type:
export function passed(h: (n: number) => number, v: number): number { let r = 0; try { r = 1; r = apply(h, pos(v)) } catch { return r } return r }
export function mapped(h: (n: number) => number, v: number): number { let r = 0; try { r = 1; r = [pos(v)].map(h).length } catch { return r } return r }
export function passedLocal(v: number): number { let r = 0; const f = (n: number): number => n; try { r = 1; r = apply(f, pos(v)) } catch { return r } return f(r) }
```

The review of T-P6-177 found four more, the same on main (added 2026-12-25 by `wf161-rev-T-P6-177`):

```ts
type Unary = (n: number) => number
function increment(n: number): number { return n + 1 }
// The `try` carries the function itself: "The type of pattern variable contains metavariables" (accepted when the handler does not call `f`):
export function carriedFunction(v: number): number { let r = 0; let f: Unary = (n) => n; try { r = 1; f = increment; r = f(pos(v)) } catch { return f(r) } return r }
// The left operand of `??` is matched before `g(v)` fixes `o` (the same error):
export function optionBeforeUse(v: number): number { const fs = [(n: number): number => n]; const o: Unary | undefined = v > 1 ? increment : undefined; const g = o ?? fs[0]; return g === undefined ? 0 : g(v) }
// The same with the array in place of `fs` is no Lean syntax ("unexpected token '('; expected ')'"):
export function indexedInPlace(v: number): number { const o: Unary | undefined = v > 1 ? increment : undefined; const g = o ?? [(n: number): number => n][0]; return g === undefined ? 0 : g(v) }
// The text of `f` has the declared error type through its own parameter, which `hasDeclaredError` does not read ("Type mismatch"):
export function ownParameter(v: number): number { let r = 0; const f = (h: Unary): number => h(1); try { r = 1; r = f(increment) + pos(v) } catch { return r } return r }
```

An inline callback is accepted there (`[pos(v)].map((n) => h(n))`): its body lifts the call.

## Read first
- `opensErrorType`, `functionUses` and `leavesFunctionOpen` in `packages/translate/src/stmt.ts` (T-P6-177); `emitTry` there and `TsLean.Carry` in `lean/TsLean/Loop.lean`

## Instructions
1. Record the failures red through the real compiler. `sliced` was measured with a generic module function in place of `pos`: record both.
2. Ascribe an open value where it stands, and hand a function on in a carrying block through its lift. Any other text stays as it is.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/function-value-in-place.test.ts` → exit 0: Node against the real Lean compiler
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rules are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- Any other local that holds functions (T-P6-169, T-P6-177).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T13:06Z · wf174-impl-T-P6-190 · in-progress → review
- Did, three rules:
  - **A value read in place carries its type** (`emitOperand`, `typedFunctions` in `expr.ts`): an operand that is tested, compared, measured or taken out of a tuple, whose functions leave their error type open, is ascribed, or held by a typed name when it has bindings. The same for a `for…of` iterable nothing in the loop types (judged by T-P6-177's rule for a local), a discarded library call, each copy of a receiver a row writes twice (`slice` with no end), the left operand of `??` when only the right one is typed, and a library callback that only throws. A `??` with a right operand of several lines puts it in parentheses (the syntax error).
  - **A carrying `try` hands functions on at the declared error type** (`atDeclaredError`): a call that takes or gives a function is emitted as `(f h x : TsLean.JsResult E _)` and the block lifts it. The scope says it is in such a block (`carrying`). `functionUses` follows: only a direct call of a local is at the block's own error type.
  - **A local is ascribed** also when a `try` carries it before a use types it, and when its text has the declared error type through its own parameter or a field.
  - A module constant whose type holds no function is emitted at `_root_.Empty`, not at an unbound `ε` (`[(n) => n].length` in a constant).
  - `opensErrorType` and its helpers moved from `stmt.ts` to the new `open-functions.ts`, which both emitters read; the second `holdsFunction` in `expr.ts` is gone.
- Red first: Lean rejects 125 of the 210 exports of the new fixture with main's translator, none of the `fixed…` controls, and none at all with this branch. Every function of the task is a row. Two of them were already accepted on main: `sliced` with `pos` (`fixedSliced`; with a generic function it is rejected, `slicedGeneric`) and `optionBeforeUse` (since T-P6-192 the `match` has a type; two bare names were still rejected, `nzNames`).
- Acceptance:
  - `npx vitest run packages/translate/test/function-value-in-place.test.ts` → exit 0, 4 passed (ran with the affected tests below)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - mutants: below
  - `pnpm check`: not run, deferred to the sentinel (§9.2); left unticked for the reviewer
- Affected tests, on the rebased tree: `npx vitest run --maxWorkers=4` over the files of `packages/translate/test` named after const, try, callback, lambda, stmt, logic, nullish, chain, option, emit, loop, slice or mutation, the neighbours (`open-function-types`, `uncalled-local-function`, `declaration-scope`, …), the source guards, `spread-calls`, `tests/vitest-projects.test.ts` and `tests/check-plan.test.ts` → exit 0, 116 files, 2644 passed.
- Text of accepted programs: main's translator and this one over the 268 fixture projects of translate, cli, drt and smt differ in the new fixture and in `open-function-types` only.
- Cheap gates, on the rebased tree: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-190`, `node --experimental-strip-types scripts/gen-loop-examples.mjs --check`, `node scripts/drt-mutation.mjs --check-fresh` → exit 0 each; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` with the ten static steps of §9.2 rule 3 and `74-corpus-lean` → exit 0.
- Tree: a43ef765c49e9e0d968913efb04575481fc60cc5 (commit 116fd2e20, base d193d35a1, before this entry).
- Mutations, by hand, each against `function-value-in-place`, `open-function-types` and `declaration-scope` with the real compiler: 63 mutants, 63 killed. Rows were added for the first survivors, and the rules no program reaches were removed (an operand of a library call whose result holds no function, an external call in a `try`: TSL-E239). After the rebase the 7 mutants of the lines changed then ran again, 7 killed. By killing test:
  - "every row agrees with Node …": `typedFunctions` off; `emitOperand` off at `===`, a field, `typeof`, a condition, a tuple; the iterable; the copies of a receiver; the left of `??` (never, and in the option form); the type and the parentheses of the `??` match; the call pinned never, for library calls, for chains, in the body, the handler, the finalizer; arguments or result not read; `carriedOpen` off or without copies; the own parameter; the field; a constant, an index, a `??` not open; a throwing callback and its landed result
  - "a value read in place carries its type …": the ascription where a use gives the type (an operand of numbers, the left of `??` always or for `||`, a `let` after a mapped or an earlier use, a discarded literal, parameter or call, a throwing argument of a program function), twice, or on one copy; `ε` or `Empty` for every constant
  - "in a block of a carrying `try` …": the call pinned outside a `try`, in a lambda, in a `try` that carries nothing, for a local or a fixed function, or for a call that hands no function on
- Baseline-only: yes for the runs above (no failure at all); no full check and no package suite (§9.2).
- Regenerated artifacts: unchanged. hub packages/translate/src/expr.ts: clean (`git merge-tree` with `tsl/T-P6-210-optional-list-of-unknown`). The rebase met T-P6-207 in `expr.ts` (the left operand of `??`): one line, both changes kept.
- Flakes: none.
- Deviations:
  1. "Any other text stays as it is" does not hold for one class: in a carrying `try` every call that hands a function on is pinned, also one Lean accepted (`[pos(v)].map((n) => h(n))`), and a local called there directly and then handed on is ascribed. One rule for all function values needs no guess about what an argument's text holds. Two rows of T-P6-177's fixture change class for it and are renamed (`tryArgument`, `fixedTryAfterInline`). No corpus text changes.
  2. `carrying` is the one optional field of `DeclarationScope`: `model-run.ts`, held by T-P6-209, builds a scope of its own. A scope that leaves it out gives a program Lean rejects, never a wrong value.
  3. Touches amended twice on main before the edits: `scope.ts`, `open-functions.ts` (new), `declaration-scope.test.ts`, `open-function-types/input.ts`.
- Open: none. No limit found was left.
- Next: the reviewer runs `packages/translate` once (§9.2 rule 3).

### 2026-12-25T13:13Z · wf174-rev-T-P6-190 · review → in-progress (changes requested)
- Verdict: one defect in the code, a regression of programs Lean accepted on main. Everything else holds.
- [ ] **The receiver's two copies are found by a text search in the row's arguments** (`packages/translate/src/expr.ts`, `case "libCall"`, `copied` and `a.replaceAll(receiverTerm, …)`). `written` also holds the text of the user's own arguments, so a constant whose name starts with the receiver's is cut in two: `(fs : T)2`, no Lean syntax. Accepted on main, rejected on this branch:

  ```ts
  export const fs = [increment]
  export const fs2 = [increment, increment]
  export function concatAccepted(v: number): number { return applyAll(fs.concat(fs2), v) }
  export function concatLet(v: number): number { const xs: readonly Unary[] = fs.concat(fs2); return applyAll(xs, v) }
  ```

  Rejected on both, by the same cut: `applyAll(fs.filter((g) => fs2.length > 1), v)`, `fs.map((g) => g(fs2.length)).length`; also on this branch `fs.concat(fs2).length`, `fs.slice(fs2.length).length`. The search also counts a receiver that only an argument mentions, which is no copy the row wrote.
  Asked: decide it from the copies the row itself writes, and never search or rewrite the text of an argument. For example call the row with a fresh name in the receiver's place, as the optional chain above does with `payload`, and put the receiver, ascribed when the row wrote it more than once, where the row wrote that name (in `fn` too). Tried here as a throwaway patch (not committed): all the programs above are accepted and agree with Node, `gen-corpus-lean --check` stays byte-identical, and `function-value-in-place` and `open-function-types` pass.
- [ ] Rows for the finding in the fixture: `concat`, `slice`, `filter` and `map` on a constant whose name is a prefix of another one named in the argument, or in the callback, and a receiver that its own argument names (`fs.concat(fs)`); the mutant that restores the text search is killed.
- Acceptance re-run on 59f727572: `npx vitest run --maxWorkers=4` over `function-value-in-place`, `open-function-types`, `declaration-scope`, `uncalled-local-function` → exit 0, 19 passed; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical; `gen-loop-examples.mjs --check`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-190`, `pnpm typecheck:packages` → exit 0 each; tracker diff empty.
- Mutations of the reviewer: 13 run, 13 killed (the ascription in place, the left of `??`, the parentheses, `carrying` in a lambda, in a plain `try` and in the finalizer, one copy, the result in `handsFunctionOn`, constants, tuples, `carriedOpen`, the declared error of an argument, `Empty`).
- Probes: 3 batches of about 160 throwaway functions and constants at the public interface against Node and the real compiler. The finding above is the only failure (`flatMap`, `toReversed` and `Map#has` are external calls whose stubs the probe does not hold).
- Deviations: 1, 3 and 4 accepted (deviation 1 is one rule for all function values, and the corpus text is unchanged). 2 accepted while T-P6-209 holds `model-run.ts`; if it is merged before the next handoff, make `carrying` required like every other field, or say why not.
- Not run, since the outcome is no approval: rebase, package suite, pre-merge gate (§9.2 rule 3).

### 2026-12-25T13:25Z · wf174-impl-T-P6-190 · in-progress → review
- Did, for the two findings:
  - [x] **A row's receiver is put where the row wrote it** (`case "libCall"` in `packages/translate/src/expr.ts`). The row is called with a mark in the receiver's place (`ROW_RECEIVER`), and the receiver is joined in where the row wrote the mark, in `fn` as in the arguments; it is ascribed when the row wrote the mark more than once and the receiver leaves its error type open. No argument is searched for the receiver's text or rewritten. The mark holds a NUL, which no Lean text of ours does (`print.ts` escapes it in a string literal, no name has one). A name of the fresh supply was not taken: it can be the start of a source name, the same defect again.
  - [x] **Rows**: 22 functions and one constant over `steps` and `steps2`. `concat`, `slice` (start, end, start from a call), `filter`, `map` (plain, to functions), an indexed callback, `find`, `some` with `every`, `reduce`, in a carrying `try`; the receiver named by its own argument in `concat`, `slice`, `filter`, `map`; a literal that spells the mark; the controls `fixedPrefixConcat`, `fixedPrefixConcatLet`, `fixedSelfConcat`, `fixedSliceParameter`. The text test pins what `concat` and `slice` write.
- The note on `carrying`: still optional. T-P6-209 is `claimed` on main and holds `model-run.ts`, so it is not merged.
- Neighbours looked at: `slice` is the only facade row that writes its receiver twice, no row writes an argument twice, and the optional-chain path binds its payload by name and searches no text.
- Mutations, each against `function-value-in-place`, `open-function-types` and `facade` with the real compiler: 7 mutants, 7 killed.
  - the text search restored → "every row agrees with Node …" (`unexpected token; expected ')'`) and the text test
  - copies never typed → both; a single copy typed too → the text test; the receiver's text split in the arguments too → both
  - a mark that can be printed (`"receiver"`), no receiver put for a row with no other argument → "every row agrees with Node …"
  - `opensErrorType` not asked → survived at first; the row `fixedSliceParameter` was added, and the text test kills it (run again with the first mutant, both killed)
- Acceptance, on the tree rebased onto main f4b9eaac3:
  - `npx vitest run packages/translate/test/function-value-in-place.test.ts` → exit 0, 4 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - mutants: above
  - `pnpm check`: not run, deferred to the sentinel (§9.2); left unticked
- Affected tests: `npx vitest run --maxWorkers=4` over 133 files of `packages/translate/test` chosen by name (the earlier list plus array, facade, set, map, string, date, regexp, sort, json), `tests/check-plan.test.ts` and the source guards of §9.2 rule 3 → exit 0, 145 files, 2835 passed.
- Text of accepted programs: main's translator and this one over the 268 fixture projects of translate, cli, drt and smt differ in `function-value-in-place` and `open-function-types` only.
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-190`, `node --experimental-strip-types scripts/gen-loop-examples.mjs --check`, `node scripts/drt-mutation.mjs --check-fresh` → exit 0 each; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` with the ten static steps of §9.2 rule 3 and `74-corpus-lean` → exit 0.
- Tree: cf9bd081923ad0715ab1be29e04337f044d65b83 (commit 1da24a608, before this entry). The rebase had no conflict (main moved by plan commits only).
- hub packages/translate/src/expr.ts: clean (`git merge-tree` with `tsl/T-P6-210-optional-list-of-unknown`).
- Baseline-only: yes for the runs above (no failure at all); no full check and no package suite (§9.2). Regenerated artifacts: unchanged. Flakes: none.
- Deviations: a mark in place of the fresh name the review gave as an example (reason above). The earlier ones stand.
- Open: none. Next: the reviewer runs `packages/translate` once (§9.2 rule 3).

### 2026-12-25T13:37Z · wf174-rev-T-P6-190 · review → done (approved, §9.2)
- Verdict: approved. Both findings are fixed at the cause: the row's own copies are counted, no argument is searched or rewritten. The other changes were reviewed at 13:13Z.
- [x] The receiver's copies; [x] the rows for it.
- Acceptance re-run: `npx vitest run --maxWorkers=4` over `function-value-in-place`, `open-function-types`, `declaration-scope`, `facade` → exit 0, 62 passed; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical.
- Mutations of the reviewer: 10 run, 8 killed (the text search restored, a printable mark "receiver", copies typed at one, never typed, typed with no open check, the chain not pinned, a library call not pinned, `carrying` kept in a lambda). Two left: a printable mark `"fs"`, which no fixture argument spells (the same mutant with `"receiver"` is killed by the literal row, so the property is pinned); and `fn` in place of `applied` for a row with no arguments, equivalent (the only such row is the clock read, emitted before this code).
- Probes: about 35 throwaway functions and two constants against Node and the real compiler, all agree: chained and nested `concat` / `slice` on constants whose names are prefixes, a receiver of several lines, a conditional or indexed receiver, number lists and maps, a field name that spells the mark, optional chains, and carrying `try` bodies, handlers and finalizers. Calls with no facade row (external stubs) were left out.
- Pre-merge gate, on the tree based on main f4b9eaac3 (no rebase needed):
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 290 files, 4090 passed (record 9fcdaa6d65ed24d5)
  - the ten static steps of §9.2 rule 3 → exit 0; check-steps 53, 74, 75, 79, 86, 88, 89 → exit 0
  - the source guards → exit 0, 259 passed; the eight extra files of the wave prompt → exit 0, 312 passed
  - `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-190`, `gen-loop-examples.mjs --check`, `drt-mutation.mjs --check-fresh` → exit 0 each; tracker diff empty
- R4: no regenerated artifact listed or changed. hub packages/translate/src/expr.ts: clean (`git merge-tree` with T-P6-204 and T-P6-210).
- Deviations: the NUL mark in place of a fresh name is accepted (a fresh name can begin a source name). `carrying` stays optional while T-P6-209 (claimed) holds `model-run.ts`; its scope emits no `try`, so nothing depends on it.
- Full check: deferred to the sentinel (§9.2). Baseline-only: yes (no failure at all). Flakes: none.
