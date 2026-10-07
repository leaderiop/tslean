---
id: T-RUN-10
title: "A string parameter's length bound covers the literals the function compares it with, so a buggy function is never reported BOUNDED because its string literal is longer than --depth"
phase: RUN
lane: smt
status: todo
owner: null
claimed_at: null
size: M
priority: critical-path
depends_on: [T-CHK-25, T-CLAIM-09, T-RUN-09]
human_gate: null
touches:
  - "packages/smt/src/encode.ts"
  - "packages/smt/test/string-bound.test.ts"
  - "spec/components/010-smt-analyzer.md"
  - "spec/README.md"
kpis: [TSL-S8, TSL-C6]
adrs: [ADR-EL-015]
evidence: []
ccr: null                     # reserve CCR-EL-218 (or the next free number, `grep -rhoE 'CCR-EL-2[0-9]{2}' .tasks .plan spec docs | sort -u | tail -3`) in the claim commit: the spec 010 section 6 text changes
decision: [D-06, D-08]
findings: [C06.10]
fulfils: []
relates: [T-CLAIM-03, T-CLAIM-05, T-TRK-22, T-PS-10]
---

# T-RUN-10 — String inputs are bounded by the literals the function uses, not by `--depth` alone

> **Filed 2026-10-07 under PROTOCOL §6.5** from the second demo build (scratchpad `DEMO-EXAMPLES-2.md` section 9, caveat 1). **Checked first:** `rg -n "string" .tasks/epics/*/tasks/*.md | rg -i "depth|bound|literal"` and `rg -n "seq.len" packages/smt/src` find no task covering the string length bound; T-PS-10 (merged) made BOUNDED sound for arrays and loops, and spec 010 section 6 states the length bound for arrays only. The `depends_on` edges are V8 orders on `spec/components/010-smt-analyzer.md` (T-CLAIM-09, T-RUN-09); `packages/smt/src/encode.ts` is also touched by T-CHK-25 (rest parameters), hence that edge.

## Goal
A function with a `string` parameter that is compared with, or measured against, a string longer than `--depth` is encoded with a string-length bound that reaches it. The function is never reported BOUNDED because the only buggy inputs need a string that the encoding made impossible. The bound the encoding used is stated in spec 010 section 6, which is what BOUNDED means.

## Why
On `main` (reproduced 2026-10-07 with `node --experimental-strip-types packages/cli/src/main.ts analyze --project <p>/tsconfig.json --out r.json --root <repo>` in a scratch dir):

```ts
//@ requires qty >= 1 && qty <= 100
//@ ensures __result >= 0
export function price(qty: number, coupon: string): number {
  const n = Math.floor(qty)
  if (coupon === "FLASH" && n > 10) { return -1 }
  return n
}
```

| `--depth` | answer |
|---|---|
| 3 (default), 4 | `1 BOUNDED` (wrong: `{qty: 11, coupon: "FLASH"}` returns -1) |
| 5, 6, 8 | `REFUTED [spec]  input {qty: 11, coupon: "FLASH"}  returned -1` |

Cause: `declareParam` (`packages/smt/src/encode.ts:485`) asserts `(<= (seq.len <param>) <depth>)` for every `(Seq …)` sort, and a string is `(Seq (_ BitVec 16))` (`STR`, `:70`). `coupon === "FLASH"` is `(= coupon "FLASH")` (`:925`), unsatisfiable when the length is at most 3. So the buggy branch is dead in the encoding and every tier answers unsat. The report prints `BOUNDED(3)`, and a reader takes that to mean "no counterexample up to bound 3" over the function's inputs, when the encoding silently excluded every input the function distinguishes. Spec 010 section 6 says only "array inputs have at most N elements"; nothing says strings are bounded, nor how. The user-visible harm is a silent wrong claim level (priority `critical-path`, D-01 section 1).

The same vacuity applies to any string use whose decisive inputs are longer than `--depth`: `s.length > 10`, `s.length === 6`, `s + "x" === "abcdef"` (the input is 5 long), and a string literal type parameter (`coupon: "FLASH"`, asserted equal to the literal at `:491`, which an upper bound below its length makes `unsat`, so every query of the function is vacuously bounded).

## Findings addressed
- C06.10: closed in full (the bound rule, the cap, the spec text, the regression and mutation tests).

## Decision
- D-06 (the encoder and replay share the input domain; the replay reproduces what the solver chose) and D-08 (BOUNDED is judged by `claims.judgeSpec` over raw SMT facts; this task changes what the raw fact `bounded` means, not the judging). No new decision.
- **Behaviour chosen (do not re-decide):** widen the bound. The string-length bound of a function is `S = max(depth, L)`, where `L` is derived from the function itself, not from a flag:
  - `L` is the maximum over (i) the length in UTF-16 code units of every string literal reachable in the function body and its `requires`/`ensures` (including string literal parameter types and string literal union members that the encoder reads), and (ii) one more than every integer literal that a `.length` read of a string is compared with (`<`, `<=`, `>`, `>=`, `===`, `!==`; either operand order). A string use whose threshold the rule cannot see (a `.length` compared with a non-literal, length flowing into arithmetic) is covered by `S = max(depth, L)` only; spec 010 section 6 says so (it is the same kind of statement as "at most N elements").
  - `S` has a named cap constant in `encode.ts` (choose the value from a measured Z3 time on the largest corpus literal, with headroom; suggested starting point 64). If `L > cap` the function is encoded at the cap and reports an unsupported reason `string literal of <n> code units exceeds the string bound cap <cap>`, so the function is `unknown` (never BOUNDED, never REFUTED on that path). It is never silently clamped.
  - Which positions are bounded is stated, not assumed: today only a top-level `string` parameter is asserted `<= depth`, a string inside a record field or an array element is left unbounded in length (`wellFormed` neither bounds nor enumerates it). The implementer reads `declareParam` and `wellFormed` and states in the spec text, for each position (top-level, array element, record field, tuple), whether the string bound `S` applies or the length is unbounded; if an element or field is unbounded it needs no widening, but the spec says that BOUNDED covers it fully. Do not widen a position that is unbounded today.
  - No report format change: `smt-analyze/3` still carries `depth`; `S` is a deterministic function of the TSIR and the depth. The bytes of every report whose functions use no string longer than `--depth` are unchanged (corpus digest unchanged).
- The alternative (report `unknown` or a bounded-with-caveat claim naming the string bound) is rejected as the primary behaviour: it would turn every `=== "FLASH"` function into `unknown`, which hides the bug the tool can find. It remains the behaviour above the cap.

## Read first
`packages/smt/src/encode.ts` (`declareParam` `:479-500`, `wellFormed` `:502-519`, `STR` `:70`, `sortFor` `:195-212`, literal encoding `:889`, equality `:925`, `.length` `:1072`, concatenation `:1135`, `for…of` over a string `:808`), `packages/smt/src/plan.ts` (what `depth` the query records), `packages/smt/src/solve.ts` (localization re-runs at shallower depths: the localized depth must not shrink `S` below `L`), spec 010 section 6 (`:176-215`) and section 2, `packages/smt/test/early-return.test.ts` (the hand-built TSIR and `solveQueries` pattern), `docs/cli.md:157` and spec 013 `:298` (the BOUNDED(N) wording, no change expected: say so in the handoff), ADR-EL-015 (the level table).

## Deliverables
- `packages/smt/src/encode.ts`: a `stringBound(fn, specs, depth)` helper (pure, walks the function and the spec expressions once) and its use in `declareParam` (replace the `depth` of the `(Seq …)` assertion for `STR` only; array element bounds stay `depth`). The cap constant and the unsupported reason above. Localization (`solve.ts` re-running at depth `d < depth`) keeps `S = max(d, L)`, so a counterexample found at `S` is not lost when localizing; check that `solve.ts` needs no edit (it is not in `touches`; if it does, add it and re-run the V8 check).
- `packages/smt/test/string-bound.test.ts` (new, unit project, hand-built TSIR like `early-return.test.ts`): the regression and the mutation guards below.
- `spec/components/010-smt-analyzer.md`: section 6 gains the string bound (the rule, the cap, the per-position statement), the BOUNDED sentence names it ("whose array inputs have at most N elements and whose string inputs have at most max(N, L) code units, L derived from the function's own literals"), a Change History row (1.9) citing the reserved CCR, and the CCR-EL entry; `spec/README.md` version bump, every existing Change History entry kept. If the wording of the BOUNDED(N) definition in `docs/cli.md:157` or spec 013 `:298` would be false after the change, edit it in the same commit and add the file to `touches` (and an ordering edge); the expected outcome is that neither changes.
- Docs gates: `node spec/scripts/check-ccr.mjs`, `check-registries.mjs`, `check-links.mjs` exit 0.

## Interface
No public interface change. `encodeFunction(tsir, fnName, depth, specs)` keeps its signature; its script differs only where the function has a string longer than `depth` (or a `.length` threshold at or above `depth`). New unsupported reason text as above.

## Instructions
1. Reproduce the wrong BOUNDED at depth 3 as a failing test in `string-bound.test.ts` before changing code (hand-built TSIR for `price` above; `solveQueries` at depth 3 must today give `bounded` and a counterexample at depth 5).
2. Implement `stringBound` and the assertion; make the regression pass; add the other cases.
3. Replay: confirm the counterexample `{qty: 11, coupon: "FLASH"}` is confirmed by `replayCounterexample` with the in-process target (a string of length 5 > depth 3 round-trips through `reify`).
4. Write the spec text and the CCR; run the three spec gates.
5. Run `pnpm vitest run packages/smt` and the analyze tests that touch strings (`rg -ln 'string' packages/cli/test/analyze*.test.ts packages/cli/test/smt-differential.test.ts`); the corpus report digest must not change (`node scripts/gen-corpus-digest.mjs --check` or the check named in `pnpm check`).

## Tests replaced (deleted / moved)
- **New at the interface:** `packages/smt/test/string-bound.test.ts`, with these cases (each fails on `main`):
  1. `coupon === "FLASH"` buggy branch: `bounded` at depth 3 on `main`, `counterexample` after, at depths 1, 3, 4 and 5 (the answer no longer depends on `--depth` while `depth <= L`); the replay confirms.
  2. `s.length > 10` guards the bug; `s.length === 6`; `s + "x" === "abcdef"`; `coupon: "FLASH"` as a string literal type parameter (not `unsat` at depth 3): each a counterexample at depth 3.
  3. The fixed function (branch returns a valid value) is `bounded` at depth 3 (the widening must not turn every string function into a counterexample or `unknown`).
  4. A literal longer than the cap: the function is `unknown` with the cap reason, at every depth, never `bounded`.
  5. A function whose longest literal is at most `depth`: the generated script is byte-identical to the one `main` produces (golden string captured from `main` before the change, so every existing report keeps its bytes).
  6. Localization: a counterexample needing `L = 5` reports the smallest depth at which it exists without dropping it (`solveQueries` with `localize` true).
- **Deleted:** none. **Kept unchanged (regression guards):** every existing `packages/smt/test/**` and `packages/cli/test/analyze*.test.ts` test.

## Acceptance criteria
- [ ] `pnpm vitest run packages/smt/test/string-bound.test.ts` exit 0, and case 1 fails when the new test file is run against `main`'s `encode.ts`
- [ ] Mutation proof, each mutant killed by a named case (report killed/survivors in the handoff): `stringBound` returns `depth` (cases 1-2 fail); drop the `.length` threshold branch (case 2 `s.length > 10` fails); drop the literal-type-parameter branch (case 2 literal-type case fails); apply `S` to array element sorts too (case 5 or an existing array test fails); remove the cap check (case 4 fails); localization uses `d` instead of `max(d, L)` (case 6 fails); apply `S` to a record string field that was unbounded (the per-position test fails)
- [ ] `pnpm vitest run packages/smt` exit 0; `pnpm vitest run packages/cli/test/analyze.test.ts packages/cli/test/smt-differential.test.ts` exit 0
- [ ] End to end on the demo project: `analyze` at default depth prints `1 REFUTED` with `input {qty: 11, coupon: "FLASH"}` (state the command and output in the handoff; the project lives under the implementer's scratch dir, not in the repo)
- [ ] `node spec/scripts/check-ccr.mjs`, `node spec/scripts/check-registries.mjs`, `node spec/scripts/check-links.mjs` exit 0; `rg -n "string inputs have at most" spec/components/010-smt-analyzer.md` finds the new sentence
- [ ] the corpus report digest and every `scripts/gen-*.mjs --check` exit 0 with no regenerated file in the diff
- [ ] `node scripts/check-plan.mjs` exit 0

## Pitfalls
- A bigger bound makes Z3 slower on string equality; measure the demo and the corpus at the new `S` and keep the default 2000 ms query timeout answering (T-TRK-22 is the load-flake precedent: a timeout is `unknown`, never BOUNDED; check that a timed-out string query still is).
- `stringLiteral` encodes code units as `BitVec 16`; count `length` in UTF-16 code units (`"😀".length === 2`), not code points.
- The literal walk must include the spec (`//@ requires`/`ensures`) expressions the encoder reads, not only the body.
- Do not widen the `(Seq …)` bound of non-string sorts, and do not change `wellFormed` for arrays.
- Replay of a string longer than `depth` must still decode; `replay-inputs.test.ts` is owned by T-TRK-22 (in flight), so add the replay assertion to the new test file, not there.

## Out of scope
- Making `.length` arithmetic with variables, `startsWith`/`includes`, `Math.min/max/abs` or `Record` parameters encodable (separate capability; caveats 2-3 in the demo note).
- A `smt-analyze` report field for the effective string bound (a format bump; D-08's one report format change is T-RUN-03's).
- Unbounded strings (a theory of unbounded sequences without a length bound).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
