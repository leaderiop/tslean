---
id: T-OUT-26
title: "A switch of 67 or more cases is emitted flat (the T-OUT-23 ladder form) and elaborates, instead of being refused TSL-E500 for depth (and, unchecked, a Lean recursion-depth error from 83 cases)"
phase: OUT
lane: translate
status: in-progress
owner: wf31-impl-T-OUT-26
claimed_at: 2026-12-01T19:02:59Z
size: S
priority: normal
depends_on: [T-OUT-23, T-OUT-24, T-P2-36, T-P2-61]
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/test/expression-chain-depth.test.ts"
  - "packages/translate/test/fixtures/expression-chain-depth/**"
  - "packages/translate/test/long-function-body.test.ts"
  - "packages/translate/test/fixtures/long-function-body/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05]
findings: [C10.23]
fulfils: []
relates: [T-OUT-21, T-OUT-23]
---

# T-OUT-26 — A long `switch` is emitted flat and elaborates

> **Filed 2026-12-01 under PROTOCOL §6 step 5** by the plan-hygiene agent (`[wf17-hygiene]`) on `main` @ 7f022380, from the T-OUT-23 handoffs: the implementer's "Open / follow-ups" ("a `switch` still lowers to a flat `else if` chain and is refused from about 67 cases (T-OUT-21's `ELSE_IF_STEP`); the same `findSomeM?`/`match` form would lift it, but `emitSwitch` was out of this task's ladders") and the reviewer's "the `switch` ≥ ~67 cases limit is a fair follow-up", repeated unfiled in every later T-OUT-23 entry. The thresholds below were **measured when filing** (translator on `main` @ 7f022380, Lean 4.34.0). **Checked first (V8/V10):** T-OUT-24 (`todo`) lists `packages/translate/src/stmt.ts`, `long-function-body.test.ts` and its fixture, so this task depends on it (V8); no other open `.tasks` task and no claimed, in-progress or in-review `.plan` task lists any path in `touches` (T-P2-60, the in-flight `.plan` task under `packages/translate/test`, lists `index-semantics` files only). T-OUT-EXIT depends on this task.

## Goal
A numeric `switch` with many cases, such as

```ts
export function sw(x: number): number {
  switch (x) {
    case 0: return 0
    case 1: return 1
    // … one `case i: return i` per i …
    case 66: return 66
    default: return -1
  }
}
```

is emitted (status `emitted`), elaborates in real Lean and returns Node's value on every case and on the default, up to at least 250 cases, instead of being refused `TSL-E500` ("has a body too deep for Lean to elaborate") from 67 cases. Short switches (under `FLAT_CHAIN_MIN = 8` cases) keep today's emission byte for byte.

## Why
`emitSwitch` (`packages/translate/src/stmt.ts` :569-622) lowers every `switch` to a nested `if … / else if … / else` chain ("SwitchCase matches are literal … Lean's match needs constructor patterns, so the chain is if/else", :570-571). Lean expands each `else if` into an `else` holding the rest of the chain, so the k-th rung sits `ELSE_IF_STEP`·k = 6k steps deep (`funs.ts` :186-205). T-OUT-21's estimate then refuses the function once it passes `ELABORATION_BUDGET = 400` (`funs.ts` :195), and its callers are `TSL-E507`. T-OUT-23 replaced the same nesting for `if … else if` ladders and `||`/`&&`/`??` chains of ≥ `FLAT_CHAIN_MIN` (8) operands with one flat binding (`emitLadder`, `stmt.ts` :483-, `let sel ← List.findSomeM? (fun x => x ()) [thunks]` then a `match` on the selected index; `thunkList` in `expr.ts`), which the estimate prices as list items at the block's base. `emitSwitch` was out of its scope and was not changed.

Measured when filing, the function above with N cases (`case i: return i`, then `default`):

| N | `translate()` today | estimate | the unchecked emission (`elaboration.enabled = false`) in Lean |
|---|---|---|---|
| 60, 64, 65, 66 | emitted | ≤ 397 | elaborates |
| 67 | refused `TSL-E500` | 403 | elaborates (margin) |
| 68, 70, 80, 81, 82 | refused `TSL-E500` | 409 … 493 | elaborates (margin) |
| 83, 84, 85, 90 | refused `TSL-E500` | 499 … 541 | `maximum recursion depth has been reached` at the `def` |

So the translator refuses, located, from **67 cases**, and Lean itself fails from **83 cases**. Without T-OUT-21's guard the module would not elaborate at all; with it the result is sound but a plain, valid `switch` loses coverage. `long-function-body.test.ts` pins this today (`["sw", 60, "emitted"]`, `["sw", 70, "margin"]`, `["sw", 90, "refused"]`, `["sw", 150, "refused"]`, :96-99), and those rows change with this task.

## Findings addressed
- C10.23 (new): closed in full.

## Decision
- D-05: the translator returns per-declaration outcomes; a function it cannot emit soundly is refused located, and a function it can emit is not refused. This task removes a coverage refusal; it never turns a refusal into an emission that elaborates to a different value.

## Read first
- `packages/translate/src/stmt.ts`: `emitSwitch` (:569-622), `boundScrutinee`, `stripSwitchBreaks`, the `inner` flow target that `jumpLines` reads for a `break` left inside a case (:575-576); `ladderOf` (:451) and `emitLadder` (:483-) with its two paths (flat when no rung test writes a local, nested otherwise), and the call site's conditions (:392-393: `flatChains.enabled`, `FLAT_CHAIN_MIN`, `flow.frame.carry === null`).
- `packages/translate/src/expr.ts`: `FLAT_CHAIN_MIN` (:1142), `flatChains` (:1145), `thunkList`, `writesLocal`.
- `packages/translate/src/funs.ts`: `elaborationDepth`, `ELSE_IF_STEP`, the `items` rule for list literals.
- T-OUT-23's task file and handoffs (the ladder form, mutations R1 to R22, the boundary rows F1, F4) and `expression-chain-depth.test.ts` (its Node-vs-Lean harness and the flat-vs-nested control `flatChains.enabled = false`).
- `packages/translate/test/long-function-body.test.ts` (`sw`, `swpost` families :56-59, rows :96-99) and `switch-default-only.test.ts` (scrutinee `NaN`, infinities, `-0`).

## Deliverables
1. `packages/translate/src/stmt.ts`: `emitSwitch` emits a switch of ≥ `FLAT_CHAIN_MIN` cases in the flat form T-OUT-23 gave ladders, preferably by building a `Ladder` (each case's tests joined as the rung's condition, its body after `stripSwitchBreaks` as the rung's block, the `default` as the final `else`) and calling `emitLadder`, so there is one flat-ladder emitter; the same fallbacks apply (a rung test that writes a local, or a carrying frame, keeps the nested form). A case test that binds (an optional-number scrutinee through `JsNum.strictEq`) stays evaluated only when reached and at most once, in order. The scrutinee is still evaluated once, before the chain. A `switch` with fewer than 8 cases, or with only a `default`, is emitted byte-identically to `main`.
2. `packages/translate/src/funs.ts`: only if the estimate needs a rule for the new form (it should not, if the switch reuses `emitLadder`'s text); any change is measured on real Lean as T-OUT-21 did.
3. `packages/translate/test/expression-chain-depth.test.ts` and its fixture: Node-vs-Lean rows for switches of 8, 67, 83 and 250 cases (every case and the default evaluated), a switch whose cases `break` after assigning a local and fall to a statement after the switch, a switch with grouped labels (`case 1: case 2:`), an optional-number scrutinee (`x?: number`, binding tests), a switch inside a carrying `try` (nested form kept), and flat-vs-nested (`flatChains.enabled = false`) identical results on the whole input range.
4. `packages/translate/test/long-function-body.test.ts` and its fixture: the `sw` rows move to what the translator now does (for example `["sw", 70, "emitted"]`, `["sw", 150, "emitted"]`), with a new `sw` row that is still refused only if some length still exceeds the budget (say which, measured), and the `swpost` family re-measured. The rest of the file's rows are unchanged.

## Instructions
1. Reproduce the table above in a worktree (`translate()` status per N, then the unchecked emission in Lean) and record it.
2. Implement Deliverable 1; regenerate the fixtures of Deliverables 3 and 4 with their own scripts.
3. Run `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`. If any corpus module holds a switch of ≥ 8 cases its Lean text changes: add `lean/TsLeanCorpus/**`, `lean/TsLeanCorpus.lean` and the digest to `touches` (PROTOCOL §8 R1, no ordering edge), regenerate them in the order of R3 and justify every claims change in the handoff.
4. Mutations (each judged by the new rows, then restored): switch cases emitted in reverse order; the default dropped or taken as a case; the scrutinee evaluated per rung; a binding case test evaluated before an earlier rung matched; the threshold at 9 (an 8-case switch must be flat: pinned by text); the carrying-frame fallback removed. Record `mutation → killing test`.

## Tests replaced (deleted / moved)
- **New at the interface:** the switch rows of `expression-chain-depth.test.ts`.
- **Deleted:** none; the `sw` rows of `long-function-body.test.ts` are updated, not removed.
- **Kept unchanged (regression guards):** `switch-default-only.test.ts`, every other row of `long-function-body.test.ts` and `expression-chain-depth.test.ts`, `elaboration-depth-spec.test.ts`, the TSIR goldens and (if Instruction 3 finds no change) the Lean corpus and the report digest.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/expression-chain-depth.test.ts packages/translate/test/long-function-body.test.ts packages/translate/test/switch-default-only.test.ts` → exit 0; the 67-, 83- and 250-case switches are `emitted`, elaborate in real Lean and match Node on every case.
- [ ] A switch of fewer than 8 cases is byte-identical to `main` (a text row in the test).
- [ ] Mutations of Instruction 4 each killed, listed in the handoff.
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → byte-identical; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → byte-identical, or Instruction 3 applied.
- [ ] (Instruction 3 applied, §8 R1/R2, added by the implementer) the Lean corpus is regenerated by `node --experimental-strip-types scripts/gen-corpus-lean.mjs` (gates: check-steps 74, 77) and the digest by `pnpm ts-lean verify --gate --report <report> --digest packages/cli/test/golden/corpus.report.digest.json` (gate: `packages/cli/test/verify.test.ts`), in that order; the digest's claims part (`verdict`, `steps`, `summary`, `register`, `theorems`) is identical to `main`'s.
- [ ] Pre-review gate (§7): `npx vitest run packages/translate` → green; check-steps `74-corpus-lean` and `75-lake-corpus` pass, run one module at a time.
- [ ] `pnpm check` exits 0 (reviewer, §9 step 5).
- [ ] `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- A `break` left inside a case after `stripSwitchBreaks` names the switch (`inner` flow target): in the flat form each rung's block still runs under that target, or `jumpLines` refuses it.
- The T-OUT-23 reviewer's R1 (an `else` with more than one statement folded into a ladder dropped the statements after it, silently): a switch has no such shape, but any code that converts a switch into a `Ladder` must keep the `default` block whole.
- Lean's `match` needs constructor patterns (the reason in `emitSwitch`'s comment): the flat form matches on the selected **index** (`some k`), never on the scrutinee's value.

## Out of scope
- Nested conditional expressions (`c ? a : c2 ? b : …`) and left-nested arithmetic, which stay refused at depth (T-OUT-23's note).
- Changing `ELABORATION_BUDGET` or `ELSE_IF_STEP`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
