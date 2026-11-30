---
id: T-OUT-14
title: "A record literal whose block-bodied lambda field is followed by another field does not parse in Lean when it is a module constant, a call or method-call argument, an array element, a nested field, a conditional arm or an assigned value (`unexpected identifier; expected '}'`): translation reports 0 refused"
phase: OUT
lane: translate
status: done
owner: wf8-impl-T-OUT-14
claimed_at: 2026-11-30T02:45:10Z
size: S
priority: normal
depends_on: [T-OUT-11, T-BLT-25, T-BLT-31, T-BLT-32, T-BLT-34, T-CHK-25, T-FLOW-25, T-FLOW-26, T-FLOW-27]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/constant-record-lambda-field.test.ts"
  - "packages/translate/test/fixtures/constant-record-lambda-field/**"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05]
findings: [C10.11]
fulfils: []
relates: [T-OUT-11, T-OUT-12, T-OUT-13]
---

# T-OUT-14 — A record literal with a lambda field and a field after it, outside a `let` initialiser, a `return` and a spread source

> **Filed 2026-10-10 under PROTOCOL §6.5** from the T-OUT-11 implementation (`[impl-T-OUT-11]`), found while adding module-constant rows. Pre-existing on `main`, independent of T-OUT-11. Loud (Lean rejects the module), not a silent miscompile.
>
> **Amended 2026-10-10 (plan commit, from the T-OUT-11 reviewer):** the original filing claimed the failure is limited to a module constant and that "inside a function body the same literal parses". That was wrong: it holds only for a local `const`/`let` initialiser. The same literal as a CALL ARGUMENT inside a function body (`f({ g: (x) => x, a: 0 }, n)`) fails with the same parse error. The reviewer's repro was re-run here against the real Lean compiler and the neighbouring positions probed (table in Why).

## Goal
A record literal with a lambda field that needs a `do` block, followed by another field, parses and elaborates under `lake env lean` and agrees with Node, or is refused with a located code, in EVERY expression position (module constant, call argument, method-call argument, array element, nested record field, conditional arm, assignment right-hand side), not only the module constant.

## Why
- `export interface Holder { readonly g: Fn; readonly k: number }` and `export const A: Holder = { g: (x) => x, k: 1 }` extract and emit (`0 refused`) as
  `def A : …Record_Holder := ({ g := (fun (x : TsLean.JsNum) => do\n    pure x), k := (TsLean.JsNum.int 1) } : …Record_Holder)`
  and `lake env lean` reports `error: unexpected identifier; expected '}'` at the `k` of the line `    pure x), k := …`. A lambda field that is the LAST field of the record parses (`{ a: 1, z: (x) => x }`, T-OUT-11's `HOLDER`) and so does a list of lambdas (`[(x) => x, (y) => y]`).
- **Correction of the original claim.** The failure is NOT limited to the top-level `def` of a constant: it is the position of the literal, not the enclosing declaration. Probed with the real Lean compiler (extractProgram + translate + `lake env lean`, `Holder = { g: Fn; k: number }`, literal `{ g: (x) => x, k: 1 }`, `0 refused` in every row, 2026-10-10):

  | Position | Lean |
  |---|---|
  | module constant `export const A: Holder = { … }` | FAILS |
  | call argument in a function body, `use({ … }, n)` | FAILS |
  | argument of a nested call, `use(id({ … }), n)`; returned `return id({ … })` | FAILS |
  | argument of a callback-bearing method call, `a.concat([{ … }])`, `[1, 2].map((m) => use({ … }, m))` | FAILS |
  | array element, `[{ … }]` (as a call argument or as a local `const a: Holder[] = [{ … }]`) | FAILS |
  | nested record field, `{ h: { … }, z: 2 }` (as a call argument or as a local initialiser) | FAILS |
  | conditional arm, `n > 0 ? { … } : { … }` (local initialiser or call argument) | FAILS |
  | assignment right-hand side, `h = { … }` | FAILS |
  | two lambda fields, `{ f: (x) => x, g: (x) => x }` as a call argument | FAILS |
  | local `const h: Holder = { … }` initialiser | parses |
  | `return { … }` of the literal | parses |
  | spread source, `{ ...{ … }, k: 2 }` and `{ ...b, k: 2 }` | parses |
  | tuple element, `[{ … }, 1]` | parses |
  | lambda field last, `{ a: 1, z: (x) => x }` | parses |

  (Method calls whose argument is a record, `Array.push` and `Map.set`, were probed too but the front refuses them for an unrelated reason, TSL-E313; they are not evidence either way.) Both field orders of the literal fail, because the canonical shape orders the fields (`g`, `k`); the rule is a lambda field that is not the canonical last field.
- The module-constant case was reproduced on `main` @ T-OUT-11's base; the call-argument case was found by the T-OUT-11 reviewer and re-verified when this task was amended.

## Findings addressed
- **C10.11** (new, `.tasks/FINDINGS.md`): closed in full by the Deliverables.

## Decision
- **D-05 (emission never produces ill-typed Lean for a program the front accepts):** the choice is the implementer's, recorded in the handoff: (a) print a lambda argument of a record literal so the following `, field :=` is not read as part of the `do` block (a `fun … => (do …)` parenthesis, or a line break before the separator), or (b) refuse the shape with a located `TSL-E5xx` code. (a) keeps the programs the front accepts.

## Read first
- `packages/translate/src/expr.ts` (the `object` and `spreadUpdate` cases, `lambda`), `packages/translate/src/print.ts`. Compare the printed text of a passing position (a local `let h := ({ g := (fun … => do\n pure x), k := … } : S)`, a `return`) with a failing one (`f ({ g := … } : S) n`): the fix must be at the one place that prints an object literal with a block lambda field, so that every position is covered, not a per-position patch.
- `packages/translate/test/fixtures/record-fn-field-error-type/input.ts` (`HOLDER`, and the comment on why its lambda is the last field).

## Deliverables
1. The fix chosen above, in `expr.ts` (and `print.ts` only if the printer owns the layout).
2. `constant-record-lambda-field.test.ts` + fixtures (Node vs Lean), one fixture row per position of the Why table: a constant record with a lambda field first, in the middle and last; a call argument; a nested-call argument and a returned call; a `concat`/`map` method-call argument; an array element (argument and local); a nested record field (argument and local); a conditional arm (local and argument); an assignment right-hand side; two lambda fields; a spread update. The controls that already parse (local `const` initialiser, `return` of the literal, spread source, tuple element, lambda field last) keep their exact emitted text, or each change is justified; the committed corpus stays byte-identical or each change is justified.

## Instructions
1. Reproduce with `lean`. 2. Test first, then the fix; `pnpm exec vitest run packages/translate`; `gen-corpus-lean --check`, `gen-tsir-goldens --check`, `pnpm check` once.

## Tests replaced (deleted / moved)
- **New at the interface:** `constant-record-lambda-field.test.ts`. **Deleted:** none. **Kept:** every emitted-text row that matches a lambda inside a record literal in a local initialiser, `return` or spread source.

## Acceptance criteria
- [x] Every failing position of the Why table (module constant, call argument, nested-call argument, method-call argument, array element, nested record field, conditional arm, assignment, two lambda fields) elaborates and agrees with Node (or is refused, located) — `pnpm exec vitest run packages/translate/test/constant-record-lambda-field.test.ts`.
- [x] The positions that parsed before (local initialiser, `return`, spread source, tuple element, lambda last) are unchanged or each change is justified.
- [x] Mutation proof, KILLED/SURVIVED: the separator layout is dropped -> KILLED by the Lean rows; a fix that covers only the module-constant position (not the call-argument position) -> KILLED by the call-argument row; a record literal in a local initialiser or `return` changes text -> KILLED by the control rows.
- [x] Corpus and TSIR goldens byte-identical or each change justified; DRT `pr` 0 divergences.
- [x] `pnpm check` exits 0
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- **The layout rule is Lean's, not the translator's:** probe the printed text with the compiler, never a regex alone.
- **The line bookkeeping of a multi-line constant** is T-OUT-12's; a fix that changes how many lines the constant prints moves it.

## Out of scope
- A constant naming a module function (T-OUT-13); the error type of a record's function field (T-OUT-11).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T03:31Z · wf8-impl-T-OUT-14 · in-progress → review
- Did: root cause (probed with `lake env lean`): Lean reads structure-instance fields with `sepByIndent`, so every field after the first must start at a column >= the first field's; a multi-line field value (a lambda's `do` block) ends on a line indented by its position, so the next `, k :=` sat left of `g` whenever the literal's prefix was long. The "parsing" positions (local initialiser, `return`, tuple element) parsed only by prefix width: the same local initialiser under a long name failed (new row `localInitLongName`). Fix, option (a) of D-05, at the one printer: `recordTerm` in `packages/translate/src/expr.ts`, now used by the `object`, `spreadUpdate` and `spreadMerge` cases. When a field other than the last is multi-line, the record prints as the constructor applied to named arguments, `(.mk (g := …) (k := …) : T)` (arguments inside parentheses carry no column rule; `.mk` resolves through the expected type, an abbrev included); a structure update applies one field per `with` layer, `({ ({ t with g := … } : T) with z := … } : T)`. Every other record keeps its exact text. New `packages/translate/test/constant-record-lambda-field.test.ts` + `fixtures/constant-record-lambda-field/` (one row per position of the Why table, 3 arguments each, Node vs Lean `#guard`; text controls; a wrong-value control).
- Acceptance:
  - `pnpm exec vitest run packages/translate/test/constant-record-lambda-field.test.ts` exit 0, 5/5 (17 previously failing entry points + 8 controls, 75 guards, elaborate and agree with Node; before the fix 2 failed with `unexpected identifier; expected '}'`, commit 75cd25ef)
  - controls: `LAST`, `makeLambdaLast` (a `return`), `plainRecord` (a local) keep their exact text (asserted). Changed and justified: `localInit`, `makeLiteral` (a `return`), `spreadSource`, `tupleElement` now print `.mk`: each holds a multi-line field before another field and parsed only by column luck (the long-name row proves the local initialiser fails under the old layout); a position-independent rule at one place cannot keep them, and Lean elaborates them under the new layout with the same Node results.
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exit 0 (135 files byte-identical); `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` exit 0 (50 byte-identical); the digest is unchanged (the corpus is unchanged)
  - `pnpm check` (full, detached, final code tree) exit 0, `run-check: all steps passed`; vitest 3 failed | 10950 passed, the 3 being the KNOWN-FAILURE `evaluate-decision.differential` tests; check-step 80-drt-pr: 94 functions, 18203 cases, divergences 0
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (526 tasks valid)
- Tree: 89eac841c26b9bc97a291a0be14ae2662a68d53b (before this handoff commit); base main dcd3867f
- Baseline-only: yes
- Probes: M1 layout dropped (`layout = false`) -> KILLED (Lean row + layout row); M2 fix only at the module-constant position (the old layout when `ctx.locals.size > 0`) -> KILLED (the Lean rows of callArg and the other in-function positions); M3 every record re-laid (`layout = true`, the local initialiser / `return` controls change text) -> KILLED (control-text row; Lean still elaborates, so `.mk` is valid everywhere). Survivors: none.
- Regenerated artifacts: unchanged (corpus, TSIR goldens, digest)
- Flakes: none. The first full run failed only on `tests/vitest-projects.test.ts` (d) (the new Lean-probing test was not in `SPAWNING_TESTS`) plus the 3 baseline tests; fixed by Deviation 1, the second run is green. Load average at the end: 16.67 28.16 27.32.
- Evidence: commits 75cd25ef (failing test), 9d33303b (fix), 87da1a11 (vitest.config.ts); the full-check log is the worktree's `.tmp/full-check.log`
- Deviations: 1. `vitest.config.ts` (outside `touches`): one line, `packages/translate/test/constant-record-lambda-field.test.ts` added to `SPAWNING_TESTS`, required by `tests/vitest-projects.test.ts` (d) for any test that reaches `lean-probe.ts` (T-OUT-11 listed the same file for the same reason). No open task touches `vitest.config.ts` (T-TRK-37 only mentions it; its touches exclude it). PROTOCOL §7 then requires the full run: done, green. Accept or reject. 2. The `spreadMerge` printer also goes through `recordTerm` (same file, same defect class: its fields are `sepByIndent` too); its text is unchanged unless a non-last field is multi-line.
- Open: none
- Next: the reviewer re-runs the new test file and the full check; the corpus holds no literal with a multi-line non-last field, so no corpus text changes.

### 2026-11-30T05:20Z · wf8-rev-T-OUT-14 · review → done
- Did: reviewed per PROTOCOL §9 from the task worktree, rebased onto `main` f88075df (main's new commits since dcd3867f: T-CHK-38 front test + fixtures and plan files only, no translate/vitest.config overlap). Diff matches Deliverables 1–2: one printer, `recordTerm` in `expr.ts`, used by `object`, `spreadUpdate` and `spreadMerge`; no `print.ts` change; Out of scope untouched (T-OUT-12 line bookkeeping: constants in the corpus are byte-identical). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty.
- Reproduced the defect: the new test against `main`'s `expr.ts` fails 2/5 with 15 `unexpected identifier; expected '}'` errors in the real Lean compiler; with the fix 5/5.
- Deviations judged: (1) `vitest.config.ts` SPAWNING_TESTS line: ACCEPTED (required by `tests/vitest-projects.test.ts` (d); same reason as T-OUT-11). The implementer did not amend `touches` (§6.3); the reviewer added `vitest.config.ts` to `touches` in commit 8799a0e2 together with `status: done`. While open, that path is a V8 overlap with todo T-TRK-16/T-TRK-29/T-BLT-21 (`check-plan` exit 1 under `status: review`); with `status: done` V8 does not apply (`check-plan` exit 0) and those tasks rebase over a one-line list append. No in-flight task lists the file (T-TRK-37 only mentions it). (2) `spreadMerge` through `recordTerm`: ACCEPTED (same `sepByIndent` defect class; reviewer probe `mergeCall` below emits `.mk` inside the merge's `let` chain and elaborates). (3) four controls now print `.mk`: ACCEPTED: the `localInitLongName` row proves the old local-initialiser text failed under a longer prefix, so the old text was column luck; their Node values agree in Lean.
- Acceptance (re-run on the rebased tree):
  - `pnpm exec vitest run packages/translate/test/constant-record-lambda-field.test.ts` → exit 0, 5/5
  - `pnpm exec vitest run packages/translate tests/vitest-projects.test.ts` → exit 0, 92 files, 1066 tests passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0; `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0 (digest therefore unchanged; `packages/cli/test/verify.test.ts` passed in the full run)
  - cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (529 tasks valid, trackers stale on the branch by design)
  - `pnpm check` (full, once, detached, rebased tree 8799a0e2) → exit 1 on the vitest ratchet only: `10959 tests, 2 unexpected failure(s), 3 known failure(s)`; every other step ok (89 steps), including 72-tsir-goldens, 74/77 corpus, 80-drt-pr (`94 functions, 18203 cases … divergences 0`), 90-report-claims. The 3 known: the `evaluate-decision.differential` KNOWN-FAILURE tests. The 2 unexpected are load flakes, each re-run alone once (§11.10) and passing: `packages/cli/test/oracle-build.test.ts` (fake lake, empty `lake env lean --version` output, the known T-TRK-37 flake) → 22/22 passed alone, load 22.88 25.21 23.71; `packages/translate/test/scale-translate.test.ts` "5,000 top-level functions" (ratio 3.43 > 3 at load ~25) → 5/5 passed alone, load 22.78 25.23 23.71.
- Baseline-only: no (3 baseline + 2 load flakes that pass alone, recorded above)
- Mutations (reviewer's own, on `recordTerm`): R1 the last field also triggers the layout (`fields.some`) → KILLED (control exact-text row); R2 no `with` layering for a spread update → KILLED (text row + Lean row); R3 `spreadMerge` bypasses `recordTerm` (old inline text) → KILLED (text row: no `pure …), f :=` line; the Lean rows still pass, the merge positions of the fixture parse by column); R4 `.mk` form without the `: T` ascription → KILLED (Lean row); R5 the layered update drops its last field → KILLED (Lean value guard + text row). Survivors: none.
- Probes (throwaway fixture, removed): `.mk` with an omitted optional field converted to the parameter type, a Lean-keyword field (`«end» := …`), a generic interface `Box<number>`, a type-alias record, a spread merge `{ ...a, g: …, ...b }` and `{ ...c, g: …, ...b }`, a multi-statement lambda body: all extracted, emitted, elaborate and agree with Node (8 entry points × 3 arguments).
- Regenerated artifacts: none listed; corpus, TSIR goldens and digest unchanged (R4 nothing to regenerate).
- Open: none.
- Main moved before the merge (3426f0eb, 3256a8c6: plan-only, filing T-P4-14 and its touches; no code, no generator input): rebased again; re-ran `node scripts/check-plan.mjs` → exit 0 (530 tasks valid). Nothing else those commits can affect (§9).
