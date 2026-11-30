---
id: T-FLOW-35
title: "An empty array literal under an optional or nullable contextual type (`const xs: number[] | undefined = []`) is typed by the non-nullish constituent and lands through the one conversion point as `some …`, like `= [n]`"
phase: FLOW
lane: front
status: done
owner: wf16-impl-T-FLOW-35
claimed_at: 2026-11-30T22:09:21Z
size: S
priority: normal
depends_on: [T-BLT-35]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/test/empty-array-local.test.ts"
  - "packages/translate/test/fixtures/empty-array-local/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02]
findings: [C01.29]
fulfils: []
relates: [T-BLT-35, T-FLOW-05, T-FLOW-07]
---

# T-FLOW-35 — An empty array literal into an optional or nullable slot

> **Filed 2026-11-30 under PROTOCOL §6 step 5** by the plan-hygiene agent (`[wf14-hygiene]`), from the T-BLT-35 review (merged 6cf9c2b1; reviewer `wf12-rev-T-BLT-35`, handoff "Observation (pre-existing, not a regression, not blocking) … worth filing as its own C03/FLOW finding"). Filed under FLOW, not BLT: the defect is that the value never reaches the one conversion point (D-02 Decision 8c) as a value of a different type, not a built-in row. Confirmed by reading `main` @ 4ce9cf56 (read only, no product code run). **Checked first:** `rg -n "number\[\] \| undefined = \[\]|empty (array )?literal.*(optional|nullable|Option)" .tasks/epics .plan/phases` finds only T-BLT-35's handoff observation, nothing open.

## Goal
`const xs: number[] | undefined = []` and `const xs: number[] | null = []` translate to Lean that elaborates and agrees with Node: the empty literal is typed `List JsNum` (the non-nullish constituent of its contextual type) and wrapped `some …` at its flow site, exactly as the non-empty `= [n]` is today. When the non-nullish part of the contextual type does not give one list type, the literal is refused loudly and located (`TSL-E116`, the refusal `[]` already gets with no usable context), never typed by a silent pick.

## Why
- Minimal repro (pre-existing on `main` before and after T-BLT-35):

  ```ts
  export function optEmpty(n: number): number {
    const xs: number[] | undefined = []
    return xs === undefined ? -1 : n + xs.length
  }
  ```

  The T-BLT-35 reviewer ran it through the real compiler: on `main` before T-BLT-35 Lean reported `List.isNone` missing; after T-BLT-35 (6cf9c2b1) it reports `Type mismatch` on the ascription `(TsLean.List.ofArray [] : (Option (List TsLean.JsNum)))`. The `| null` form fails the same way. `const xs: number[] | undefined = [n]` elaborates (`some …`). Loud, never a silent wrong value: `0 refused` and a Lean error.
- Mechanism (read on `main` @ 4ce9cf56): `packages/front/src/lower/expr.ts#lowerArrayLiteral` (≈ lines 1676–1680; the reviewer's "~1057, `common ?? contextualType`" points at the same shape in `lowerConditional`, ≈ line 1063). The checker types `[]` as `never[]`, which has no TSIR type, so the literal takes `contextualType(ctx, node)` — the WHOLE mapped contextual type, here `{ k: "option", some: List JsNum }`. The literal's TSIR type then equals the slot type, `packages/translate/src/convert.ts#plan` returns `"identity"` (`typeKey(src) === typeKey(dst)`), no `some` is emitted, and the T-BLT-35 ascription (`packages/translate/src/expr.ts`, array literal case: the literal's own type) states a list literal at an `Option` type. A non-empty `[n]` is typed `number[]` by the checker, so it lands as `List JsNum` into `Option (List JsNum)` and `plan` emits `(some …)`.
- The same shape reaches a conditional arm: `const ys: number[] | undefined = c ? [] : [n]` (the `[]` arm gets the option contextual type, the `[n]` arm the list type).

## Findings addressed
- C01.29: closed.

## Decision
- D-02 (flow positions; Decision 8c, one conversion point): a value is typed by what it IS and converted at its flow site, never pre-typed at the slot. The empty literal's type is the contextual type with the nullish constituents stripped (`option` unwrapped, repeatedly for `number[] | null | undefined`); the existing declaration/return/argument/field flow site then converts it, so no second conversion is written (the T-FLOW-07 `conversion-point-guard.test.ts` stays unchanged and green).
- If the stripped contextual type is not a list (or does not map), keep the existing located `TSL-E116` refusal at the literal; never choose a constituent.

## Read first
- `packages/front/src/lower/expr.ts`: `lowerArrayLiteral` (the `never[]` comment and `contextualType` fallback), `contextualType`, and `lowerConditional` (the `common … : contextualType(ctx, node)` fallback).
- `packages/translate/src/convert.ts#plan` (the `dst.k === "option"` arm) and the array-literal case of `packages/translate/src/expr.ts` (T-BLT-35's ascription) — read only.
- `packages/translate/test/empty-array-local.test.ts` and its fixture (T-BLT-35), extended here.
- T-BLT-35's review handoff (the observation and the probe sites it listed).

## Deliverables
1. `lowerArrayLiteral`: an empty literal (or any literal the checker types without a TSIR type) under an `option` contextual type takes the `some` constituent (through nested options); unchanged otherwise.
2. `lowerConditional` checked for the same shape (`c ? [] : [n]` into an optional slot): fixed by deliverable 1 or by the same stripping, with a row.
3. Rows in `packages/translate/test/fixtures/empty-array-local/input.ts` + `empty-array-local.test.ts` (no new spawning test file, so `vitest.config.ts` is untouched): `| undefined` local, `| null` local, the conditional arm, an optional return type (`(): number[] | undefined => []`), an optional parameter argument (`f([])` with `xs?: number[]`), and an optional record field (`{ xs: [] }` with `xs?: number[]`; the T-BLT-35 reviewer saw it elaborate: kept as a regression guard).

## Instructions
1. Red first: add the rows with the front unchanged; record the failing Lean error (`Type mismatch` / `List.isNone`) in the handoff.
2. Fix the front; run `pnpm exec vitest run packages/front packages/translate`, the five `gen-*.mjs --check` generators and DRT `pr`.

## Tests replaced (deleted / moved)
- **New at the interface:** the optional/nullable rows above (text pins + Node-vs-Lean `#guard` rows through `lean()`).
- **Deleted:** none.
- **Kept unchanged (regression guards):** T-BLT-35's existing rows, `conversion-point-guard.test.ts`, the TSIR goldens and the corpus (byte-identical unless a `[]` into an optional slot exists there; then R1/R3 apply).

## Acceptance criteria
- [x] Red first: with `packages/front/src/lower/expr.ts` as on `main`, the new rows of `pnpm exec vitest run packages/translate/test/empty-array-local.test.ts` fail (the Lean error recorded in the handoff); with the fix they pass.
- [x] Real-Lean elaboration: the `| undefined`, `| null` and conditional-arm rows type-check through `lean()` (status 0, no error) and their `#guard`s evaluate to what Node computes for the same fixture; the text pin shows `(some (TsLean.List.ofArray [] : (List TsLean.JsNum)))` (or the equivalent `some` at the flow site), never an `Option`-typed list literal.
- [x] An ambiguous context (e.g. `const xs: number[] | string[] | undefined = []`, if the mapper does not already refuse the union) is refused located `TSL-E116` at the literal, pinned by a row; never silently typed.
- [x] Mutation: the stripping removed → the new rows fail; stripping applied to a non-empty literal's checker type as well → no change (a row shows `[n]` keeps `some`).
- [x] `packages/translate/test/conversion-point-guard.test.ts` unchanged and green; the five `gen-*.mjs --check` generators exit 0 (or the corpus/digest change is justified under R1/R3, with a touches amendment); DRT `pr` 0 divergences.
- [x] `pnpm check` exits 0 (baseline-only per the known list)
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- `undefined` vs `null`: both nullish constituents are stripped; the slot's own `none` kind is the conversion's business, not the literal's.
- Do not strip for a non-option contextual type that is itself a union of arrays: that stays the `TSL-E116` refusal.
- The translator is not changed: `plan` already converts `List T` into `Option (List T)`. If a fix seems to need a second `some` in the translator, stop (§10): that is a second conversion point.

## Out of scope
- Empty object literals `{}` under an optional record context (a different lowering path); file separately if found.
- Element-type inference for `[]` with no contextual type at all (stays `TSL-E116`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T23:30Z · wf16-impl-T-FLOW-35 · in-progress → review
- Did: `packages/front/src/lower/expr.ts`: new `literalListContext` (strips `option` constituents of an array literal's mapped contextual type, through nested options; a stripped non-array gives no type, so the caller keeps the located TSL-E116 refusal; a non-option context is returned unchanged), called only on the no-checker-type path of `lowerArrayLiteral`. `lowerConditional` needed no change: deliverable 1 fixes the `[]` arm, the conditional is checker-typed `number[]` and is converted once at the declaration (`let ys := (some (if gt_8 then (TsLean.List.ofArray [] : (List TsLean.JsNum)) else (TsLean.List.ofArray [n])))`). Translator untouched. Rows in `packages/translate/test/fixtures/empty-array-local/input.ts` + a new `describe` in `empty-array-local.test.ts`: `| undefined` local, `| null` local, the `[n]` control, the conditional arm, optional return (`(_n): number[] | undefined => []`), optional parameter argument (`countOpt(n, [])`), optional record field (regression guard), and the ambiguous `number[] | string[] | undefined` refusal. No new test file (the file is already in SPAWNING_TESTS; `vitest.config.ts` untouched).
- Acceptance:
  - Red first (commit 44e0e708, front as on `main`): `pnpm exec vitest run packages/translate/test/empty-array-local.test.ts` exit 1, 4 failed / 5 passed. Lean errors: `Probe.lean:95:14: error: Type mismatch` (and 106:11, 109:14, 167:101: the `(TsLean.List.ofArray [] : (Option (List TsLean.JsNum)))` ascriptions of the `| undefined`/`| null` locals, the optional return and the optional argument), then `cannot evaluate code because '…optUndefEmpty._redArg' uses 'sorry'`; the conditional arm was emitted as `-- TSL-E512: function optCondEmpty: self at body[0].init.then: num[] | undefined → num[] has no conversion`. (T-BLT-35's own real-Lean row also failed then, because it shares the module.) The ambiguous row and the field guard passed already.
  - With the fix: same command exit 0, 9 passed. Text pins: `let xs := (some (TsLean.List.ofArray [] : (List TsLean.JsNum)))`, `return (some …)`, `countOpt n (some …)`, `{ xs := (some …) }`, `[n]` keeps `(some (TsLean.List.ofArray [n]))`, never `ofArray [] : (Option`.
  - Real Lean: the `#guard` rows for optUndefEmpty, optNullEmpty, optUndefOne, optCondEmpty, useOptReturn, useOptParam, useOptField at n ∈ {0, 3, 41} elaborate (status 0, no `error`) and equal Node's values (pinned `[3,3,4,4,3,3,3]` at n=3, `optCondEmpty(41) = 41`); control guard (`optUndefEmpty 3 = -1`) fails.
  - Ambiguous context: `optAmbiguousEmpty` outcome `refused`, codes `["TSL-E116"]`, the only TSL-E116 of the file is located exactly at the `[]` (span start/end pinned). The mapper already refuses `number[] | string[] | undefined`, so this row passes on `main` too (it pins the behaviour; see Deviations 2).
  - Mutations: M1 stripping removed (`literalListContext(...)` → bare `contextualType(...)`) → 4 failed / 5 passed (killed); M2 stripping also applied to the checker type (`"type" in typed ? (literalListContext(typed.type) ?? typed.type) : …`) → 9 passed, no change, as required (the `[n]` row keeps `some`).
  - `git diff --quiet main -- packages/translate/test/conversion-point-guard.test.ts` → unchanged; `pnpm exec vitest run packages/translate/test/empty-array-local.test.ts packages/translate/test/conversion-point-guard.test.ts` exit 0, 17 passed.
  - Generators `--check`: gen-tsir-goldens 0, gen-corpus-lean 0, gen-lean-grids 0, gen-lean-tokens 0, gen-loop-examples 0 (byte-identical; no `[]` into an optional slot in the corpus).
  - `node --experimental-strip-types packages/cli/src/main.ts drt --profile pr --out .tmp/drt` exit 0: 107 functions, 20803 cases, divergences 0, flaky 0, harness 0.
  - `pnpm exec vitest run packages/front packages/translate` exit 0: 189 files, 8169 passed.
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (549 tasks valid; 2 stale-tracker warnings, by design on a branch).
  - Full `pnpm check` (detached, on ed8e13c8, tree 984fc1ac, code-identical to the final tree) exit 0, `run-check: all steps passed`; 335 files, 12191 passed + 3 failed = exactly the 3 KNOWN-FAILURE evaluate-decision.differential lines; ratchet `12194 tests, 0 unexpected failure(s), 3 known failure(s)`; step 80 drt-pr divergences 0.
  - `git diff --stat main...HEAD`: the task file, `packages/front/src/lower/expr.ts`, `packages/translate/test/empty-array-local.test.ts`, `packages/translate/test/fixtures/empty-array-local/input.ts`: all inside touches; no tracker edits.
- Tree: see the commit carrying this entry; base 6732cf00 (claim commit on main).
- Baseline-only: yes
- Probes: M1 killed, M2 no change (required). Not pinned by a row: the `inner.k === "array"` check for a stripped non-list context (e.g. a tuple or record under `| undefined`); no mappable TS context reaches it with `[]` in the fixture, since the ambiguous union is refused by the mapper first.
- Regenerated artifacts: unchanged (all five `--check` exit 0; digest inputs untouched).
- Flakes: none (load 20 to 56 during the runs; the first in-tool `vitest run packages/front packages/translate` hit my 590 s tool timeout under load 56 and was rerun detached: exit 0).
- Evidence: commits 44e0e708 (red), d7589e02 (fix), ed8e13c8 (test typing).
- Deviations: 1. The task's `number[] | null | undefined` ("repeatedly") row is not added: that type is refused upstream by TSL-E123 ("A type that admits both null and undefined is outside the verified subset"), so it can never be a contextual type of an extracted literal; the nested-option loop is kept as the decision says. 2. The ambiguous-context row passes on `main` as well (the mapper refuses `number[] | string[] | undefined` before the literal sees it; the acceptance allows this: "if the mapper does not already refuse the union"); it stays as a regression pin.
- Open: none.
- Next: reviewer: the reviewer's single full run per §9; the conditional fix is via deliverable 1 only.


### 2026-11-30T23:37Z · wf16-rev-T-FLOW-35 · review → done
- Did: independent review per PROTOCOL §9 of the branch (pre-rebase head 4d4aadc2, base 6732cf00), then rebased onto main 47286478 (clean, no conflicts; head e80d3cbc before this entry). Diff read against Deliverables / Out of scope / Pitfalls / D-02 8c: the only product change is `literalListContext` in `packages/front/src/lower/expr.ts`, called only on the no-checker-type path of `lowerArrayLiteral`; translator untouched (no second conversion point); `conversion-point-guard.test.ts` unchanged; `git diff --stat main...HEAD` = task file, expr.ts, empty-array-local.test.ts, its fixture input.ts (all inside touches); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` empty.
- Acceptance (re-run by the reviewer, worktree, pre-rebase tree):
  - `pnpm exec vitest run packages/translate/test/empty-array-local.test.ts packages/translate/test/conversion-point-guard.test.ts` exit 0, 17 passed.
  - Red first reproduced: with `git show main:packages/front/src/lower/expr.ts` restored, `empty-array-local.test.ts` exit 1, 4 failed / 5 passed; Lean `Probe.lean:95:14 / 106:11 / 109:14 / 167:101: error: Type mismatch`; conditional `-- TSL-E512: function optCondEmpty: self at body[0].init.then: num[] | undefined → num[] has no conversion`. Restored the fix afterwards.
  - Five generators `--check` (gen-tsir-goldens, gen-corpus-lean, gen-lean-grids, gen-lean-tokens, gen-loop-examples) each exit 0.
  - `node --experimental-strip-types packages/cli/src/main.ts drt --profile pr --out .tmp/rev-drt` exit 0: 107 functions, 20803 cases, divergences 0, flaky 0, harness 0.
  - `pnpm exec vitest run packages/front packages/translate` exit 0: 189 files, 8169 passed.
  - Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (549 tasks valid, 2 stale-tracker warnings, by design on a branch).
  - Full `pnpm check` once, on the rebased tree (HEAD e80d3cbc, tree 2cc0e16f), detached: exit 0, `run-check: all steps passed`; 336 files, 12234 passed + 3 failed = exactly the 3 KNOWN-FAILURE evaluate-decision.differential tests; ratchet `12237 tests, 0 unexpected failure(s), 3 known failure(s)`; step 80-drt-pr ok. (The `RangeError: Maximum call stack size exceeded` lines in the log are the expected stdout of the tsrunner `asyncStack` behaviour fixture, not failures.)
- Tree: 2cc0e16f55091c8010da651e820ff76c425e4680 (code tree of the full run); base 47286478.
- Baseline-only: yes
- Probes: mutations (each with `empty-array-local.test.ts`): Md `return contextual` in place of the stripped type (= stripping removed) → 4 failed, killed; Tm1 every Lean guard expects Node+1 → 1 failed, killed (the guards really evaluate); Tm2 ambiguous row expects TSL-E123 → 1 failed, killed. Survivors, judged equivalent on every reachable input: Ma (`while` → `if`, one unwrap only), Mb (drop the `inner.k === "array"` check), Mc (drop the non-option early return). Throwaway interface probes (fixture under packages/translate/test, deleted after) show why: `number[] | null | undefined = []` is refused (outcome codes `["TSL-E116"]`, the type itself is outside the subset), so no nested option reaches the literal; tuple contexts `[]`, `[number?]`, `[] | undefined`, `[number?] | undefined` are refused TSL-E241 before; `number[] | string = []` is refused TSL-E116 by the mapper; identical outcomes on the fix, Mb and Mc. Extra real-Lean probe on the branch (status 0, `#guard`s equal to Node at n ∈ {0, 3}): `n > 1 ? [] : undefined` and `n > 1 ? [] : null` into optional slots (emit `if … then (some (ofArray [] : List)) else none`), `[[], undefined]` into `(number[] | undefined)[]` (element converted `some`), `[[]]` into `number[][] | undefined`, `readonly number[] | undefined`, `ReadonlyArray<number> | null`, `string[] | null`, `xs?: number[] | undefined` field and parameter, `ys ?? []` into `number[] | undefined` (emits `some (nullish ys (fun () => ofArray [] : List))`). The same probe on main fails with Type mismatch / `List.isNone` on all of them: strictly an improvement, no regression found.
- Regenerated artifacts: none listed by the task (R4 nothing to regenerate); all five `--check` exit 0, digest inputs untouched.
- Flakes: none (load 19 to 34 during the runs).
- Evidence: commits e28b1acd (red), 0d0cfc9f (fix), c9e63662 (test typing) after rebase.
- Deviations: 1. `number[] | null | undefined` row not added: accepted; reproduced as refused before the literal (my probe saw outcome code TSL-E116 for the function; the implementer cites TSL-E123 for the type; either way no extracted literal can have that context). 2. Ambiguous row passes on main too: accepted, the acceptance text allows it (mapper refuses first); kept as a pin. 3. The non-array-after-strip branch is not reached by any row: accepted, reproduced unreachable (survivors Mb/Mc above are equivalent on every reachable input); it is a defensive refusal consistent with the decision's "never choose a constituent".
- Open: none.
- Main moved after the full run: 8b50899d (plan-only: `.tasks/TRACKER.md` and the T-TRK-29 task file, no code). Rebased onto it; re-ran what it can affect: `node scripts/check-plan.mjs` exit 0 (550 tasks valid). No product, test or generator input changed, so no other re-run (§9 "If main moved").
- Next: merged by the reviewer (ff-only) from the primary checkout; both trackers regenerated on main.
