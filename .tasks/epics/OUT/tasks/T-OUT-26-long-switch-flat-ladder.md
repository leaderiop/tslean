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
- [x] `npx vitest run packages/translate/test/expression-chain-depth.test.ts packages/translate/test/long-function-body.test.ts packages/translate/test/switch-default-only.test.ts` → exit 0; the 67-, 83- and 250-case switches are `emitted`, elaborate in real Lean and match Node on every case.
- [x] A switch of fewer than 8 cases is byte-identical to `main` (a text row in the test).
- [x] Mutations of Instruction 4 each killed, listed in the handoff.
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → byte-identical; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → byte-identical, or Instruction 3 applied.
- [x] (Instruction 3 applied, §8 R1/R2, added by the implementer) the Lean corpus is regenerated by `node --experimental-strip-types scripts/gen-corpus-lean.mjs` (gates: check-steps 74, 77) and the digest by `pnpm ts-lean verify --gate --report <report> --digest packages/cli/test/golden/corpus.report.digest.json` (gate: `packages/cli/test/verify.test.ts`), in that order; the digest's claims part (`verdict`, `steps`, `summary`, `register`, `theorems`) is identical to `main`'s.
- [x] Pre-review gate (§7): `npx vitest run packages/translate` → green; check-steps `74-corpus-lean` and `75-lake-corpus` pass, run one module at a time.
- [ ] `pnpm check` exits 0 (reviewer, §9 step 5).
- [x] `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- A `break` left inside a case after `stripSwitchBreaks` names the switch (`inner` flow target): in the flat form each rung's block still runs under that target, or `jumpLines` refuses it.
- The T-OUT-23 reviewer's R1 (an `else` with more than one statement folded into a ladder dropped the statements after it, silently): a switch has no such shape, but any code that converts a switch into a `Ladder` must keep the `default` block whole.
- Lean's `match` needs constructor patterns (the reason in `emitSwitch`'s comment): the flat form matches on the selected **index** (`some k`), never on the scrutinee's value.

## Out of scope
- Nested conditional expressions (`c ? a : c2 ? b : …`) and left-nested arithmetic, which stay refused at depth (T-OUT-23's note).
- Changing `ELABORATION_BUDGET` or `ELSE_IF_STEP`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T20:01Z · wf31-impl-T-OUT-26 · in-progress → review
- Did:
  - `packages/translate/src/stmt.ts`: `emitLadder`'s flat half moved into `flatLadder(rungs, last, ctx)` (the one flat-ladder emitter); `emitSwitch` builds its arms as before (each case's tests joined with `||`, its body after `stripSwitchBreaks` under the `inner` switch target) and, when `flatChains.enabled`, `arms.length >= FLAT_CHAIN_MIN`, `flow.frame.carry === null` and no arm's test bindings write a local, emits them through `flatLadder` with the `default` block whole as the last arm (`| _ =>`, `pure ()` without one). The scrutinee is still emitted and bound once before the list (`boundScrutinee`); a binding test (optional number, `JsNum.strictEq`) sits in its own thunk. Under 8 cases, in a carrying `try`, or with the flat form off, the nested chain is unchanged (the per-arm text is now `block(arm.then)` at the push site instead of in the arm: same lines).
  - `packages/translate/src/funs.ts` (Deliverable 2, needed): a new estimate rule, `MATCH_ARM_STEP = 4/7`: the k-th arm of a `match` sits ⌈4k/7⌉ below it. Measured on real Lean 4.34 (probe below): the flat switch elaborates up to 850 cases, 880 arms elaborate, 899/900 arms fail with `maximum recursion depth` (at the `def`; five `if`s deep it is "in the code generator"), whatever the arms hold (`return k`, or `s = s + k; break`), so without the rule a switch of ~900 cases would be EMITTED (estimate under 400) and fail the whole module: the regression D-05 forbids (it was refused located on `main`). With it: 695 cases (696 arms) estimate 400 → emitted; 696 → 401 (margin, Lean accepts); 900 → 517, refused `TSL-E500` with the standard depth detail (so spec 008's quoted detail and `elaboration-depth-spec.test.ts` are unchanged).
  - Tests: `expression-chain-depth.test.ts` rows switch7 (nested), switch8, switch67, switch83, switch250 (83 and 250 `deepWhenNested`: the control fails in Lean), breakSwitch10 (assign + `break`, statement after the switch), noDefaultSwitch8, groupSwitch10 (`case 2k: case 2k+1:`), dupSwitch9 (a repeated label: first case wins), optSwitch10 (`number | undefined` scrutinee, binding tests, input 150 → undefined), exprSwitch10 (scrutinee `x * 2 + 1`), trySwitch9 (carrying `try`, nested kept); a describe "a switch of FLAT_CHAIN_MIN cases or more is the flat ladder (T-OUT-26)" with text rows (switch7 byte-for-byte nested text up to fresh-name numbers; rung order and default arm; repeated label at index 8; grouped disjunction; no-default `pure ()`; scrutinee once; binding test inside its thunk); switch7 and trySwitch9 added to the flat-on = flat-off text comparison; `LONG` gains switch83, switch250. Every row is Node-vs-Lean `#guard`ed on every case and the default (the existing harness). `long-function-body.test.ts`: sw70/90/150 → emitted, new sw695 emitted, sw696 margin, sw900 refused; swpost re-measured (130 emitted unchanged; new 132 margin, 170 refused: one step higher than on `main`, where 132 was 400); four estimate rows for the arm rule. Fixtures regenerated from `fixtureSource()` of each test file.
  - Instruction 3 applied: `gen-corpus-lean --check` found `lean/TsLeanCorpus/Apps/SimplifyPolicy.lean` stale (`simplify` is an 8-case string `switch` on `tsTag`, now the flat ladder; a `partial_fixpoint`). Touches amended (§6.3, §8 R1; regenerated artifacts, no ordering edge) with `lean/TsLeanCorpus/**`, `lean/TsLeanCorpus.lean`, the digest, plus an R2 acceptance line. Regenerated corpus → digest in that order. `proof/TsLeanProofs/SimplifyPolicy.lean` (per-tag unfoldings of `simplify` by `rw [simplify]; simp (config := {decide := true})`) still builds unchanged.
- Instruction 1 (reproduced on the worktree at cf4997ac, before the change, `case i: return i` + `default: return -1`): N = 60, 64, 65, 66 emitted, Lean ok; 67 (est. 405), 68, 70, 80, 81, 82 (495) refused TSL-E500, unchecked emission elaborates; 83 (501), 84, 85, 90 (543) refused, unchecked emission `maximum recursion depth has been reached`. Same statuses as the task's table (estimates 2 higher: the default here is `-1`, a `neg` binding). After: 8, 67, 83, 250, 600, 690, 694, 695 emitted and Lean ok; 696 (401), 700 refused margin (Lean ok); 900 (517) refused, Lean fails unchecked. Probe harness: `/tmp/claude-1002/-home-yopu-Project-Perso-tslean/5961cda1-59b7-4084-82de-ee83dde22b4b/scratchpad/wf31-impl-T-OUT-26/zz-probe-t-out-26.test.ts` (not committed).
- Acceptance:
  - `npx vitest run packages/translate/test/expression-chain-depth.test.ts packages/translate/test/long-function-body.test.ts packages/translate/test/switch-default-only.test.ts` → exit 0, 3 files, 64 passed (2 min; Lean + Node on every row)
  - switch7 byte-identical: text row "a switch of fewer than 8 cases is the nested chain, byte for byte as before" passes; also checked against `main`'s translator (src files of `main` checked out temporarily): switch7, trySwitch9 and every pre-existing row of the fixture identical after renumbering fresh names
  - mutations: see Probes, all killed (one justified equivalent, not in Instruction 4)
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 51 goldens byte-identical
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 1 on the first run (SimplifyPolicy stale) → Instruction 3 applied; after regeneration exit 0, 138 corpus files byte-identical (twice: determinism)
  - `pnpm ts-lean verify --gate --report .tmp/verify-report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, 583/583 PROVEN; digest change = `report.sha256` only; `jq -S '{verdict, steps, summary, register, theorems}'` of main's and the branch's digest → identical (cmp)
  - pre-review gate: `npx vitest run packages/translate` → exit 0, 102 files, 1389 passed; `npx vitest run packages/cli` (the digest is under packages/cli) → exit 0, 28 files, 851 passed
  - check-steps, one module at a time (`node --input-type=module -e '…m.run()…' ./scripts/check-steps/<NN>.mjs`): 74-corpus-lean exit 0; 75-lake-corpus exit 0 (axioms clean); 76-lake-proofs exit 0 (TsLeanProofs builds, axioms clean); 77-regeneration exit 0; 79-source-maps exit 0
  - cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 (ok); `node scripts/check-plan.mjs` exit 0 (591 tasks valid, 2 stale-tracker warnings: branch, by design)
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception (a)/(b): the diff touches no scripts/**, package.json, lockfile, lakefile, toolchain, schema.ts or vitest config)
  - `git diff --stat main...HEAD`: 9 files, all inside touches (task file, SimplifyPolicy.lean, digest, funs.ts, stmt.ts, the two test files and their fixtures); no tracker on the branch
- Tree: HEAD before this entry 48e037a4; base cf4997ac (main at claim)
- Baseline-only: n/a (no full check run by the implementer, §7)
- Probes (implementer mutations, `mutation → killing test`; run with the non-Lean tests of the two files):
  - M1 cases emitted in reverse order → "the cases are the rungs, in order …" (+ "scrutinee evaluated once" thunk order)
  - M2 default dropped (`last = []`) → "the cases are the rungs, in order (test k selects k), and the default is the last arm"
  - M3 default taken as a (first) case → same text test + long-function-body "each row is emitted or refused …"
  - M4 scrutinee evaluated per rung (tests over `stmt.scrutinee`) → "the scrutinee is evaluated once, before the tests, which read its value"
  - M5 binding tests hoisted before the list (evaluated before an earlier rung matched) → "a test that binds (an optional number) is bound in its own thunk …"
  - M6 threshold at 9 → "each row is emitted flat, nested or refused as the row says" (switch8 flat) + the rung-order text test
  - M7 carrying-frame fallback removed → "under the bound, and with the flat form off, the emission is the nested one" (trySwitch9) + the shape test
  - M8 flat switch off entirely → 5 tests (shape, the three switch text tests, long-function-body rows)
  - M10 arm rule removed → long-function-body rows (sw696, sw900) + 4 estimate rows; M11 ceil → floor → "a `match` of 701 arms is over the budget"; M12 nested-block arms counted from 0 instead of the block's base → "the arms of a `match` its element ends with count from that element's nested block"; M13 step 1/2 → estimate rows + rows; M14 arm count not reset at a new `match` → long-function-body rows
  - M9 (survivor, equivalent) the `writesLocal` fallback of the switch removed: a switch's tests compare the bound scrutinee (a local, a literal, or a fresh `let`) with a literal label, so their bindings are at most the `let eq ← match …` of `JsNum.strictEq`, never an assignment; the guard is unreachable today and kept because it is `flatLadder`'s precondition (the task's "the same fallbacks apply")
- Regenerated artifacts: changed: `lean/TsLeanCorpus/Apps/SimplifyPolicy.lean` (`simplify`: the 8-case `switch` on the union tag is the flat ladder; the case bodies are the same lines, renamed nothing) and the digest (`report.sha256` only). Claims part identical to `main`'s. TSIR goldens unchanged.
- Flakes: none (load 25-53 during the runs)
- Evidence: probe outputs above; commits f6128d56, 3dd4967c, 55df6c4a, 48e037a4
- Deviations:
  1. funs.ts changed (Deliverable 2 said "only if needed"): needed, because a long flat switch hits a different Lean limit (the match compiler, ~895 arms) that the depth estimate did not see; priced as a calibrated per-arm step with the standard `TSL-E500` detail rather than a new refusal message, so spec 008 needs no change and no CCR.
  2. No length up to 695 cases is refused; the new refused `sw` row is 900 (measured: Lean fails unchecked), with 696 as the margin row.
  3. Touches amended with the regenerated corpus/digest (Instruction 3, §8 R1) and an R2 acceptance line.
- Open: none filed. Risk noted: the arm limit was measured on `match … | some k` over `Nat` literals with up to 900 arms in three shapes; a `match` emitted elsewhere with hundreds of arms is now priced too (no such emission exists in the corpus: `gen-corpus-lean --check` and the translate suite unchanged apart from SimplifyPolicy).
- Next: reviewer: re-run the acceptance file set (Lean, ~2 min), the cheap gates, check-steps 74/75/76/77/79 and R4 (TSIR goldens → corpus → digest) after rebasing; the `pnpm check` line is yours (§9 step 5 / train).

### 2026-12-01T20:16Z · wf31-rev-T-OUT-26 · review → in-progress (changes requested)
- Reviewed: branch at 381dccc4, base cf4997ac (= main; no rebase needed). Tracker diff on the branch empty; `git diff --stat main...HEAD` inside touches (as amended).
- Acceptance re-run (reviewer, clean worktree):
  - `npx vitest run packages/translate/test/expression-chain-depth.test.ts packages/translate/test/long-function-body.test.ts packages/translate/test/switch-default-only.test.ts` → exit 0, 3 files, 65 passed (207 s, load 60-88)
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 51 byte-identical; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 138 byte-identical
  - digest: `jq -S '{verdict, steps, summary, register, theorems}'` main vs branch → identical; only `report.sha256` changed
  - cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0 (591 valid, 2 stale-tracker warnings, branch)
- Reviewer mutations: R1 `funs.ts` a `match` anchored at the block's base instead of its own depth → killed by long-function-body "each row is emitted or refused TSL-E500 …" (swpost132). M9 (`writesLocal` guard of the switch) agreed equivalent: switch tests compare the bound scrutinee with a literal.
- Independent probes (real Lean 4.34, Node values as `#guard`s, a throwaway test + fixture in the worktree, deleted afterwards; copy in the reviewer's scratch dir): passing: a 10-case switch inside a `for` with `continue`, `break` and an early `return` in cases; `default` in the middle of the cases (9 cases); a 9-case switch nested in each arm of a 9-case switch; 690 cases with one 30- or 34-deep `if` arm (first or last); 400 cases with two 34-deep arms; 30/60/66/100/150/200 cases with a 13-line body each; 100/200/300/500 cases with a 4-line body each. FAILING: see finding 1.
- Findings (changes requested):
  - [ ] **1. A flat switch the translator now emits fails Lean's compiler on heartbeats, where `main` refused it located.** Each of these is `emitted` on 381dccc4 and its `def` fails with `(deterministic) timeout at «LCNF compiler», maximum number of heartbeats (200000) has been reached` (its `#guard`s then fail as `noncomputable`); on `main` each was refused `TSL-E500` located (≥ 67 cases):
    - 240 and 250 cases, each `case i:` body = `s = s + i`; `if (s > i) { s = s - 1 } else { s = s + 2 }`; `if (s > 1) { if (s > 2) { if (s > 3) { s = s * 2 } } }`; `return s` (after `let s = x`, default `return -1`);
    - 690 cases, each `s = s + i; if (s > 100000) { return s }; break`, default `s = 0`, then `return s`;
    - 690 cases `return i`, except cases 345 and 688, whose body is 34 nested `if (x > -k) {` around `return 1`, then `return -7`.
    Heartbeats are deterministic, so this is not load. It refutes Deviation 1's premise ("Lean's match compiler fails at about 899 arms whatever the arms hold"): the arm limit was calibrated only on `return k` and `s = s + k; break` arms, and for arms with real bodies the compiler's heartbeat limit binds far earlier (≤ 240 arms at 13 lines, ≤ 690 at 4 lines). The task's own D-05 rationale for the `funs.ts` rule (no switch is emitted that fails the module where `main` refused it located) is violated at these sizes. Required: (a) a calibrated rule for the flat ladder's compile cost (for example over arm count × arm size; measure at least three body sizes on real Lean) so that each family above is either refused located or elaborates, with `long-function-body.test.ts` rows (emitted / margin / refused, the control in Lean) for at least the 13-line and 4-line families; if the refusal detail can no longer say "too deep" truthfully, that is a spec 008 change (CCR) or a §10 escalation, not a reworded depth message; (b) correct the "whatever the arms hold" claims in the `funs.ts` doc comment, the `MATCH_ARM_STEP` doc and the test comments. Note: the same timeout reproduces for a T-OUT-23 `else if` ladder of 240 such rungs (`flatLadder` is shared, so this half is pre-existing on `main`); a rule in the shared estimate covers both. If the ladder half is judged out of scope, file it per §6 step 5, but the switch half is introduced by this diff.
- Baseline-only: n/a (no full check: not approving)
- Load during review: 38-88 (1-min)
