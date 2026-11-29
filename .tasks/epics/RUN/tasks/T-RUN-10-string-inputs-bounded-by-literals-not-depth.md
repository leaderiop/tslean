---
id: T-RUN-10
title: "A string parameter's length bound covers the literals the function compares it with, so a buggy function is never reported BOUNDED because its string literal is longer than --depth"
phase: RUN
lane: smt
status: done
owner: wf-impl-T-RUN-10
claimed_at: 2026-11-29T10:01:03Z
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
ccr: CCR-EL-241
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
- [x] `pnpm vitest run packages/smt/test/string-bound.test.ts` exit 0, and case 1 fails when the new test file is run against `main`'s `encode.ts`
- [x] Mutation proof, each mutant killed by a named case (report killed/survivors in the handoff): `stringBound` returns `depth` (cases 1-2 fail); drop the `.length` threshold branch (case 2 `s.length > 10` fails); drop the literal-type-parameter branch (case 2 literal-type case fails); apply `S` to array element sorts too (case 5 or an existing array test fails); remove the cap check (case 4 fails); localization uses `d` instead of `max(d, L)` (case 6 fails); apply `S` to a record string field that was unbounded (the per-position test fails)
- [x] `pnpm vitest run packages/smt` exit 0; `pnpm vitest run packages/cli/test/analyze.test.ts packages/cli/test/smt-differential.test.ts` exit 0
- [x] End to end on the demo project: `analyze` at default depth prints `1 REFUTED` with `input {qty: 11, coupon: "FLASH"}` (state the command and output in the handoff; the project lives under the implementer's scratch dir, not in the repo)
- [x] `node spec/scripts/check-ccr.mjs`, `node spec/scripts/check-registries.mjs`, `node spec/scripts/check-links.mjs` exit 0; `rg -n "string inputs have at most" spec/components/010-smt-analyzer.md` finds the new sentence
- [x] the corpus report digest and every `scripts/gen-*.mjs --check` exit 0 with no regenerated file in the diff
- [x] `node scripts/check-plan.mjs` exit 0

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

### 2026-11-29T11:55Z · wf-impl-T-RUN-10 · in-progress → review
- Did: `packages/smt/src/encode.ts`: pure `stringBound(fn, specs, depth, types)` (one walk of the parameter types, body, switch cases and given specs; S = max(N, L), L = longest string literal in UTF-16 units or one more than the integer part of a non-negative number literal a string `.length` is compared with, either order, `num` relations and `eq` nodes); `STRING_BOUND_CAP = 32`; `declareParam` asserts `(<= (seq.len s) S)` for the `STR` sort only (arrays keep N; `wellFormed` untouched, so string array elements and record fields stay unbounded); L above both N and the cap reports `string literal of <n> code units exceeds the string bound cap 32` (or `string length threshold of <n> code units exceeds the string bound cap 32`) as an unsupported form, so every query is `unknown`. `solve.ts` needs no edit: localization calls `planQueries(…, d)` → `encodeFunction(…, d)` → S = max(d, L) (case 6 proves it). New `packages/smt/test/string-bound.test.ts` (19 tests: cases 1-6, replay, cap edge, timeout, per-position, `stringBound` units). Spec 010 rev 1.11 (§3 sentence, §5 line, §6 string bound rule + cap + position table + the BOUNDED sentence, Change History row CCR-EL-241); `spec/README.md` rev 1.241 with the CCR-EL-241 entry, every earlier entry kept.
- Acceptance:
  - `pnpm vitest run packages/smt/test/string-bound.test.ts` → exit 0, 19 passed. Against `main`'s `encode.ts` (test commit 15ae18d8, before the implementation commit): 13 failed / 4 passed; case 1 failed with `depth 1: expected { kind: 'bounded' } to match { kind: 'counterexample' }`.
  - Mutations (scratch script `.tmp/mutate.sh`, each run on the full new test file, encode.ts restored by `git checkout` after each): M1 `stringBound` returns depth → killed (14 fail, incl. cases 1, 2 ×4, 6); M2 drop the `.length` threshold branch → killed (case 2 `s.length > 10` and `=== 6`, case 4 threshold); M3 drop the literal-type-parameter walk → killed (case 2 literal-type); M4 apply S to array sorts → killed (per-position "array parameter keeps depth" and "array element" tests; case 5 cannot see it, since S = N there); M5 remove the cap check → killed (case 4); M6 localization uses d (S = d below depth 3) → killed (case 6, case 1); M7 apply S to a string record field → killed (per-position record test). 7 run, 7 killed, 0 survivors.
  - `pnpm vitest run packages/smt` → exit 0, 17 files, 269 passed
  - `pnpm vitest run packages/cli/test/analyze.test.ts packages/cli/test/smt-differential.test.ts` → exit 0, 151 passed; also `analyze-bigint`, `analyze-type-valid`, `analyze-lean-replay` (the other `rg -ln string` hits) → exit 0, 38 passed
  - End to end (scratch project `<scratchpad>/demo/one`, `src/index.ts` = the task's `price`): `node --experimental-strip-types packages/cli/src/main.ts analyze --project <p>/tsconfig.json --out <p>/r.json --root <worktree>` (default depth 3) → `analyze: 1 functions — 1 REFUTED, 0 BOUNDED, 0 unconfirmed, 0 unknown` / `src/index.ts price  REFUTED [spec]  input {qty: 11, coupon: "FLASH"}  returned -1`
  - `node spec/scripts/check-ccr.mjs` exit 0; `node spec/scripts/check-registries.mjs` exit 0; `node spec/scripts/check-links.mjs` exit 0; `rg -n "string inputs have at most" spec/components/010-smt-analyzer.md` → line 246
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` exit 0 (48 byte-identical); `gen-corpus-lean.mjs --check` exit 0 (129 byte-identical); `gen-lean-tokens.mjs --check` exit 0; `gen-loop-examples.mjs --check` exit 0; `gen-lean-grids.mjs --check` exit 0; corpus digest gate `pnpm vitest run packages/cli/test/verify.test.ts` exit 0, 21 passed (the verify pipeline does not import `@ts-lean/smt`); no regenerated file in the diff
  - `node scripts/check-plan.mjs` → exit 0 (518 tasks valid; stale-tracker warnings only, by design on a branch)
  - cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 (`front hygiene: ok`)
  - `git diff --stat main...HEAD` → the task file, `packages/smt/src/encode.ts`, `packages/smt/test/string-bound.test.ts`, `spec/README.md`, `spec/components/010-smt-analyzer.md` (inside touches; no tracker)
- Tree: 86f5dfb0's tree cd5019ed (before this handoff commit); base caa941ed (the claim commit on main)
- Baseline-only: not run (full `pnpm check` not required: the diff touches none of the §7 paths)
- Probes: cap measurement (Z3 4.16, load ~20, `solveQueries` total of the spec + no-fail queries, 10 s timeout): satisfiable `s === <k units>` 0.32/0.22/0.46/0.87/1.49/2.52/5.58 s and `s.length > k-1` 0.09/0.18/0.38/0.81/1.32/2.29/5.08 s at k = 8/16/24/32/40/48/64; unsat (fixed) 64-unit queries ~0.09 s. With the 2000 ms default timeout and cap 64, the buggy 64-unit equality came back `unknown` (timeout), so the cap is 32 (about 2x headroom), not the suggested 64. A timed-out string query is `unknown`, never BOUNDED (test "a timed-out string query is unknown").
- Regenerated artifacts: unchanged (no generator output changes; the digest claims part cannot change, verify does not run the SMT analyzer)
- Flakes: none. Load average was 20-160 during the runs (other agents); every run passed the first time.
- Evidence: branch tsl/T-RUN-10-string-bound; commits 15ae18d8 (failing tests), the implementation and spec commits after it
- Deviations:
  1. Case 2's `s + "x" === "abcdef"` from the task text cannot be satisfied (the right side ends in "f", so no `s` works; the encoder correctly answers unsat). The test uses `"abcdex"`, which keeps the point (the input `"abcde"` is 5 long, above depth 3). A comment in the test says so.
  2. `STRING_BOUND_CAP` is 32, not the suggested starting point 64, from the measurement above (the task asks for the value to be chosen from a measured Z3 time).
  3. `stringBound` takes a fourth argument `types: TypeTable`, so it can tell a string's `.length` from an array's through aliases (rule (ii) applies to strings only). It is still pure and walks once.
  4. The cap refuses only when L exceeds both N and the cap: a `--depth` that already covers L is never lowered or refused (needed for the byte-identity promise "functions that use no string longer than --depth are unchanged"). Above both, the encoding uses max(N, cap).
  5. There are two reason texts: the task's `string literal of <n> code units exceeds the string bound cap <cap>` for literals, and `string length threshold of <n> code units exceeds the string bound cap <cap>` for a `.length` threshold, so the reason never calls a number threshold a literal.
  6. Rule (ii) counts one more than the integer part of any finite non-negative number literal (equal to the task's "one more than the integer literal" on integers). This is a conservative generalisation: a wider bound is still sound. `eq` nodes are read as well as `num` relations.
  7. The task asked for spec 010 Change History row "1.9". That revision is taken (T-RUN-09; 1.10 is T-CLAIM-09), so the row is 1.11.
- Open: none filed. `docs/cli.md:197` and spec 013 `:301` define BOUNDED(N) only by reference (to `project.claimLevels`, `claims.ts` and spec 010), so neither became false and neither was edited. Risk: under very high load (the load average reached 150 during this run) a satisfiable string query near the cap can still time out. That gives `unknown`, never BOUNDED.
- Next: the reviewer re-runs `pnpm vitest run packages/smt/test/string-bound.test.ts` and the mutation script idea above; CCR-EL-241 is reserved in the claim commit.

### 2026-11-29T13:10Z · wf2-rev-T-RUN-10 · review → done
- Reviewed: rebased onto main 51e200c2 (T-TRK-26, T-BLT-24 landed since caa941ed; clean rebase), then onto 44add0ff (plan-only commits). `git diff --stat main...HEAD`: the task file, `packages/smt/src/encode.ts`, `packages/smt/test/string-bound.test.ts`, `spec/README.md`, `spec/components/010-smt-analyzer.md` (all in touches); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing. Deviations 1-7 accepted: (1) `"abcdef"` is unsatisfiable, `"abcdex"` keeps the point; (2) the cap is chosen from a measurement as the task asks; (3) the `types` argument keeps the helper pure and lets rule (ii) skip array `.length`; (4)-(6) only widen (sound) or keep byte-identity; (7) 1.9/1.10 are taken. `solve.ts` needs no edit (case 6, my T2 mutation). Module constants and calls are unsupported in the encoder (`encode.ts` var/call cases), so no unseen literal can reach a string comparison; an alias to a literal type is not asserted equal to the literal in `declareParam` (only `type.k === "lit"` is), so it is not vacuous either.
- Acceptance (re-run by me, load 7-35):
  - `pnpm vitest run packages/smt/test/string-bound.test.ts` → exit 0, 19 passed; with `main`'s `encode.ts` → 14 failed (case 1: `depth 1: expected { kind: 'bounded' } to match { kind: 'counterexample' }`)
  - `pnpm vitest run packages/smt` → exit 0, 17 files, 269 passed
  - `pnpm vitest run packages/cli/test/analyze.test.ts packages/cli/test/smt-differential.test.ts analyze-bigint analyze-type-valid analyze-lean-replay` → exit 0, 5 files, 189 passed
  - End to end (my own scratch project, the task's `price`, default depth): `analyze: 1 functions — 1 REFUTED, 0 BOUNDED, 0 unconfirmed, 0 unknown` / `src/index.ts price  REFUTED [spec]  input {qty: 11, coupon: "FLASH"}  returned -1`
  - `check-ccr`, `check-registries`, `check-links` exit 0; `rg -n "string inputs have at most"` → line 246
  - `gen-tsir-goldens`, `gen-corpus-lean`, `gen-lean-tokens`, `gen-loop-examples`, `gen-lean-grids` `--check` → exit 0; no regenerated file in the diff
  - `node scripts/check-plan.mjs` → exit 0 (stale-tracker warnings only); `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`
- Mutations (17 run, each on the whole new test file, files restored after each): M1 bound = depth killed (14); M2 drop `.length` threshold killed (5); M3 drop parameter-type walk killed (literal-type case); M4 S on arrays killed (2 per-position tests); M5 no cap killed (case 4); M8 drop spec walk killed; M9 drop switch literals killed; M10 code points instead of UTF-16 units killed; M11 threshold without +1 killed (4); M12 one operand order only killed; M14 drop the cap reason report killed (case 4); M17 `isString` always true killed; M18 off-by-one at `needed <= depth` killed (case 1); test mutations T1 case 1 on the fixed function killed, T2 case 6 without localize killed. Survivors: M13 drop the `eq`-node branch: equivalent in practice, since the front-end lowers `num === num` (every `.length === <literal>`) to a `num` `eq` op (`packages/front/src/lower/expr.ts:835`), so the `eq` branch is a conservative widening that only ever raises S (sound); accepted, no test required. M16 above-the-cap bound = depth instead of max(depth, cap): equivalent on verdicts (the query is `unknown` from the reported reason either way).
- R4: the task lists no regenerated artifact; none changed.
- Full gate: `pnpm check` once on the rebased tree 755014a5 (main 51e200c2 + the branch): exit 0, `run-check: all steps passed`, vitest 3 failed / 10378 passed, the 3 failures the KNOWN-FAILURE `evaluate-decision.differential` tests; `oracle.test.ts` passed this run. Load 16-36 during the run.
- Main moved after the run (44add0ff: 5 plan commits, `.tasks`/`.plan` files only, no code): rebased, re-ran `node scripts/check-plan.mjs` (the only thing they can affect); no full re-run.
- baseline-only: yes
- Open (nit, not blocking): `string-bound.test.ts` passes a local `timeoutMs: 20_000` rather than T-TRK-26's shared `SOLVER_TIMEOUT_MS` (`packages/smt/test/support/solver-bound.ts`, landed after this branch was written), and case 1's four `solveQueries` calls could exceed its 120_000 vitest timeout only at about 100x the measured per-call time (~0.2 s). Worth aligning in a later smt-test touch.
